"""HY4-C: saved JD comparison and learning progress tracking.

Saved JDs are raw user text, never Evidence. Progress can only attach existing
Evidence IDs; it never creates a new capability fact.
"""

import hashlib
import json
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.models.job_analysis import JobAnalysis
from app.models.learning import LearningScheduleVersion, SavedJob
from app.runtime.store import check_write_scope
from app.security import authorize_user
from app.services import job_links
from app.services.jobs import (
    analysis_availability,
    job_analysis_is_current,
    job_comparison_fields,
    job_inputs,
    live_evidence_ids,
    saved_job_digest,
    snapshot_disagreements,
)
from app.services.learning_progress import (
    LearningPlanNotFound,
    ProgressConflict,
    ProgressCreate,
    owned_plan,
    progress_item,
    read_progress,
    save_progress,
)
from app.services.learning_schedule import (
    analysis_versions,
    commit_schedule,
    effective_schedule,
    original_schedule,
    preview_schedule,
    version_data,
)
from app.services.profile_state import read_build_status

router = APIRouter()
Session = Annotated[AsyncSession, Depends(get_session)]


class SavedJobFields(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    jd_text: str = Field(min_length=1, max_length=40000)
    source_type: str = Field(default="pasted", max_length=30)
    source_url: str | None = Field(default=None, max_length=1000)
    notes: str = Field(default="", max_length=4000)

    def source_hash(self) -> str:
        normalized = f"{self.title.strip().lower()}\n{self.jd_text.strip()}"
        return hashlib.sha256(normalized.encode()).hexdigest()


class SavedJobCreate(SavedJobFields):
    user_id: str = Field(min_length=1, max_length=128)
    # saving a JD after analysing it can establish the exact link.
    analysis_id: str | None = Field(default=None, max_length=36)


class SavedJobUpdate(SavedJobCreate):
    revision: str = Field(min_length=64, max_length=64)


def _saved_job_revision(row: SavedJob) -> str:
    values = [row.title, row.jd_text, row.source_type, row.source_url, row.notes]
    return hashlib.sha256(json.dumps(values, ensure_ascii=False).encode()).hexdigest()


class SavedJobRead(BaseModel):
    id: str
    title: str
    jd_text: str
    source_type: str
    source_url: str | None
    notes: str
    created_at: str
    revision: str

    @classmethod
    def from_row(cls, row: SavedJob) -> "SavedJobRead":
        return cls(
            id=row.id, title=row.title, jd_text=row.jd_text, source_type=row.source_type,
            source_url=row.source_url, notes=row.notes, created_at=row.created_at.isoformat(),
            revision=_saved_job_revision(row),
        )


async def _link_analysis_to_saved_job(session, *, user_id: str,
                                      analysis_id: str | None, saved: SavedJob) -> None:
    if not analysis_id:
        return
    analysis = await session.get(JobAnalysis, analysis_id)
    if (analysis is None or analysis.user_id != user_id
            or analysis.privacy_redacted
            or saved_job_digest(analysis.jd_text) != saved_job_digest(saved.jd_text)):
        raise HTTPException(422, "Analysis does not belong to this saved job")
    if analysis.saved_job_id is None:
        analysis.saved_job_id = saved.id


@router.post("/saved-jobs", response_model=SavedJobRead)
async def save_job(
    payload: SavedJobCreate,
    session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> SavedJobRead:
    await authorize_user(
        session, user_id=payload.user_id, authorization=authorization, required_scope="write"
    )
    await check_write_scope(session, payload.user_id)
    source_hash = payload.source_hash()
    existing = (
        await session.scalars(
            select(SavedJob).where(
                SavedJob.user_id == payload.user_id, SavedJob.source_hash == source_hash
            )
        )
    ).first()
    if existing is not None:
        existing.notes = payload.notes
        await _link_analysis_to_saved_job(
            session, user_id=payload.user_id, analysis_id=payload.analysis_id, saved=existing,
        )
        await session.commit()
        await session.refresh(existing)
        return SavedJobRead.from_row(existing)
    record = SavedJob(
        user_id=payload.user_id, title=payload.title, jd_text=payload.jd_text,
        source_type=payload.source_type, source_url=payload.source_url,
        source_hash=source_hash, notes=payload.notes,
    )
    session.add(record)
    # SavedJob.id 是 flush 时才赋值的 Python default；先 flush 再关联，
    # 避免把 None 写进 analysis.saved_job_id。
    await session.flush()
    await _link_analysis_to_saved_job(
        session, user_id=payload.user_id, analysis_id=payload.analysis_id, saved=record,
    )
    await session.commit()
    await session.refresh(record)
    return SavedJobRead.from_row(record)


@router.get("/saved-jobs", response_model=list[SavedJobRead])
async def list_saved_jobs(
    user_id: str,
    session: Session,
    authorization: Annotated[str | None, Header()] = None,
    q: Annotated[str, Query(max_length=160)] = "",
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int | None, Query(ge=1, le=50)] = None,
) -> list[SavedJobRead]:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read"
    )
    query = select(SavedJob).where(SavedJob.user_id == user_id)
    if q.strip():
        term = q.strip().lower()
        query = query.where(
            func.lower(SavedJob.title).contains(term, autoescape=True)
            | func.lower(SavedJob.jd_text).contains(term, autoescape=True)
        )
    query = query.order_by(SavedJob.created_at.desc(), SavedJob.id.desc()).offset(offset)
    rows = await session.scalars(query.limit(limit) if limit is not None else query)
    return [SavedJobRead.from_row(row) for row in rows]


@router.put("/saved-jobs/{job_id}", response_model=SavedJobRead)
async def update_saved_job(
    job_id: str, payload: SavedJobUpdate, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> SavedJobRead:
    await authorize_user(
        session, user_id=payload.user_id, authorization=authorization, required_scope="write",
    )
    await check_write_scope(session, payload.user_id)
    owned = select(SavedJob).where(SavedJob.user_id == payload.user_id)
    row = await session.scalar(owned.where(SavedJob.id == job_id))
    if row is None:
        raise HTTPException(404, "Saved job not found")
    if _saved_job_revision(row) != payload.revision:
        raise HTTPException(409, "Saved job changed. Reload it before editing.")
    source_hash = payload.source_hash()
    duplicate = await session.scalar(owned.where(
        SavedJob.source_hash == source_hash, SavedJob.id != job_id,
    ))
    if duplicate is not None:
        raise HTTPException(409, "You already saved this job")
    for key, value in payload.model_dump(exclude={"user_id", "revision"}).items():
        setattr(row, key, value)
    row.source_hash = source_hash
    await session.commit()
    return SavedJobRead.from_row(row)


@router.delete("/saved-jobs/{job_id}")
async def delete_saved_job(
    job_id: str,
    user_id: str,
    session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="write"
    )
    await check_write_scope(session, user_id)
    record = await session.scalar(select(SavedJob).where(
        SavedJob.user_id == user_id, SavedJob.id == job_id,
    ))
    if record is None:
        raise HTTPException(status_code=404, detail="Saved job not found")
    await session.delete(record)
    await session.commit()
    return {"deleted": True, "id": job_id}


@router.get("/saved-jobs/compare")
async def compare_saved_jobs(
    user_id: str,
    session: Session,
    authorization: Annotated[str | None, Header()] = None,
    ids: Annotated[list[str] | None, Query()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read"
    )
    query = select(SavedJob).where(SavedJob.user_id == user_id)
    if ids is not None:
        if not 2 <= len(ids) <= 3 or len(ids) != len(set(ids)):
            raise HTTPException(422, "Select two or three distinct saved jobs")
        by_id = {record.id: record for record in await session.scalars(
            query.where(SavedJob.id.in_(ids))
        )}
        if set(by_id) != set(ids):
            raise HTTPException(404, "A saved job is no longer available")
        rows = [by_id[id] for id in ids]
    else:
        rows = list(await session.scalars(query.order_by(SavedJob.created_at.desc()).limit(3)))
    # Analysis ownership comes from saved_job_id, never from JD text.
    linked = await job_links.resolve_exact_links(
        session, user_id, {row.id: row for row in rows},
    )
    profile, valid_ids = await job_inputs(session, user_id, require_profile=False)
    freshness = await read_build_status(session, user_id)
    live_ids = await live_evidence_ids(session, user_id)
    jobs = []
    for row in rows:
        analysis = linked.get(row.id)
        comparison = {"freshness": "missing"}
        if analysis is not None:
            comparison = (
                {
                    **job_comparison_fields(analysis),
                    "saved_job_id": analysis.saved_job_id,
                    "availability": analysis_availability(
                        analysis, profile, valid_ids, freshness, live_ids,
                        source_status=job_links.source_status(analysis, row),
                    ),
                }
                if job_analysis_is_current(
                    analysis, profile, valid_ids, freshness, live_ids,
                )
                else {
                    "freshness": "stale",
                    "saved_job_id": analysis.saved_job_id,
                    "availability": {
                        "freshness": "historical",
                        "freshness_reasons": snapshot_disagreements(
                            (analysis.report or {}).get("input_snapshot"), analysis, freshness,
                        ) or ["rule_state_mismatch"],
                        "source_status": job_links.source_status(analysis, row),
                        "capabilities": {
                            "view_history": True, "generate_current_report": False,
                            "use_as_current_job": False,
                        },
                    },
                }
            )
        jobs.append({
            **SavedJobRead.from_row(row).model_dump(),
            "analysis": comparison,
        })
    return {
        "count": len(rows),
        "jobs": jobs,
        "note": (
            "仅保存用户提供的 JD 原句与更正；"
            "规则分需对每份 JD 分别运行岗位分析，勿把重复要求算两次。"
        ),
    }


@router.get("/saved-jobs/{job_id}", response_model=SavedJobRead)
async def get_saved_job(
    job_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> SavedJobRead:
    """exact, user-scoped read for deep links; never search by title."""
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    record = await session.get(SavedJob, job_id)
    if record is None or record.user_id != user_id:
        raise HTTPException(404, "Saved job not found")
    return SavedJobRead.from_row(record)


@router.get("/learning/plans/{plan_id}")
async def get_learning_plan(
    plan_id: str,
    user_id: str,
    session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read"
    )
    try:
        plan = await owned_plan(session, user_id, plan_id)
        return {
            **await read_progress(session, user_id, plan_id),
            "original_schedule": original_schedule(plan),
            "effective_schedule": await effective_schedule(session, plan),
        }
    except LearningPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc


@router.post("/learning/plans/{plan_id}/progress")
async def upsert_progress(
    plan_id: str,
    payload: ProgressCreate,
    user_id: str,
    session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="write"
    )
    try:
        existing = await save_progress(session, user_id, plan_id, payload)
    except LearningPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except ProgressConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await session.commit()
    plan = await owned_plan(session, user_id, plan_id)
    estimate = next(
        (step.get("estimated_hours") for step in plan.learning_path
         if step.get("stage") == payload.stage and step.get("skill") == payload.skill),
        None,
    )
    return progress_item(existing, plan_estimate=estimate)

class ScheduleInput(BaseModel):
    weekly_hours: int = Field(ge=1, le=80)


class ScheduleCommit(ScheduleInput):
    expected_revision: int = Field(ge=0)
    fingerprint: str = Field(pattern=r"^[0-9a-f]{64}$")
    request_key: UUID


@router.post("/learning/plans/{plan_id}/schedule/preview")
async def preview_learning_schedule(
    plan_id: str, payload: ScheduleInput, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    try:
        return await preview_schedule(
            session, await owned_plan(session, user_id, plan_id), payload.weekly_hours,
        )
    except LearningPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/learning/plans/{plan_id}/schedule/commit")
async def save_learning_schedule(
    plan_id: str, payload: ScheduleCommit, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="write",
    )
    try:
        result = await commit_schedule(
            session, user_id, plan_id, weekly_hours=payload.weekly_hours,
            expected_revision=payload.expected_revision, fingerprint=payload.fingerprint,
            request_key=str(payload.request_key),
        )
    except LearningPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except ProgressConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await session.commit()
    return result


@router.get("/learning/plans/{plan_id}/schedule/versions")
async def list_learning_schedules(
    plan_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=50)] = 15,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    try:
        plan = await owned_plan(session, user_id, plan_id)
    except LearningPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    rows = (await session.scalars(analysis_versions(user_id, plan.id)
        .order_by(LearningScheduleVersion.version.desc()).offset(offset).limit(limit + 1))).all()
    return {
        "original_schedule": original_schedule(plan),
        "items": [version_data(row, plan) for row in rows[:limit]], "has_more": len(rows) > limit,
    }
