"""W06 G1: read-only, user-scoped goal overview across linked saved jobs.

The goal's own `saved_job_ids` are the authority: jobs are read by exact id,
never from a paged list window. Analyses join a job only through the recorded
`saved_job_id` (see `prepare_job_analysis`); legacy unlinked analyses are shown
as unconfirmed candidates only when the match is unambiguous, and never enter
the aggregate. Nothing here writes a record, calls a model or retrieval index,
averages scores into a probability, or touches learning plans / progress.
"""

from __future__ import annotations

import hashlib
import json
from copy import deepcopy
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.career_tracking import CareerGoal, JobApplication
from app.models.job_analysis import JobAnalysis
from app.models.learning import LearningProgress, LearningScheduleVersion, SavedJob
from app.services import job_links
from app.services.job_requirements import normalize_skill
from app.services.jobs import (
    aggregate_groups,
    job_analysis_is_current,
    job_decision_fields,
    job_inputs,
    live_evidence_ids,
    saved_job_digest,
)
from app.services.learning_schedule import SCHEDULE_ALGORITHM, schedule_stages
from app.services.profile_state import read_build_status

OVERVIEW_SCHEMA = "goal_overview_v1"

# Worst-first severity when one analysis lists the same capability twice:
# never let a strong duplicate hide a gap.
_STATUS_RANK = {"covered": 0, "partial": 1, "unknown": 2, "gap": 3}
_MATCH_STATUS = {"strong": "covered", "partial": "partial", "unknown": "unknown", "gap": "gap"}
_QUALIFICATION_STATUS = {"met": "covered", "not_met": "gap", "unknown": "unknown"}


def _canonical(name: Any) -> str:
    text = name if isinstance(name, str) and name.strip() else "未命名要求"
    return normalize_skill(text).casefold()


def _worst(current: str | None, incoming: str) -> str:
    if current is None:
        return incoming
    return incoming if _STATUS_RANK[incoming] > _STATUS_RANK[current] else current


def _entry(
    *, key: str, name: str, category: str, priority: str, minimum_level,
    alternative: bool, alternative_names: list[str] | None,
) -> dict:
    return {
        "key": key, "name": name, "category": category, "priority": priority,
        "minimum_level": minimum_level, "alternative": alternative,
        "alternative_names": alternative_names,
        "jobs": {}, "sources": {},
    }


def _record(entry: dict, *, job_id: str, analysis_id: str, status: str,
            requirement_ids: list[str]) -> None:
    entry["jobs"][job_id] = _worst(entry["jobs"].get(job_id), status)
    bucket = entry["sources"].setdefault(analysis_id, [])
    for requirement_id in requirement_ids:
        if isinstance(requirement_id, str) and requirement_id and requirement_id not in bucket:
            bucket.append(requirement_id)


def _collect_analysis(entries: dict[str, dict], analysis: JobAnalysis, job_id: str) -> None:
    """Fold one *current* analysis into capability entries.

    Identity is canonical name + category + priority + minimum level; an
    alternative group is its own entry keyed by its member set, so synonyms,
    "or" groups, required vs preferred and qualifications never collapse.
    """
    report = analysis.report if isinstance(analysis.report, dict) else {}
    requirements = [row for row in (analysis.requirements or []) if isinstance(row, dict)]
    by_id = {row.get("id"): row for row in requirements if row.get("id")}

    groups = report.get("group_results")
    if not isinstance(groups, list):
        groups = aggregate_groups(analysis.matches or [])
    for group in groups:
        if not isinstance(group, dict):
            continue
        rep = group.get("representative") if isinstance(group.get("representative"), dict) else {}
        category = rep.get("category") or "skill"
        priority = group.get("priority") or rep.get("priority") or "required"
        status = _MATCH_STATUS.get(group.get("status"), "unknown")
        member_ids = [item for item in (group.get("member_ids") or []) if isinstance(item, str)]
        alternative = bool(rep.get("alternative_group")) or len(member_ids) > 1
        if alternative:
            names: list[str] = []
            requirement_ids: list[str] = []
            for member_id in member_ids:
                source = by_id.get(member_id) or {}
                member_name = source.get("name") or member_id
                if member_name not in names:
                    names.append(member_name)
                if source.get("id"):
                    requirement_ids.append(source["id"])
            canonical_members = sorted({_canonical(name) for name in names})
            key = f"alt:{category}:{priority}:{'|'.join(canonical_members)}"
            entry = entries.get(key) or _entry(
                key=key, name=" 或 ".join(names) or rep.get("name") or "任选要求",
                category=category, priority=priority, minimum_level=None,
                alternative=True, alternative_names=names,
            )
            entries[key] = entry
        else:
            source = by_id.get(rep.get("id")) or {}
            name = rep.get("name") or source.get("name") or "未命名要求"
            minimum_level = rep.get("minimum_level", source.get("minimum_level"))
            level_key = "" if minimum_level is None else str(minimum_level)
            key = f"{category}:{priority}:{_canonical(name)}:{level_key}"
            entry = entries.get(key) or _entry(
                key=key, name=name, category=category, priority=priority,
                minimum_level=minimum_level, alternative=False, alternative_names=None,
            )
            entries[key] = entry
            requirement_ids = [rep.get("id") or source.get("id") or name]
        _record(
            entry, job_id=job_id, analysis_id=analysis.id, status=status,
            requirement_ids=requirement_ids,
        )

    coverage = report.get("match_coverage")
    coverage = coverage if isinstance(coverage, dict) else {}
    for row in coverage.get("qualification_checks") or []:
        if not isinstance(row, dict):
            continue
        name = row.get("name") or "资格要求"
        priority = row.get("priority") or "required"
        key = f"qualification:{priority}:{_canonical(name)}"
        entry = entries.get(key) or _entry(
            key=key, name=name, category="qualification", priority=priority,
            minimum_level=None, alternative=False, alternative_names=None,
        )
        entries[key] = entry
        _record(
            entry, job_id=job_id, analysis_id=analysis.id,
            status=_QUALIFICATION_STATUS.get(row.get("status"), "unknown"),
            requirement_ids=[row.get("requirement_id") or name],
        )


def _finalize_requirements(entries: dict[str, dict], job_order: list[str]) -> list[dict]:
    order = {job_id: index for index, job_id in enumerate(job_order)}
    rows: list[dict] = []
    for entry in entries.values():
        jobs = [
            {"saved_job_id": job_id, "status": entry["jobs"][job_id]}
            for job_id in sorted(entry["jobs"], key=lambda value: order.get(value, len(order)))
        ]
        counts = {
            status: sum(1 for row in jobs if row["status"] == status)
            for status in _STATUS_RANK
        }
        status = "covered"
        for candidate in ("gap", "unknown", "partial"):
            if counts[candidate]:
                status = candidate
                break
        job_count = len(jobs)
        rows.append({
            **entry,
            "jobs": jobs,
            "sources": [
                {"analysis_id": analysis_id, "requirement_ids": ids}
                for analysis_id, ids in sorted(entry["sources"].items())
            ],
            "job_count": job_count,
            "required_jobs": job_count if entry["priority"] == "required" else 0,
            "preferred_jobs": job_count if entry["priority"] == "preferred" else 0,
            "covered_jobs": counts["covered"],
            "partial_jobs": counts["partial"],
            "unknown_jobs": counts["unknown"],
            "gap_jobs": counts["gap"],
            "status": status,
        })
    rows.sort(key=lambda row: (
        row["priority"] != "required", -row["job_count"], -_STATUS_RANK[row["status"]],
        row["category"], row["name"].casefold(), row["key"],
    ))
    return rows


def _candidate_view(analysis: JobAnalysis, *, current: bool) -> dict:
    return {
        "analysis_id": analysis.id,
        "title": analysis.title,
        "created_at": analysis.created_at.isoformat() if analysis.created_at else None,
        "freshness": "current" if current else "stale",
        "requires_confirmation": True,
    }


def _focus_view(job_id: str, analysis: JobAnalysis) -> dict:
    report = analysis.report if isinstance(analysis.report, dict) else {}
    decision = job_decision_fields(report)
    qualification = decision.get("qualification_summary") or {}
    needs_review = bool(
        decision.get("unresolved_required")
        or (decision.get("required_unknown_count") or 0) > 0
        or (decision.get("required_gap_count") or 0) > 0
        or (qualification.get("required_not_met") or 0) > 0
        or (qualification.get("required_unknown") or 0) > 0
    )
    return {
        "saved_job_id": job_id,
        "analysis_id": analysis.id,
        "title": analysis.title,
        "has_learning_path": bool(analysis.learning_path),
        "needs_review": needs_review,
        **decision,
    }


def _action_type(row: dict) -> str:
    """B1: keep decision/verification work distinct from learning work."""
    if row.get("alternative"):
        return "choose_alternative"
    if row.get("category") == "qualification":
        return "verify_qualification"
    if row.get("status") == "unknown":
        return "verify_requirement"
    if row.get("category") in {"skill", "knowledge", "tool"}:
        return "learn_skill"
    return "review_requirement"


def _merge_action_rows(requirements: list[dict]) -> list[dict]:
    """Build independent action objects; never mutate the requirement layer.

    Reusable learning is keyed by canonical capability, not by priority. The
    strictest priority/level and every source pair are preserved; non-learning
    actions stay separate so verification and qualification work is not hidden.
    """
    merged: dict[tuple, dict] = {}
    order: list[tuple] = []
    for original in requirements:
        if original.get("status") == "covered":
            continue
        row = deepcopy(original)
        action_type = _action_type(row)
        if action_type == "learn_skill":
            key = ("learn_skill", _canonical(row.get("name")))
        else:
            key = (action_type, row["key"])

        if key not in merged:
            row["action_type"] = action_type
            row["job_priorities"] = {
                item["saved_job_id"]: row.get("priority")
                for item in row.get("jobs", [])
            }
            merged[key] = row
            order.append(key)
            continue

        prior = merged[key]
        level = row.get("minimum_level")
        if isinstance(level, int) and (
            not isinstance(prior.get("minimum_level"), int) or level > prior["minimum_level"]
        ):
            prior["minimum_level"] = level
        prior["priority"] = (
            "required" if "required" in {prior.get("priority"), row.get("priority")}
            else "preferred"
        )
        prior["status"] = _worst(prior["status"], row["status"])
        jobs = {item["saved_job_id"]: item["status"] for item in prior["jobs"]}
        for item in row["jobs"]:
            jobs[item["saved_job_id"]] = _worst(
                jobs.get(item["saved_job_id"]), item["status"],
            )
        prior["jobs"] = [
            {"saved_job_id": job_id, "status": status} for job_id, status in jobs.items()
        ]
        prior["job_priorities"].update({
            item["saved_job_id"]: row.get("priority")
            for item in row.get("jobs", [])
        })
        sources = {item["analysis_id"]: list(item["requirement_ids"])
                   for item in prior["sources"]}
        for item in row["sources"]:
            bucket = sources.setdefault(item["analysis_id"], [])
            for requirement_id in item["requirement_ids"]:
                if requirement_id not in bucket:
                    bucket.append(requirement_id)
        prior["sources"] = [
            {"analysis_id": analysis_id, "requirement_ids": ids}
            for analysis_id, ids in sources.items()
        ]
        prior["job_count"] = len(prior["jobs"])
        prior["required_jobs"] = sum(
            1 for value in prior["job_priorities"].values() if value == "required"
        )
        prior["preferred_jobs"] = sum(
            1 for value in prior["job_priorities"].values() if value == "preferred"
        )
        for status in _STATUS_RANK:
            prior[f"{status}_jobs"] = sum(
                1 for item in prior["jobs"] if item["status"] == status
            )
    return [merged[key] for key in order]


async def _progress_states(
    session: AsyncSession, user_id: str, analysis_ids: list[str],
) -> dict[str, dict[str, list[LearningProgress]]]:
    """B1/T02: read existing single-job progress; never invent a goal task id."""
    result: dict[str, dict[str, list[LearningProgress]]] = {}
    if not analysis_ids:
        return result
    rows = await session.scalars(select(LearningProgress).where(
        LearningProgress.user_id == user_id,
        LearningProgress.plan_id.in_(analysis_ids),
    ).order_by(LearningProgress.stage, LearningProgress.id))
    for row in rows:
        key = normalize_skill(row.skill).casefold()
        result.setdefault(row.plan_id, {}).setdefault(key, []).append(row)
    return result


async def _schedule_estimates(
    session: AsyncSession, user_id: str, analysis_ids: list[str],
) -> dict[str, dict[tuple[int, str], float]]:
    """B1: prefer the latest saved effective schedule over raw analysis steps."""
    result: dict[str, dict[tuple[int, str], float]] = {}
    if not analysis_ids:
        return result
    rows = await session.scalars(
        select(LearningScheduleVersion).where(
            LearningScheduleVersion.user_id == user_id,
            LearningScheduleVersion.plan_id.in_(analysis_ids),
        ).order_by(LearningScheduleVersion.version.desc())
    )
    for row in rows:
        if row.plan_id in result:
            continue
        estimates: dict[tuple[int, str], float] = {}
        for stage in row.stages or []:
            if not isinstance(stage, dict):
                continue
            skill = stage.get("skill")
            hours = stage.get("estimated_hours")
            if not isinstance(skill, str) or not isinstance(hours, (int, float)):
                continue
            estimates[(int(stage.get("stage", 0)), normalize_skill(skill).casefold())] = hours
        result[row.plan_id] = estimates
    return result


def _budget_preview(
    actions: list[dict], current_analyses: list[tuple[str, Any]], weekly_hours: int,
    *, goal_id: str, goal_revision: int, saved_job_ids: list[str],
    schedule_estimates: dict[str, dict[tuple[int, str], float]],
) -> dict:
    """B1: budget only executable learning tasks, using saved schedule estimates.

    Same-skill estimates are combined conservatively (the stricter/longer
    estimate wins). Non-learning actions stay visible as explicit attention
    items instead of being silently turned into study hours.
    """
    estimates: dict[str, tuple[float, str]] = {}
    for _, analysis in current_analyses:
        effective = schedule_estimates.get(analysis.id, {})
        for step in analysis.learning_path or []:
            skill = step.get("skill")
            raw_hours = step.get("estimated_hours")
            if not isinstance(skill, str) or not isinstance(raw_hours, (int, float)):
                continue
            stage_index = int(step.get("stage", 0))
            key = (stage_index, normalize_skill(skill).casefold())
            hours = effective.get(key, raw_hours)
            if not isinstance(hours, (int, float)) or hours <= 0:
                continue
            basis = "effective_schedule" if key in effective else "analysis_learning_path"
            prior = estimates.get(key[1])
            if prior is None or hours > prior[0] or (
                hours == prior[0] and basis == "effective_schedule"
            ):
                estimates[key[1]] = (float(hours), basis)

    stages: list[dict] = []
    unestimated: list[dict] = []
    needs_attention: list[dict] = []
    for action in actions:
        if action["action_type"] != "learn_skill":
            needs_attention.append({
                "key": action["key"], "skill": action["skill"],
                "action_type": action["action_type"], "priority": action["priority"],
                "status": action["status"],
                "source_analysis_ids": action["source_analysis_ids"],
                "requirement_ids": action["requirement_ids"],
                "reason": {
                    "choose_alternative": "任选条件需用户选择，不自动并入学习工时。",
                    "verify_qualification": "资格/证明条件需用户核对，不能当成技能学习。",
                    "verify_requirement": "证据不足，先核实要求，不猜测工时。",
                }.get(action["action_type"], "需用户判断，未计入学习工时。"),
            })
            continue
        key = normalize_skill(action["skill"]).casefold()
        if action.get("progress_status") in {"verified", "paused"}:
            status = action["progress_status"]
            needs_attention.append({
                "key": action["key"], "skill": action["skill"],
                "action_type": status, "priority": action["priority"],
                "status": action["status"],
                "source_analysis_ids": action["source_analysis_ids"],
                "requirement_ids": action["requirement_ids"],
                "reason": (
                    "已有核对成果，不重复排课；证据不足时请核实成果或更新画像。"
                    if status == "verified" else
                    "用户已暂停该任务，不自动恢复；如需继续请在学习看板恢复。"
                ),
            })
            continue
        found = estimates.get(key)
        if found is None:
            unestimated.append({
                "skill": action["skill"], "priority": action["priority"],
                "source_analysis_ids": action["source_analysis_ids"],
                "requirement_ids": action["requirement_ids"],
            })
            continue
        stages.append({
            "stage": len(stages) + 1,
            "skill": action["skill"],
            "action_type": "learn_skill",
            "priority": action["priority"],
            "minimum_level": action.get("minimum_level"),
            "estimate_basis": found[1],
            "estimated_hours": found[0],
            "progress_status": action.get("progress_status", "not_started"),
            "actual_hours": action.get("actual_hours", 0),
            "pending_override_hours": action.get("pending_override_hours"),
            "source_analysis_ids": action["source_analysis_ids"],
            "saved_job_ids": action["saved_job_ids"],
            "requirement_ids": action["requirement_ids"],
        })

    timed = schedule_stages(stages, weekly_hours, {})
    total_hours = round(sum(float(row["estimated_hours"]) for row in timed), 2)
    total_weeks = max(
        (int(row["start_week"]) + int(row["weeks"]) - 1 for row in timed), default=0,
    )
    fingerprint_source = {
        "goal_id": goal_id,
        "goal_revision": goal_revision,
        "saved_job_ids": saved_job_ids,
        "source_analysis_ids": sorted({analysis.id for _, analysis in current_analyses}),
        "weekly_hours": weekly_hours,
        "stages": [
            {
                "skill": row["skill"], "hours": row["estimated_hours"],
                "action_type": row["action_type"], "estimate_basis": row["estimate_basis"],
                "progress_status": row.get("progress_status", "not_started"),
                "pending_override_hours": row.get("pending_override_hours"),
                "start_week": row["start_week"], "weeks": row["weeks"],
                "source_analysis_ids": row["source_analysis_ids"],
                "saved_job_ids": row.get("saved_job_ids", []),
                "requirement_ids": row["requirement_ids"],
            }
            for row in timed
        ],
        "unestimated": [row["skill"] for row in unestimated],
        "needs_attention": [row["key"] for row in needs_attention],
    }
    digest = hashlib.sha256(json.dumps(
        fingerprint_source, ensure_ascii=False, sort_keys=True,
    ).encode("utf-8")).hexdigest()
    return {
        "algorithm": SCHEDULE_ALGORITHM,
        "weekly_hours": weekly_hours,
        "shared_budget": True,
        "total_hours": total_hours,
        "total_weeks": total_weeks,
        "stages": timed,
        "unestimated": unestimated,
        "needs_attention": needs_attention,
        "digest": digest,
        "note": (
            "统一预算只读预览：只排可执行技能任务，同一技能按更严格估算计一次，"
            "优先采用已保存的有效排期工时；资格、任选与待核实项单独提示。"
            "不保存目标级正式计划、不改原分析排期/进度/历史报告。"
        ),
    }


def _decision_projection(
    *, goal_id: str, jobs: list[dict], actions: list[dict], preview: dict,
    due_applications: list[JobApplication], has_profile: bool,
) -> dict:
    """C1: deterministic next-step decision; browsing focus stays separate."""
    primary = None
    candidates: list[dict] = []
    remaining = 0

    def add(priority: int, code: str, message: str, pane: str, detail: dict,
            *, scope: str = "goal") -> dict:
        return {
            "priority": priority, "code": code, "message": message,
            "target": {"pane": pane, "detail": detail, "scope": scope},
        }

    for row in due_applications:
        related = row.saved_job_id in {item["saved_job_id"] for item in jobs}
        item = add(
            1, "followup_due",
            f"投递 {row.company or '未命名公司'} · {row.role_title or '未命名岗位'} 的跟进已到期。",
            "applications", {"application": row.id},
            scope="goal" if related else "global",
        )
        if primary is None and related:
            primary = item
        else:
            candidates.append(item)
            remaining += 1

    if primary is None and not has_profile and any(
        row["action_type"] == "learn_skill" for row in actions
    ):
        primary = add(
            2, "profile_required",
            "当前任务依赖的画像尚未生成，请先导入材料或重建画像。",
            "profile", {"anchor": "sources"},
        )

    if primary is None:
        for job in jobs:
            if job["state"] not in {"deleted", "candidate", "missing", "stale"}:
                continue
            messages = {
                "deleted": "该收藏岗位已删除，请确认目标关联。",
                "candidate": "该岗位只有未确认的历史分析，请核对后再使用。",
                "missing": "该岗位尚未分析，请打开对应 JD。",
                "stale": "该岗位分析已过期，请重新分析。",
            }
            item = add(
                3, f"job_{job['state']}",
                f"{job.get('title') or '收藏岗位'}：{messages[job['state']]}",
                "matching", {"savedJob": job["saved_job_id"]},
            )
            if primary is None:
                primary = item
            else:
                candidates.append(item)
                remaining += 1

    if primary is None:
        for action in actions:
            if action["action_type"] not in {"verify_requirement", "verify_qualification"}:
                continue
            item = add(
                4, action["action_type"],
                f"要求 {action['skill']} 尚需核实：{action['category']}。",
                "matching", {
                    "requirement": (
                        action["requirement_ids"][0] if action["requirement_ids"] else action["key"]
                    ),
                    "analysis": (
                        action["source_analysis_ids"][0]
                        if action["source_analysis_ids"] else None
                    ),
                    "savedJob": (
                        action["saved_job_ids"][0] if action["saved_job_ids"] else None
                    ),
                },
            )
            if primary is None:
                primary = item
            else:
                candidates.append(item)
                remaining += 1

    if primary is None:
        for stage in preview["stages"]:
            item = add(
                5, "learning_task",
                f"下一步学习 {stage['skill']}（{stage['estimated_hours']} 小时）。",
                "growth", {
                    "goal": goal_id, "action": stage["skill"],
                    "analysis": (
                        stage["source_analysis_ids"][0]
                        if stage.get("source_analysis_ids") else None
                    ),
                    "requirement": (
                        stage["requirement_ids"][0] if stage.get("requirement_ids") else None
                    ),
                    "savedJob": (
                        stage["saved_job_ids"][0] if stage.get("saved_job_ids") else None
                    ),
                },
            )
            if primary is None:
                primary = item
            else:
                candidates.append(item)
                remaining += 1
        for _item in preview["needs_attention"]:
            remaining += 1

    if primary is None:
        primary = add(
            6, "prepare_outputs",
            "关键要求已处理，可整理成果、档案与投递材料（不代表已就业）。",
            "dossier", {},
        )

    return {
        "primary": primary,
        "candidates": candidates[:5],
        "remaining_count": remaining,
        "counts": {
            "due_followups": len(due_applications),
            "jobs_needing_attention": sum(
                1 for job in jobs if job["state"] in {"deleted", "candidate", "missing", "stale"}
            ),
            "verification_actions": sum(
                1 for row in actions
                if row["action_type"] in {"verify_requirement", "verify_qualification"}
            ),
            "learning_tasks": len(preview["stages"]),
        },
    }


async def build_goal_overview(
    session: AsyncSession, *, user_id: str, goal_id: str,
) -> dict | None:
    """Goal-level read-only overview, or None when the goal is not this user's."""
    goal = await session.scalar(select(CareerGoal).where(
        CareerGoal.id == goal_id, CareerGoal.user_id == user_id,
    ))
    if goal is None:
        return None

    job_ids: list[str] = []
    for job_id in goal.saved_job_ids or []:
        if isinstance(job_id, str) and job_id and job_id not in job_ids:
            job_ids.append(job_id)

    jobs: dict[str, SavedJob] = {}
    if job_ids:
        found = await session.scalars(select(SavedJob).where(
            SavedJob.user_id == user_id, SavedJob.id.in_(job_ids),
        ))
        jobs = {row.id: row for row in found}
    digests = {job_id: saved_job_digest(row.jd_text) for job_id, row in jobs.items()}
    job_digest_counts: dict[str, int] = {}
    for digest in digests.values():
        job_digest_counts[digest] = job_digest_counts.get(digest, 0) + 1

    linked = await job_links.resolve_exact_links(session, user_id, jobs)
    # Legacy unlinked analyses remain unconfirmed candidates only.
    legacy_candidates = await job_links.resolve_legacy_candidates(
        session, user_id, jobs, digests, linked,
    )

    def candidate_for(job_id: str) -> JobAnalysis | None:
        return legacy_candidates.get(job_id)

    has_linked = any(linked.values())
    profile: list | None = None
    valid_ids: set[str] = set()
    freshness = None
    live_ids: set[str] | None = None
    if has_linked or legacy_candidates:
        profile, valid_ids = await job_inputs(session, user_id, require_profile=False)
        freshness = await read_build_status(session, user_id)
        live_ids = await live_evidence_ids(session, user_id)

    def is_current(analysis: JobAnalysis) -> bool:
        return job_analysis_is_current(
            analysis, profile or [], valid_ids, freshness, live_ids,
        )

    current_analyses: list[tuple[str, JobAnalysis]] = []
    job_views: list[dict] = []
    warnings: list[dict] = []
    stale_count = missing_count = candidate_count = 0

    for job_id in job_ids:
        job = jobs.get(job_id)
        if job is None:
            job_views.append({
                "saved_job_id": job_id, "title": None, "state": "deleted",
                "analysis_id": None, "candidate": None, "reasons": ["saved_job_deleted"],
            })
            warnings.append({
                "code": "saved_job_deleted", "saved_job_id": job_id,
                "message": "关联的收藏岗位已删除，未计入要求聚合。",
            })
            continue

        analysis = linked.get(job_id)
        if analysis is None:
            candidate = candidate_for(job_id)
            if candidate is not None:
                candidate_count += 1
                job_views.append({
                    "saved_job_id": job_id, "title": job.title, "state": "candidate",
                    "analysis_id": None,
                    "candidate": _candidate_view(candidate, current=is_current(candidate)),
                    "reasons": ["analysis_candidate_unconfirmed"],
                })
                warnings.append({
                    "code": "analysis_candidate_unconfirmed", "saved_job_id": job_id,
                    "message": "找到一份未记录来源的历史分析可能对应此岗位；"
                               "确认归属前只作候选，不计入聚合。",
                })
            else:
                missing_count += 1
                job_views.append({
                    "saved_job_id": job_id, "title": job.title, "state": "missing",
                    "analysis_id": None, "candidate": None, "reasons": ["job_not_analyzed"],
                })
                warnings.append({
                    "code": "job_not_analyzed", "saved_job_id": job_id,
                    "message": "岗位尚未分析，不计入要求聚合，也不算已满足。",
                })
            continue

        if analysis.privacy_redacted:
            stale_count += 1
            job_views.append({
                "saved_job_id": job_id, "title": job.title, "state": "stale",
                "analysis_id": None, "candidate": None, "reasons": ["privacy_redacted"],
            })
            warnings.append({
                "code": "analysis_stale", "saved_job_id": job_id,
                "message": "岗位分析因隐私清理已不可读取，未计入要求聚合。",
            })
            continue

        report = analysis.report if isinstance(analysis.report, dict) else {}
        snapshot = report.get("input_snapshot")
        snapshot = snapshot if isinstance(snapshot, dict) else {}
        saved_meta = snapshot.get("saved_job")
        saved_meta = saved_meta if isinstance(saved_meta, dict) else {}
        recorded_digest = saved_meta.get("jd_digest") or saved_job_digest(analysis.jd_text)
        reasons: list[str] = []
        if saved_job_digest(job.jd_text) != recorded_digest:
            reasons.append("saved_job_edited")
        if not is_current(analysis):
            reasons.append("inputs_changed")
        if reasons:
            stale_count += 1
            job_views.append({
                "saved_job_id": job_id, "title": job.title, "state": "stale",
                "analysis_id": analysis.id, "candidate": None, "reasons": reasons,
            })
            warnings.append({
                "code": "analysis_stale", "saved_job_id": job_id,
                "message": (
                    "收藏岗位内容在分析后已修改，旧分析未计入聚合。"
                    if "saved_job_edited" in reasons
                    else "岗位分析已过期（画像、证据或输入已变化），未计入聚合。"
                ),
            })
            continue

        current_analyses.append((job_id, analysis))
        job_views.append({
            "saved_job_id": job_id, "title": job.title, "state": "current",
            "analysis_id": analysis.id, "candidate": None, "reasons": [],
            "analyzed_at": analysis.created_at.isoformat() if analysis.created_at else None,
        })

    if not job_ids:
        warnings.append({
            "code": "goal_has_no_jobs", "saved_job_id": None,
            "message": "目标尚未关联收藏岗位，暂无可聚合的要求。",
        })

    entries: dict[str, dict] = {}
    for job_id, analysis in current_analyses:
        _collect_analysis(entries, analysis, job_id)
    requirements = _finalize_requirements(entries, job_ids)

    actions = [
        {
            "key": row["key"],
            "action_type": _action_type(row),
            "minimum_level": row.get("minimum_level"),
            "skill": row["name"],
            "category": row["category"],
            "priority": row["priority"],
            "status": row["status"],
            "alternative": row["alternative"],
            "alternative_names": row["alternative_names"],
            "job_count": row["job_count"],
            "required_jobs": row["required_jobs"],
            "preferred_jobs": row["preferred_jobs"],
            "covered_jobs": row["covered_jobs"],
            "partial_jobs": row["partial_jobs"],
            "unknown_jobs": row["unknown_jobs"],
            "gap_jobs": row["gap_jobs"],
            "saved_job_ids": [item["saved_job_id"] for item in row["jobs"]],
            "source_analysis_ids": [item["analysis_id"] for item in row["sources"]],
            "requirement_ids": sorted({
                requirement_id
                for item in row["sources"] for requirement_id in item["requirement_ids"]
            }),
        }
        for row in _merge_action_rows(requirements)
    ]

    progress_rows = await _progress_states(
        session, user_id, [analysis.id for _, analysis in current_analyses],
    )
    for action in actions:
        if action.get("action_type") != "learn_skill":
            continue
        key = normalize_skill(action["skill"]).casefold()
        matches: list[LearningProgress] = []
        for analysis_id in action["source_analysis_ids"]:
            matches.extend(progress_rows.get(analysis_id, {}).get(key, []))
        status = "not_started"
        if any(row.status == "已核对" and row.evidence_ids for row in matches):
            status = "verified"
        elif any(row.status == "暂停" for row in matches):
            status = "paused"
        elif any(row.status == "待提交作品" for row in matches):
            status = "submission_pending"
        elif any(row.status == "进行中" for row in matches):
            status = "in_progress"
        action["progress_status"] = status
        action["actual_hours"] = sum(int(row.actual_hours or 0) for row in matches)
        overrides = [row.estimated_hours_override for row in matches
                     if isinstance(row.estimated_hours_override, int)]
        action["pending_override_hours"] = max(overrides) if overrides else None

    focus = None
    if current_analyses:
        focus_job_id, focus_analysis = max(
            current_analyses,
            key=lambda pair: (
                pair[1].created_at.timestamp() if pair[1].created_at else 0.0, pair[1].id,
            ),
        )
        focus = _focus_view(focus_job_id, focus_analysis)

    today = date.today().isoformat()
    due_rows = list(await session.scalars(
        select(JobApplication).where(
            JobApplication.user_id == user_id,
            JobApplication.next_follow_up_at != "",
            JobApplication.next_follow_up_at <= today,
            JobApplication.stage != "已结束",
        ).order_by(JobApplication.next_follow_up_at, JobApplication.id)
    ))
    schedule_estimates = await _schedule_estimates(
        session, user_id, [analysis.id for _, analysis in current_analyses],
    )

    deleted_ids = [job_id for job_id in job_ids if job_id not in jobs]
    complete = bool(job_ids) and not (
        deleted_ids or missing_count or candidate_count or stale_count
    )
    budget = _budget_preview(
        actions, current_analyses, goal.weekly_hours,
        goal_id=goal.id, goal_revision=goal.revision, saved_job_ids=job_ids,
        schedule_estimates=schedule_estimates,
    )
    return {
        "schema": OVERVIEW_SCHEMA,
        "goal": {
            "id": goal.id, "title": goal.title, "target_role": goal.target_role,
            "weekly_hours": goal.weekly_hours, "status": goal.status,
            "revision": goal.revision,
        },
        "counts": {
            "linked_jobs": len(job_ids),
            "jobs_present": len(jobs),
            "jobs_deleted": len(deleted_ids),
            "analyzed_current": len(current_analyses),
            "analyzed_stale": stale_count,
            # Not confirmed as analyzed: no analysis, or a legacy candidate only.
            "not_analyzed": missing_count + candidate_count,
            "missing": missing_count,
            "candidates": candidate_count,
        },
        "complete": complete,
        "focus": focus,
        "decision": _decision_projection(
            goal_id=goal.id, jobs=job_views, actions=actions,
            preview=budget, due_applications=due_rows, has_profile=profile is not None,
        ),
        "jobs": job_views,
        "requirements": requirements,
        "actions": actions,
        "budget_preview": budget,
        "warnings": warnings,
        "disclaimer": (
            "只读聚合：仅统计目标关联岗位中记录完整且仍然有效的分析；"
            "不修改画像、计划、进度或历史报告，也不把多个岗位的分数合成为录用概率。"
        ),
    }


