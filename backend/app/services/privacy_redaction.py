"""Redaction helpers, record counts and deletion receipt shaping (split from privacy).

These functions contain the pure field-dependency checks and derived-data
redaction used by both single-evidence deletion and account deletion. They have
no FastAPI dependency and are imported back into ``app.services.privacy`` for
existing callers.
"""

from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.account_deletion import AccountDeletionReceipt, DeletionWork
from app.models.career_documents import CareerDocumentVersion, CareerDossier
from app.models.career_tracking import CareerGoalPlan
from app.models.conversation import ConversationMessage, ConversationThread
from app.models.evidence import Evidence
from app.models.job_analysis import JobAnalysis
from app.models.learning import LearningProgress, LearningScheduleVersion
from app.models.profile_extension import ProfileExtension
from app.models.profile_update import ProfileUpdateProposal
from app.models.review_decision import RequirementReviewDecision
from app.services import goal_plan
from app.services.evidence_dependencies import depends_on


def _serialize(record, fields: tuple[str, ...]) -> dict:
    result = {}
    for field in fields:
        value = getattr(record, field)
        result[field] = value.isoformat() if isinstance(value, datetime) else value
    return result


def _valid_refs(value) -> bool:
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def _report_depends_on(content, evidence_id: str) -> bool:
    if not isinstance(content, dict) or not _valid_refs(content.get("referenced_evidence_ids")):
        return True
    if evidence_id in content["referenced_evidence_ids"]:
        return True
    catalog = content.get("evidence_catalog", [])
    if not isinstance(catalog, list):
        return True
    return (
        any(
            not isinstance(entry, dict) or not isinstance(entry.get("id"), str)
            or entry["id"] == evidence_id for entry in catalog
        )
        or _rows_depend_on(content.get("job_matching"), evidence_id)
        or _rows_depend_on(content.get("core_capabilities"), evidence_id)
        or depends_on(content, evidence_id=evidence_id)
    )


def _analysis_depends_on(report, evidence_id: str) -> bool:
    """W03a reference fields that the legacy `matches` scan does not cover."""
    if not isinstance(report, dict):
        return True
    reviews = report.get("requirement_reviews")
    refs = report.get("referenced_evidence_ids")
    if reviews is None and refs is None:
        return False
    if reviews is not None and not isinstance(reviews, list):
        return True
    if refs is not None and not _valid_refs(refs):
        return True
    return depends_on(report, evidence_id=evidence_id)


def _rows_depend_on(rows, evidence_id: str) -> bool:
    # Delegated so a new reference field cannot slip past redaction; unknown
    # shapes count as a dependency (ADR 0034).
    return depends_on(rows, evidence_id=evidence_id)


async def _redact_derived_data(session: AsyncSession, record: Evidence) -> set[str]:
    user_id, evidence_id = record.user_id, record.id
    affected_analyses = set()
    for item in await session.scalars(select(JobAnalysis).where(JobAnalysis.user_id == user_id)):
        has_conflict_ref = isinstance(item.matches, list) and any(
            isinstance(row, dict) and evidence_id in (row.get("conflicting_evidence_ids") or [])
            for row in item.matches
        )
        if (
            not item.privacy_redacted and not has_conflict_ref
            and not _rows_depend_on(item.matches, evidence_id)
            and not _analysis_depends_on(item.report, evidence_id)
        ):
            continue
        affected_analyses.add(item.id)
        item.matches, item.gaps, item.learning_path = [], [], []
        item.score = 0.0  # Database placeholder, unavailable at every public reader.
        item.report = {"privacy_redacted": True}

    # C2.2/A3: review decisions are derived from Evidence and must be
    # withdrawn with the source; their withdrawn state preserves the audit
    # trail without keeping an actionable candidate.
    decision_query = select(RequirementReviewDecision).where(
        RequirementReviewDecision.user_id == user_id,
    )
    if affected_analyses:
        decision_query = decision_query.where(
            (RequirementReviewDecision.evidence_id == evidence_id)
            | (RequirementReviewDecision.analysis_id.in_(affected_analyses))
        )
    else:
        decision_query = decision_query.where(
            RequirementReviewDecision.evidence_id == evidence_id,
        )
    for decision in await session.scalars(decision_query):
        if decision.status == "withdrawn" and not decision.note:
            continue
        decision.status = "withdrawn"
        decision.note = ""
        decision.revision += 1

    # evidence is redacted, keep only minimal version metadata.
    goal_plans = list(await session.scalars(
        select(CareerGoalPlan).where(CareerGoalPlan.user_id == user_id)
    ))
    for plan in goal_plans:
        snapshot = plan.snapshot if isinstance(plan.snapshot, dict) else {}
        serialized = json.dumps(snapshot, ensure_ascii=False, sort_keys=True)
        source_ids = goal_plan.snapshot_analysis_ids(plan.snapshot)
        if (not isinstance(plan.snapshot, dict)
                or source_ids & affected_analyses
                or evidence_id in serialized):
            plan.snapshot = {
                "redacted": True,
                "reason": "source_evidence_deleted",
                "source_schema": "redacted-v1",
            }
            plan.status = "redacted"
            plan.source_digest = ""
            plan.source_goal_revision = 0

    if affected_analyses:
        await session.execute(delete(LearningScheduleVersion).where(
            LearningScheduleVersion.user_id == user_id,
            LearningScheduleVersion.plan_id.in_(affected_analyses),
        ))

    for item in await session.scalars(
        select(LearningProgress).where(LearningProgress.user_id == user_id)
    ):
        if item.plan_id in affected_analyses:
            await session.delete(item)
            continue
        refs = item.evidence_ids
        if _valid_refs(refs) and evidence_id not in refs:
            continue
        item.evidence_ids = (
            [value for value in refs if value != evidence_id] if _valid_refs(refs) else []
        )
        item.note = ""
        item.revision += 1

    for item in await session.scalars(
        select(ProfileExtension).where(ProfileExtension.user_id == user_id)
    ):
        if not _valid_refs(item.evidence_ids) or evidence_id in item.evidence_ids:
            await session.delete(item)

    dossier = await session.get(CareerDossier, user_id)
    if dossier is not None and any(evidence_id in entry.get("source_refs", [])
                                   for entry in dossier.entries):
        dossier.entries = [
            {**entry, "source_refs": [ref for ref in entry.get("source_refs", [])
                                     if ref != evidence_id]}
            for entry in dossier.entries
        ]
        dossier.revision += 1
    versions = await session.scalars(select(CareerDocumentVersion).where(
        CareerDocumentVersion.user_id == user_id,
    ))
    for version in versions:
        if (
            evidence_id in version.input_snapshot.get("source_refs", [])
            or version.input_snapshot.get("analysis_id") in affected_analyses
        ):
            await session.delete(version)

    metadata = record.source_metadata
    proposal_id = metadata.get("proposal_id") if isinstance(metadata, dict) else None
    if isinstance(proposal_id, str):
        await session.execute(delete(ProfileUpdateProposal).where(
            ProfileUpdateProposal.user_id == user_id, ProfileUpdateProposal.id == proposal_id,
        ))
    return affected_analyses


async def _redact_conversation_references(
    session: AsyncSession, *, user_id: str, evidence_id: str, original: str,
) -> int:
    threads = set(await session.scalars(
        select(ConversationThread.thread_id).where(ConversationThread.user_id == user_id)
    ))
    for item in await session.scalars(
        select(ConversationMessage).where(ConversationMessage.user_id == user_id)
    ):
        threads.add(item.thread_id)
        refs = item.evidence_ids
        if (
            (item.role == "assistant" and (not _valid_refs(refs) or evidence_id in refs))
            or (original.strip() and original.strip() in item.content)
        ):
            item.content = "[内容已随关联证据清除]"
            item.evidence_ids = []
    if get_settings().uses_postgres_checkpoint:
        session.add_all(DeletionWork(kind="checkpoint", subject=thread) for thread in threads)
        return len(threads)
    return 0


async def _count_user_records(
    session: AsyncSession, model: type, user_id: str
) -> int:
    return int(
        await session.scalar(
            select(func.count()).select_from(model).where(model.user_id == user_id)
        )
        or 0
    )


async def deletion_receipt(session: AsyncSession, receipt: AccountDeletionReceipt) -> dict:
    work = list(await session.scalars(select(DeletionWork).where(
        DeletionWork.receipt_id == receipt.id,
    )))
    vectors = [item for item in work if item.kind == "vector_user"]
    checkpoints = [item for item in work if item.kind == "checkpoint"]

    def status(items, default: str) -> str:
        states = {item.status for item in items}
        if "failed" in states:
            return "failed"
        if "pending" in states:
            return "queued"
        return "deleted" if states else default

    # No registered collection means the local/hash backend has no external
    # vectors to clean; that is a completed cleanup, not an unknown one.
    vector_status = status(vectors, "deleted")
    checkpoint_status = status(
        checkpoints, receipt.vector_result.get("checkpoint_status", "deleted"),
    )
    statuses = {vector_status, checkpoint_status}
    cleanup_status = (
        "failed" if statuses & {"failed", "unavailable"} else "pending" if "queued" in statuses
        else "completed" if statuses == {"deleted"} else "unknown"
    )
    return {
        "deleted": True,
        "receipt_id": receipt.id,
        "deleted_counts": receipt.deleted_counts,
        "vector_result": {"status": vector_status, "backend": "qdrant"},
        "checkpoint_result": {
            "status": checkpoint_status,
            "deleted": sum(item.status == "completed" for item in checkpoints)
            if checkpoints else receipt.vector_result.get("checkpoint_count", 0),
        },
        "cleanup_status": cleanup_status,
        "pending_targets": sum(item.status == "pending" for item in work),
        "completed_targets": sum(item.status == "completed" for item in work),
        "failed_targets": sum(item.status == "failed" for item in work),
        "cleanup_attempts": sum(item.attempts for item in work),
        "last_error_codes": sorted({item.last_error for item in work if item.last_error}),
        "created_at": receipt.created_at,
    }
