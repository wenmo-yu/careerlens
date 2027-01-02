"""Owner-scoped schedule overlays on the immutable job analysis."""

import hashlib
import json
from math import ceil

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job_analysis import JobAnalysis
from app.models.learning import LearningProgress, LearningScheduleVersion
from app.runtime.store import check_write_scope
from app.services.learning_progress import ProgressConflict, owned_plan

SCHEDULE_ALGORITHM = "sequential-weeks-v1"


def schedule_stages(original: list[dict], weekly_hours: int, estimates: dict) -> list[dict]:
    # 存量目标可能带有 weekly_hours=0（旧校验允许）。按 1 周处理，避免除零 500；
    # 新写入的数据已在 GoalFields 层用 ge=1 拒绝。
    if not isinstance(weekly_hours, int) or weekly_hours < 1:
        weekly_hours = 1
    result = []
    next_week = 1
    for stage in original:
        hours = estimates.get((stage["stage"], stage["skill"]))
        if hours is None:
            hours = stage.get("estimated_hours")
        weeks = max(1, ceil((hours or 0) / weekly_hours))
        result.append({**stage, "estimated_hours": hours, "start_week": next_week, "weeks": weeks})
        next_week += weeks
    return result


def version_data(row: LearningScheduleVersion, plan: JobAnalysis) -> dict:
    timings = {(step["stage"], step["skill"]): step for step in row.stages}
    stages = [
        {**original, **timings[(original["stage"], original["skill"])]}
        for original in plan.learning_path
    ]
    return {
        "id": row.id, "version": row.version, "weekly_hours": row.weekly_hours,
        "algorithm": row.algorithm, "stages": stages, "created_at": row.created_at.isoformat(),
    }


def original_schedule(plan: JobAnalysis) -> dict:
    return {
        "id": None, "version": 0, "weekly_hours": plan.report.get("weekly_hours"),
        "algorithm": "original-analysis", "stages": plan.learning_path, "created_at": None,
    }


def analysis_versions(user_id: str, plan_id: str):
    return select(LearningScheduleVersion).where(
        LearningScheduleVersion.user_id == user_id, LearningScheduleVersion.plan_id == plan_id,
    )


async def effective_schedule(session: AsyncSession, plan: JobAnalysis) -> dict:
    current = await session.scalar(analysis_versions(plan.user_id, plan.id)
        .order_by(LearningScheduleVersion.version.desc()).limit(1))
    return version_data(current, plan) if current else original_schedule(plan)


async def schedule_for_report(
    session: AsyncSession, plan: JobAnalysis, schedule_version_id: str | None,
) -> dict:
    if schedule_version_id is None:
        return original_schedule(plan)
    row = await session.scalar(analysis_versions(plan.user_id, plan.id).where(
        LearningScheduleVersion.id == schedule_version_id,
    ))
    if row is None:
        raise ValueError("Learning schedule version not found for this analysis")
    return version_data(row, plan)


async def preview_schedule(session: AsyncSession, plan: JobAnalysis, weekly_hours: int) -> dict:
    if not plan.learning_path:
        raise ValueError("这份岗位分析没有可重排的学习任务。")
    current = await effective_schedule(session, plan)
    progress = (await session.scalars(select(LearningProgress).where(
        LearningProgress.user_id == plan.user_id, LearningProgress.plan_id == plan.id,
    ).order_by(LearningProgress.stage, LearningProgress.skill))).all()
    estimates = {(row.stage, row.skill): row.estimated_hours_override for row in progress}
    stages = schedule_stages(plan.learning_path, weekly_hours, estimates)
    fingerprint = hashlib.sha256(json.dumps({
        "plan_id": plan.id, "version": current["version"], "weekly_hours": weekly_hours,
        "stages": stages, "progress": [(row.stage, row.skill, row.revision) for row in progress],
        "algorithm": SCHEDULE_ALGORITHM,
    }, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    return {
        "base_revision": current["version"], "fingerprint": fingerprint,
        "weekly_hours": weekly_hours,
        "algorithm": SCHEDULE_ALGORITHM, "stages": stages,
    }


async def commit_schedule(
    session: AsyncSession, user_id: str, plan_id: str, *,
    weekly_hours: int, expected_revision: int, fingerprint: str, request_key: str,
) -> dict:
    # This is the same per-user write lock that protects progress and privacy changes.
    await check_write_scope(session, user_id)
    plan = await owned_plan(session, user_id, plan_id)
    existing = await session.scalar(analysis_versions(user_id, plan.id).where(
        LearningScheduleVersion.request_key == request_key,
    ))
    if existing is not None:
        if (
            existing.fingerprint != fingerprint or existing.weekly_hours != weekly_hours
            or existing.version != expected_revision + 1
        ):
            raise ProgressConflict("请求已用于另一份排期。请重新预览。")
        return version_data(existing, plan)
    preview = await preview_schedule(session, plan, weekly_hours)
    if preview["base_revision"] != expected_revision or preview["fingerprint"] != fingerprint:
        raise ProgressConflict("排期或任务工时已变化。请重新预览后保存。")
    version = LearningScheduleVersion(
        user_id=user_id, plan_id=plan.id, version=expected_revision + 1,
        weekly_hours=weekly_hours, algorithm=preview["algorithm"],
        stages=[
            {key: step[key] for key in ("stage", "skill", "estimated_hours", "start_week", "weeks")}
            for step in preview["stages"]
        ],
        request_key=request_key, fingerprint=fingerprint,
    )
    session.add(version)
    await session.flush()
    await session.refresh(version)
    return version_data(version, plan)
