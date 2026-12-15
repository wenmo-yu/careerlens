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
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.career_tracking import CareerGoal
from app.models.job_analysis import JobAnalysis
from app.models.learning import SavedJob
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


def _budget_preview(
    actions: list[dict], current_analyses: list[tuple[str, Any]], weekly_hours: int,
) -> dict:
    """G2 default: read-only, shared-budget preview from existing source steps.

    No new plan table and no write: hours come from the source analyses'
    `learning_path` (one shared estimate per canonical skill), then the existing
    sequential scheduling helper packs them into weeks with the goal's single
    weekly budget. Skills without a source estimate are reported, not guessed.
    """
    hours_by_skill: dict[str, float] = {}
    for _, analysis in current_analyses:
        for step in analysis.learning_path or []:
            skill = step.get("skill")
            hours = step.get("estimated_hours")
            if not isinstance(skill, str) or not isinstance(hours, (int, float)) or hours <= 0:
                continue
            key = normalize_skill(skill).casefold()
            hours_by_skill[key] = min(hours_by_skill.get(key, hours), hours)

    stages: list[dict] = []
    unestimated: list[dict] = []
    for index, action in enumerate(actions, start=1):
        key = normalize_skill(action["skill"]).casefold()
        hours = hours_by_skill.get(key)
        if hours is None:
            unestimated.append({
                "skill": action["skill"], "priority": action["priority"],
                "source_analysis_ids": action["source_analysis_ids"],
                "requirement_ids": action["requirement_ids"],
            })
            continue
        stages.append({
            "stage": index,
            "skill": action["skill"],
            "priority": action["priority"],
            "estimated_hours": hours,
            "source_analysis_ids": action["source_analysis_ids"],
            "requirement_ids": action["requirement_ids"],
        })

    timed = schedule_stages(stages, weekly_hours, {})
    total_hours = round(sum(float(row["estimated_hours"]) for row in timed), 2)
    total_weeks = max(
        (int(row["start_week"]) + int(row["weeks"]) - 1 for row in timed), default=0,
    )
    fingerprint_source = {
        "weekly_hours": weekly_hours,
        "stages": [
            {
                "skill": row["skill"], "hours": row["estimated_hours"],
                "start_week": row["start_week"], "weeks": row["weeks"],
                "source_analysis_ids": row["source_analysis_ids"],
                "requirement_ids": row["requirement_ids"],
            }
            for row in timed
        ],
        "unestimated": [row["skill"] for row in unestimated],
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
        "digest": digest,
        "note": (
            "统一预算只读预览：同一技能跨岗位只计一次估算，"
            "不保存目标级正式计划、不改原分析排期/进度/历史报告；正式存储需另行批准。"
        ),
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

    linked: dict[str, JobAnalysis] = {}
    if jobs:
        rows = await session.scalars(
            select(JobAnalysis).where(
                JobAnalysis.user_id == user_id, JobAnalysis.saved_job_id.in_(list(jobs)),
            ).order_by(JobAnalysis.created_at.desc(), JobAnalysis.id.desc())
        )
        for row in rows:
            if row.saved_job_id in jobs and row.saved_job_id not in linked:
                linked[row.saved_job_id] = row

    # Legacy unlinked analyses can only be *candidates*. Bound the query by the
    # linked jobs' JD text (exact and trimmed) and verify the digest in Python.
    texts = {text for row in jobs.values() for text in (row.jd_text, row.jd_text.strip())}
    unlinked_by_digest: dict[str, list[JobAnalysis]] = {}
    if jobs and texts:
        unlinked = await session.scalars(
            select(JobAnalysis).where(
                JobAnalysis.user_id == user_id, JobAnalysis.saved_job_id.is_(None),
                JobAnalysis.jd_text.in_(list(texts)),
            ).order_by(JobAnalysis.created_at.desc(), JobAnalysis.id.desc())
        )
        for analysis in unlinked:
            if analysis.privacy_redacted:
                continue
            unlinked_by_digest.setdefault(saved_job_digest(analysis.jd_text), []).append(analysis)

    needs_legacy = bool(jobs) and any(
        job_id not in linked and digests[job_id] in unlinked_by_digest for job_id in jobs
    )
    owner_count_by_digest: dict[str, int] = {}
    if needs_legacy:
        # Rare legacy path: count saved jobs user-wide so a candidate is only
        # offered when no other saved job could own the same JD text.
        all_jobs = await session.scalars(select(SavedJob).where(SavedJob.user_id == user_id))
        for row in all_jobs:
            digest = saved_job_digest(row.jd_text)
            owner_count_by_digest[digest] = owner_count_by_digest.get(digest, 0) + 1

    def candidate_for(job_id: str) -> JobAnalysis | None:
        if job_id in linked:
            return None
        digest = digests[job_id]
        matches = unlinked_by_digest.get(digest, [])
        if len(matches) != 1:
            return None
        if job_digest_counts.get(digest) != 1:
            return None
        if owner_count_by_digest.get(digest, 0) != 1:
            return None
        return matches[0]

    has_linked = bool(linked)
    profile: list | None = None
    valid_ids: set[str] = set()
    freshness = None
    live_ids: set[str] | None = None
    if has_linked or unlinked_by_digest:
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
        for row in requirements
        if row["status"] != "covered"
    ]

    focus = None
    if current_analyses:
        focus_job_id, focus_analysis = max(
            current_analyses,
            key=lambda pair: (
                pair[1].created_at.timestamp() if pair[1].created_at else 0.0, pair[1].id,
            ),
        )
        focus = _focus_view(focus_job_id, focus_analysis)

    deleted_ids = [job_id for job_id in job_ids if job_id not in jobs]
    complete = bool(job_ids) and not (
        deleted_ids or missing_count or candidate_count or stale_count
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
        "jobs": job_views,
        "requirements": requirements,
        "actions": actions,
        "budget_preview": _budget_preview(actions, current_analyses, goal.weekly_hours),
        "warnings": warnings,
        "disclaimer": (
            "只读聚合：仅统计目标关联岗位中记录完整且仍然有效的分析；"
            "不修改画像、计划、进度或历史报告，也不把多个岗位的分数合成为录用概率。"
        ),
    }


