"""W0/A1: shared, user-scoped mapping from saved jobs to analyses.

The saved job id is the authority. JD text is only used to surface unconfirmed
legacy candidates, never to attribute an analysis to a different saved job.
Both the goal overview and ordinary job comparison use the same exact resolver.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job_analysis import JobAnalysis
from app.models.learning import SavedJob
from app.services.jobs import saved_job_digest


async def resolve_exact_links(
    session: AsyncSession, user_id: str, jobs: dict[str, SavedJob],
) -> dict[str, JobAnalysis | None]:
    """Latest non-redacted-linked analysis per owned saved job, keyed by job id."""
    result: dict[str, JobAnalysis | None] = {job_id: None for job_id in jobs}
    if not jobs:
        return result
    rows = await session.scalars(
        select(JobAnalysis).where(
            JobAnalysis.user_id == user_id,
            JobAnalysis.saved_job_id.in_(list(jobs)),
        ).order_by(JobAnalysis.created_at.desc(), JobAnalysis.id.desc())
    )
    for row in rows:
        job_id = row.saved_job_id
        if job_id in jobs and result.get(job_id) is None:
            result[job_id] = row
    return result


async def resolve_legacy_candidates(
    session: AsyncSession,
    user_id: str,
    jobs: dict[str, SavedJob],
    digests: dict[str, str],
    linked: dict[str, JobAnalysis | None],
) -> dict[str, JobAnalysis]:
    """Unambiguous, unlinked legacy analyses: candidates, never current owners."""
    if not jobs:
        return {}
    texts = {text for row in jobs.values() for text in (row.jd_text, row.jd_text.strip())}
    if not texts:
        return {}
    unlinked = await session.scalars(
        select(JobAnalysis).where(
            JobAnalysis.user_id == user_id,
            JobAnalysis.saved_job_id.is_(None),
            JobAnalysis.jd_text.in_(list(texts)),
        ).order_by(JobAnalysis.created_at.desc(), JobAnalysis.id.desc())
    )
    by_digest: dict[str, list[JobAnalysis]] = {}
    for analysis in unlinked:
        if analysis.privacy_redacted:
            continue
        by_digest.setdefault(saved_job_digest(analysis.jd_text), []).append(analysis)

    digest_counts: dict[str, int] = {}
    for digest in digests.values():
        digest_counts[digest] = digest_counts.get(digest, 0) + 1
    needs_owner_count = any(
        linked.get(job_id) is None and digests[job_id] in by_digest for job_id in jobs
    )
    owner_counts: dict[str, int] = {}
    if needs_owner_count:
        all_jobs = await session.scalars(
            select(SavedJob).where(SavedJob.user_id == user_id)
        )
        for row in all_jobs:
            digest = saved_job_digest(row.jd_text)
            owner_counts[digest] = owner_counts.get(digest, 0) + 1

    candidates: dict[str, JobAnalysis] = {}
    for job_id, digest in digests.items():
        if linked.get(job_id) is not None:
            continue
        matches = by_digest.get(digest, [])
        if len(matches) != 1 or digest_counts.get(digest) != 1:
            continue
        if owner_counts.get(digest, 0) != 1:
            continue
        candidates[job_id] = matches[0]
    return candidates


def source_status(analysis: JobAnalysis, saved_job: SavedJob | None) -> str:
    """A2: source state of an analysis relative to its saved job (if any)."""
    if not analysis.saved_job_id:
        return "unlinked"
    if saved_job is None:
        return "linked_deleted"
    if saved_job_digest(saved_job.jd_text) != saved_job_digest(analysis.jd_text):
        return "linked_edited"
    return "linked_current"
