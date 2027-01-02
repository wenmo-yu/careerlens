"""Long-term career goals and job application tracking.

Both are user-owned process records. They never create capability facts: a goal
only points at the user's own saved jobs, and an application only links existing
owned records while keeping a lightweight stage history.
"""

import re
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_session
from app.models.career_documents import CareerDocumentVersion
from app.models.career_tracking import CareerGoal, JobApplication
from app.models.job_analysis import JobAnalysis
from app.models.learning import SavedJob
from app.runtime.store import check_write_scope
from app.security import authorize_user
from app.services import goal_plan
from app.services.goal_overview import build_goal_overview

router = APIRouter()
Session = Annotated[AsyncSession, Depends(get_session)]


async def atomic_update(
    session: AsyncSession, model: type, *, row_id: str, user_id: str,
    expected_revision: int, values: dict, not_found: str, conflict: str,
):
    """Compare-and-swap on revision. Returns the refreshed row or raises HTTP.

    The WHERE clause includes the revision, so two concurrent writers that both
    read revision N cannot both succeed: the second UPDATE matches 0 rows. This
    is a database-level atomic update, not a read-then-write check.
    """
    stmt = (
        update(model)
        .where(
            model.id == row_id,
            model.user_id == user_id,
            model.revision == expected_revision,
        )
        .values(**values, revision=model.revision + 1)
        .execution_options(synchronize_session="fetch")
    )
    result = await session.execute(stmt)
    if result.rowcount != 1:
        # Distinguish "not owned / gone" from "changed concurrently".
        exists = await session.scalar(select(model.id).where(
            model.id == row_id, model.user_id == user_id,
        ))
        raise HTTPException(409 if exists is not None else 404,
                            conflict if exists is not None else not_found)
    await session.flush()
    return await session.get(model, row_id)


GOAL_STATUS = {"active", "archived"}
STAGES = ("待评估", "准备投递", "已投递", "笔试/面试", "Offer", "已结束")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_MONTH = re.compile(r"^\d{4}-\d{2}$")


def _valid_date(value: str) -> bool:
    if not value:
        return True
    if not _DATE.fullmatch(value):
        return False
    try:
        date.fromisoformat(value)
        return True
    except ValueError:
        return False


class GoalFields(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    target_role: str = Field(default="", max_length=255)
    target_date: str = Field(default="", max_length=7)
    # ge=1：周工时为 0 会让预算/排期计算除零；创建与更新目标时即拒绝。
    weekly_hours: int = Field(default=1, ge=1, le=80)
    status: str = Field(default="active", max_length=20)
    saved_job_ids: list[str] = Field(default_factory=list)
    note: str = Field(default="", max_length=4000)

    def normalized(self) -> dict:
        if self.status not in GOAL_STATUS:
            raise ValueError(f"status must be one of {sorted(GOAL_STATUS)}")
        if self.target_date and not _MONTH.fullmatch(self.target_date):
            raise ValueError("target_date must be YYYY-MM")
        if self.target_date:
            year, month = (int(part) for part in self.target_date.split("-"))
            if not 1 <= month <= 12 or not 2000 <= year <= 2100:
                raise ValueError("target_date must be a valid YYYY-MM")
        if len(self.saved_job_ids) > 20:
            raise ValueError("at most 20 saved jobs may be linked")
        return {
            "title": self.title, "target_role": self.target_role,
            "target_date": self.target_date, "weekly_hours": self.weekly_hours,
            "status": self.status, "saved_job_ids": list(self.saved_job_ids),
            "note": self.note,
        }


class GoalCreate(GoalFields):
    user_id: str = Field(min_length=1, max_length=128)


class GoalUpdate(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    fields: GoalFields
    expected_revision: int = Field(ge=0)


class GoalPlanConfirm(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    weekly_hours: int = Field(ge=1, le=80)
    expected_digest: str = Field(min_length=64, max_length=64)
    request_key: str = Field(min_length=1, max_length=80)
    expected_goal_revision: int | None = Field(default=None, ge=1)
    confirmed: bool = False


class GoalPlanArchive(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    expected_version: int = Field(ge=1)


def _goal_out(row: CareerGoal) -> dict:
    return {
        "id": row.id, "title": row.title, "target_role": row.target_role,
        "target_date": row.target_date, "weekly_hours": row.weekly_hours,
        "status": row.status, "saved_job_ids": row.saved_job_ids, "note": row.note,
        "revision": row.revision, "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


async def _check_saved_job_refs(session, user_id: str, ids: list[str]) -> None:
    if not ids:
        return
    if len(ids) != len(set(ids)):
        raise HTTPException(422, "Duplicate saved job reference")
    found = set(await session.scalars(select(SavedJob.id).where(
        SavedJob.user_id == user_id, SavedJob.id.in_(ids),
    )))
    if not set(ids) <= found:
        raise HTTPException(422, "Goal may only link your own saved jobs")


@router.post("/career-goals", response_model=dict)
async def create_goal(
    payload: GoalCreate, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    try:
        fields = payload.normalized()
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await _check_saved_job_refs(session, payload.user_id, fields["saved_job_ids"])
    duplicate = await session.scalar(select(CareerGoal.id).where(
        CareerGoal.user_id == payload.user_id, CareerGoal.title == payload.title,
    ))
    if duplicate:
        raise HTTPException(409, "A goal with this title already exists")
    row = CareerGoal(user_id=payload.user_id, **fields)
    session.add(row)
    try:
        await session.commit()
    except IntegrityError as exc:
        # Two concurrent creates can both pass the pre-check; the unique
        # constraint is the final authority. Surface it as a normal 409.
        await session.rollback()
        raise HTTPException(409, "A goal with this title already exists") from exc
    await session.refresh(row)
    return _goal_out(row)


@router.get("/career-goals", response_model=dict)
async def list_goals(
    user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    rows = await session.scalars(select(CareerGoal).where(
        CareerGoal.user_id == user_id,
    ).order_by(CareerGoal.created_at.desc(), CareerGoal.id.desc()))
    return {"items": [_goal_out(row) for row in rows]}


@router.put("/career-goals/{goal_id}", response_model=dict)
async def update_goal(
    goal_id: str, payload: GoalUpdate, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    existing = await session.scalar(select(CareerGoal.id).where(
        CareerGoal.id == goal_id, CareerGoal.user_id == payload.user_id,
    ))
    if existing is None:
        raise HTTPException(404, "Career goal not found")
    try:
        fields = payload.fields.normalized()
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await _check_saved_job_refs(session, payload.user_id, fields["saved_job_ids"])
    duplicate = await session.scalar(select(CareerGoal.id).where(
        CareerGoal.user_id == payload.user_id, CareerGoal.title == fields["title"],
        CareerGoal.id != goal_id,
    ))
    if duplicate:
        raise HTTPException(409, "A goal with this title already exists")
    try:
        row = await atomic_update(
            session, CareerGoal, row_id=goal_id, user_id=payload.user_id,
            expected_revision=payload.expected_revision, values=fields,
            not_found="Career goal not found",
            conflict="Career goal changed. Reload it before editing.",
        )
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(409, "A goal with this title already exists") from exc
    await session.refresh(row)
    return _goal_out(row)


def _require_goal_plan_feature() -> None:
    """One gate for all goal-plan routes; hidden when the flag is off."""
    if not goal_plan.enabled(get_settings()):
        raise HTTPException(404, "Goal plan storage is disabled")


async def _authorize_goal_plan_write(
    session, user_id: str, authorization: str | None,
) -> None:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="write",
    )
    await check_write_scope(session, user_id)


@router.get("/career-goals/{goal_id}/overview", response_model=dict)
async def get_goal_overview(
    goal_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    """Read-only aggregate over the goal's linked jobs. Never runs a model."""
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    overview = await build_goal_overview(session, user_id=user_id, goal_id=goal_id)
    if overview is None:
        raise HTTPException(404, "Career goal not found")
    return overview


@router.get("/career-goals/{goal_id}/plans", response_model=dict)
async def list_goal_plans(
    goal_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    """Versioned goal-plan snapshots; hidden while the storage flag is off."""
    _require_goal_plan_feature()
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    return {"items": await goal_plan.list_plans(session, user_id, goal_id)}


@router.post("/career-goals/{goal_id}/plans", response_model=dict, status_code=201)
async def confirm_goal_plan(
    goal_id: str, payload: GoalPlanConfirm, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    """Persist the reviewed budget preview only after explicit confirmation."""
    _require_goal_plan_feature()
    settings = get_settings()
    if not payload.confirmed:
        raise HTTPException(422, "Explicit confirmation is required")
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    try:
        result = await goal_plan.create_plan(
            session, payload.user_id, goal_id, settings=settings,
            weekly_hours=payload.weekly_hours,             expected_digest=payload.expected_digest,
            request_key=payload.request_key,
            expected_goal_revision=payload.expected_goal_revision,
        )
    except goal_plan.GoalPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except (goal_plan.GoalPlanConflict, goal_plan.GoalPlanDisabled) as exc:
        raise HTTPException(409, str(exc)) from exc
    await session.commit()
    return result


@router.post("/career-goals/{goal_id}/plans/{plan_id}/archive", response_model=dict)
async def archive_goal_plan(
    goal_id: str, plan_id: str, payload: GoalPlanArchive, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    _require_goal_plan_feature()
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    try:
        result = await goal_plan.archive_plan(
            session, payload.user_id, goal_id, plan_id,
            expected_version=payload.expected_version,
        )
    except goal_plan.GoalPlanNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except goal_plan.GoalPlanConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    await session.commit()
    return result


@router.delete("/career-goals/{goal_id}", response_model=dict)
async def delete_goal(
    goal_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="write",
    )
    await check_write_scope(session, user_id)
    row = await session.scalar(select(CareerGoal).where(
        CareerGoal.id == goal_id, CareerGoal.user_id == user_id,
    ))
    if row is None:
        raise HTTPException(404, "Career goal not found")
    await session.delete(row)
    await session.commit()
    return {"deleted": True, "id": goal_id}


class ApplicationFields(BaseModel):
    company: str = Field(min_length=1, max_length=255)
    role_title: str = Field(min_length=1, max_length=255)
    stage: str = Field(default="待评估", max_length=30)
    saved_job_id: str | None = Field(default=None, max_length=36)
    analysis_id: str | None = Field(default=None, max_length=36)
    resume_document_id: str | None = Field(default=None, max_length=36)
    applied_at: str = Field(default="", max_length=10)
    next_follow_up_at: str = Field(default="", max_length=10)
    note: str = Field(default="", max_length=4000)

    def normalized(self) -> dict:
        if self.stage not in STAGES:
            raise ValueError(f"stage must be one of {list(STAGES)}")
        if not _valid_date(self.applied_at) or not _valid_date(self.next_follow_up_at):
            raise ValueError("dates must be YYYY-MM-DD or empty")
        return {
            "company": self.company, "role_title": self.role_title, "stage": self.stage,
            "saved_job_id": self.saved_job_id, "analysis_id": self.analysis_id,
            "resume_document_id": self.resume_document_id, "applied_at": self.applied_at,
            "next_follow_up_at": self.next_follow_up_at, "note": self.note,
        }


class ApplicationCreate(ApplicationFields):
    user_id: str = Field(min_length=1, max_length=128)


class ApplicationUpdate(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    fields: ApplicationFields
    expected_revision: int = Field(ge=0)


class StageChange(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    stage: str = Field(max_length=30)
    note: str = Field(default="", max_length=1000)
    expected_revision: int = Field(ge=0)


def _application_out(row: JobApplication, *, deleted_links: set[str] | None = None) -> dict:
    links = {
        "saved_job": row.saved_job_id, "analysis": row.analysis_id,
        "resume_document": row.resume_document_id,
    }
    out = {
        "id": row.id, "company": row.company, "role_title": row.role_title,
        "stage": row.stage, "applied_at": row.applied_at,
        "next_follow_up_at": row.next_follow_up_at, "note": row.note,
        "history": row.history, "revision": row.revision,
        "links": links, "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }
    for key in deleted_links or set():
        out["links"][key] = "来源已删除"
    return out


async def _check_app_refs(session, user_id: str, fields: dict) -> set[str]:
    """Validate owned references; return keys whose source is missing."""
    checks = (
        ("saved_job", SavedJob, fields.get("saved_job_id")),
        ("analysis", JobAnalysis, fields.get("analysis_id")),
        ("resume_document", CareerDocumentVersion, fields.get("resume_document_id")),
    )
    deleted = set()
    for key, model, value in checks:
        if not value:
            continue
        found = await session.scalar(select(model.id).where(
            model.user_id == user_id, model.id == value,
        ))
        if found is None:
            raise HTTPException(422, f"Application may only link your own {key}")
    return deleted


@router.post("/job-applications", response_model=dict)
async def create_application(
    payload: ApplicationCreate, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    try:
        fields = payload.normalized()
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    await _check_app_refs(session, payload.user_id, fields)
    duplicate = await session.scalar(select(JobApplication.id).where(
        JobApplication.user_id == payload.user_id, JobApplication.company == payload.company,
        JobApplication.role_title == payload.role_title,
    ))
    if duplicate:
        raise HTTPException(409, "This application already exists")
    history = [{"stage": fields["stage"], "at": date.today().isoformat(), "note": ""}]
    row = JobApplication(user_id=payload.user_id, history=history, **fields)
    session.add(row)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(409, "This application already exists") from exc
    await session.refresh(row)
    return _application_out(row)


@router.get("/job-applications", response_model=dict)
async def list_applications(
    user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
    q: Annotated[str, Query(max_length=160)] = "",
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    query = select(JobApplication).where(JobApplication.user_id == user_id)
    if q.strip():
        term = q.strip().lower()
        query = query.where(
            JobApplication.company.ilike(f"%{term}%")
            | JobApplication.role_title.ilike(f"%{term}%")
        )
    rows = list(await session.scalars(query.order_by(
        JobApplication.created_at.desc(), JobApplication.id.desc(),
    )))
    # Resolve deleted links in one pass so the UI can show "来源已删除".
    ids = {
        "saved_job": [row.saved_job_id for row in rows if row.saved_job_id],
        "analysis": [row.analysis_id for row in rows if row.analysis_id],
        "resume_document": [row.resume_document_id for row in rows if row.resume_document_id],
    }
    live = {}
    for key, model in (
        ("saved_job", SavedJob), ("analysis", JobAnalysis),
        ("resume_document", CareerDocumentVersion),
    ):
        live[key] = set(await session.scalars(select(model.id).where(
            model.user_id == user_id, model.id.in_(ids[key]),
        ))) if ids[key] else set()
    items = []
    for row in rows:
        missing = {
            key for key, value in (
                ("saved_job", row.saved_job_id), ("analysis", row.analysis_id),
                ("resume_document", row.resume_document_id),
            ) if value and value not in live[key]
        }
        items.append(_application_out(row, deleted_links=missing))
    return {"items": items, "stages": list(STAGES)}


@router.get("/job-applications/{app_id}", response_model=dict)
async def get_application(
    app_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    """exact user-scoped read for application deep links."""
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    row = await session.get(JobApplication, app_id)
    if row is None or row.user_id != user_id:
        raise HTTPException(404, "Application not found")
    return _application_out(row)


@router.put("/job-applications/{app_id}", response_model=dict)
async def update_application(
    app_id: str, payload: ApplicationUpdate, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    row = await session.scalar(select(JobApplication).where(
        JobApplication.id == app_id, JobApplication.user_id == payload.user_id,
    ))
    if row is None:
        raise HTTPException(404, "Application not found")
    try:
        fields = payload.fields.normalized()
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    # Omitted references retain an existing link, including one whose source
    # was deleted. A supplied null is the user's explicit unlink action.
    for key in ("saved_job_id", "analysis_id", "resume_document_id"):
        if key not in payload.fields.model_fields_set:
            fields.pop(key)
    await _check_app_refs(session, payload.user_id, fields)
    duplicate = await session.scalar(select(JobApplication.id).where(
        JobApplication.user_id == payload.user_id, JobApplication.company == fields["company"],
        JobApplication.role_title == fields["role_title"], JobApplication.id != app_id,
    ))
    if duplicate:
        raise HTTPException(409, "This application already exists")
    history = list(row.history)
    if fields["stage"] != row.stage:
        history.append({
            "stage": fields["stage"], "at": date.today().isoformat(), "note": "直接编辑",
        })
    values = {**fields, "history": history}
    try:
        updated = await atomic_update(
            session, JobApplication, row_id=app_id, user_id=payload.user_id,
            expected_revision=payload.expected_revision, values=values,
            not_found="Application not found",
            conflict="Application changed. Reload it before editing.",
        )
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(409, "This application already exists") from exc
    await session.refresh(updated)
    return _application_out(updated)


@router.post("/job-applications/{app_id}/stage", response_model=dict)
async def change_stage(
    app_id: str, payload: StageChange, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    """Record a stage transition. Idempotent by revision; never auto-advances."""
    await _authorize_goal_plan_write(session, payload.user_id, authorization)
    row = await session.scalar(select(JobApplication).where(
        JobApplication.id == app_id, JobApplication.user_id == payload.user_id,
    ))
    if row is None:
        raise HTTPException(404, "Application not found")
    if payload.stage not in STAGES:
        raise HTTPException(422, f"stage must be one of {list(STAGES)}")
    history = list(row.history)
    history.append({
        "stage": payload.stage, "at": date.today().isoformat(), "note": payload.note,
    })
    updated = await atomic_update(
        session, JobApplication, row_id=app_id, user_id=payload.user_id,
        expected_revision=payload.expected_revision,
        values={"stage": payload.stage, "history": history},
        not_found="Application not found",
        conflict="Application changed. Reload it before editing.",
    )
    await session.commit()
    await session.refresh(updated)
    return _application_out(updated)


@router.delete("/job-applications/{app_id}", response_model=dict)
async def delete_application(
    app_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="write",
    )
    await check_write_scope(session, user_id)
    row = await session.scalar(select(JobApplication).where(
        JobApplication.id == app_id, JobApplication.user_id == user_id,
    ))
    if row is None:
        raise HTTPException(404, "Application not found")
    await session.delete(row)
    await session.commit()
    return {"deleted": True, "id": app_id}
