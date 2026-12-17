"""W06 G2: confirmed goal-level plan snapshots (opt-in storage).

The read-only budget preview comes from goal_overview; this module only writes
an independent snapshot after explicit user confirmation. It never changes
LearningProgress.plan_id (still a JobAnalysis id), analysis plans, progress
revisions or historical reports.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.career_tracking import CareerGoal, CareerGoalPlan
from app.services.goal_overview import build_goal_overview


class GoalPlanDisabled(ValueError):
    """Storage is behind an explicit approval flag."""


class GoalPlanNotFound(ValueError):
    """No owned goal for this user."""


class GoalPlanConflict(ValueError):
    """Digest, budget or version no longer matches the preview."""


def _out(row: CareerGoalPlan, *, dedup: bool = False,
         current_digest: str | None = None) -> dict[str, Any]:
    return {
        "id": row.id, "goal_id": row.goal_id, "version": row.version,
        "status": row.status, "weekly_hours": row.weekly_hours,
        "source_digest": row.source_digest, "source_goal_revision": row.source_goal_revision,
        "request_key": row.request_key, "snapshot": row.snapshot,
        "kind": "goal_budget_snapshot", "executable": False,
        "source_status": (
            "redacted" if row.status == "redacted"
            else "archived" if row.status == "archived"
            else "source_changed" if current_digest is not None
            and row.source_digest != current_digest
            else "current"
        ),
        "can_reconfirm": (
            row.status == "confirmed" and current_digest is not None
            and row.source_digest != current_digest
        ),
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "dedup": dedup,
    }


def snapshot_analysis_ids(snapshot: Any) -> set[str]:
    """T04: one dependency extractor for every known snapshot source field."""
    if not isinstance(snapshot, dict):
        return set()
    ids: set[str] = set()
    for key in ("source_analysis_ids",):
        value = snapshot.get(key)
        if isinstance(value, list):
            ids.update(item for item in value if isinstance(item, str) and item)
    for section in ("stages", "unestimated", "needs_attention"):
        value = snapshot.get(section)
        if not isinstance(value, list):
            continue
        for item in value:
            if not isinstance(item, dict):
                continue
            refs = item.get("source_analysis_ids")
            if isinstance(refs, list):
                ids.update(ref for ref in refs if isinstance(ref, str) and ref)
    return ids


def _request_fingerprint(
    user_id: str, goal_id: str, weekly_hours: int, expected_digest: str,
    expected_goal_revision: int | None,
) -> str:
    """B2: an idempotency key is bound to normalized request content."""
    payload = {
        "user_id": user_id, "goal_id": goal_id, "weekly_hours": weekly_hours,
        "expected_digest": expected_digest,
        "expected_goal_revision": expected_goal_revision,
    }
    return hashlib.sha256(json.dumps(
        payload, ensure_ascii=False, sort_keys=True,
    ).encode("utf-8")).hexdigest()


def enabled(settings: Any) -> bool:
    return bool(getattr(settings, "goal_plan_storage_enabled", False))


async def create_plan(
    session: AsyncSession,
    user_id: str,
    goal_id: str,
    *,
    settings: Any,
    weekly_hours: int,
    expected_digest: str,
    request_key: str,
    expected_goal_revision: int | None = None,
) -> dict[str, Any]:
    """Confirm a preview digest into a versioned, user-owned snapshot."""
    if not enabled(settings):
        raise GoalPlanDisabled("goal_plan_storage_disabled: 正式目标计划存储未启用")
    if not request_key or len(request_key) > 80:
        raise GoalPlanConflict("invalid_request_key")
    goal = await session.get(CareerGoal, goal_id)
    if goal is None or goal.user_id != user_id:
        raise GoalPlanNotFound("Career goal not found")
    if not 1 <= weekly_hours <= 80 or weekly_hours != goal.weekly_hours:
        raise GoalPlanConflict("weekly_hours_mismatch: 预算与目标不一致")
    if expected_goal_revision is not None and goal.revision != expected_goal_revision:
        raise GoalPlanConflict("goal_revision_conflict: 目标已变化，请重新预览")

    fingerprint = _request_fingerprint(
        user_id, goal_id, weekly_hours, expected_digest, expected_goal_revision,
    )
    existing = await session.scalar(
        select(CareerGoalPlan).where(
            CareerGoalPlan.user_id == user_id,
            CareerGoalPlan.goal_id == goal_id,
            CareerGoalPlan.request_key == request_key,
        )
    )
    if existing is not None:
        if existing.status == "redacted":
            raise GoalPlanConflict("snapshot_redacted: 已清理的快照不能重放")
        if existing.status == "archived":
            raise GoalPlanConflict("archived_request_key: 归档后请生成新的确认请求")
        prior = (existing.snapshot or {}).get("request") or {}
        if not isinstance(existing.snapshot, dict) or not prior.get("fingerprint"):
            raise GoalPlanConflict("legacy_request_unverified: 旧请求缺少指纹，请重新预览")
        if prior["fingerprint"] != fingerprint:
            raise GoalPlanConflict("request_key_conflict: 同一请求键对应不同确认内容")
        return _out(existing, dedup=True, current_digest=await _current_digest(
            session, user_id, goal_id,
        ))

    overview = await build_goal_overview(session, user_id=user_id, goal_id=goal_id)
    if overview is None:
        raise GoalPlanNotFound("Career goal not found")
    preview = overview["budget_preview"]
    if expected_digest != preview["digest"]:
        raise GoalPlanConflict("preview_digest_mismatch: 预览已变化，请重新确认")

    max_version = await session.scalar(
        select(func.max(CareerGoalPlan.version)).where(
            CareerGoalPlan.user_id == user_id, CareerGoalPlan.goal_id == goal_id,
        )
    )
    row = CareerGoalPlan(
        user_id=user_id, goal_id=goal_id, request_key=request_key,
        version=int(max_version or 0) + 1, status="confirmed",
        weekly_hours=weekly_hours, source_digest=preview["digest"],
        source_goal_revision=goal.revision,
        snapshot={
            **preview,
            "request": {
                "fingerprint": fingerprint,
                "expected_goal_revision": expected_goal_revision,
            },
        },
    )
    session.add(row)
    await session.flush()
    await session.refresh(row)
    return _out(row)


async def list_plans(
    session: AsyncSession, user_id: str, goal_id: str,
) -> list[dict[str, Any]]:
    rows = await session.scalars(
        select(CareerGoalPlan).where(
            CareerGoalPlan.user_id == user_id, CareerGoalPlan.goal_id == goal_id,
        ).order_by(CareerGoalPlan.version.desc())
    )
    current_digest: str | None = None
    if rows:
        overview = await build_goal_overview(session, user_id=user_id, goal_id=goal_id)
        if overview is not None:
            current_digest = overview["budget_preview"]["digest"]
    return [_out(row, current_digest=current_digest) for row in rows]


async def _current_digest(session: AsyncSession, user_id: str, goal_id: str) -> str | None:
    overview = await build_goal_overview(session, user_id=user_id, goal_id=goal_id)
    return overview["budget_preview"]["digest"] if overview else None


async def archive_plan(
    session: AsyncSession, user_id: str, goal_id: str, plan_id: str, *, expected_version: int,
) -> dict[str, Any]:
    """Archive one owned snapshot; never deletes history or progress."""
    row = await session.get(CareerGoalPlan, plan_id)
    if row is None or row.user_id != user_id or row.goal_id != goal_id:
        raise GoalPlanNotFound("Goal plan not found")
    if row.status == "redacted":
        raise GoalPlanConflict("redacted_plan_is_terminal: 已清理快照不能归档")
    if row.version != expected_version:
        raise GoalPlanConflict("plan_version_conflict: 计划已被其他操作更新")
    if row.status == "archived":
        return _out(row, dedup=True)
    row.status = "archived"
    await session.flush()
    await session.refresh(row)
    return _out(row)
