"""C2.2: user decisions on requirement-evidence candidates.

The endpoints record a review decision only. They never assign a profile
level, never modify the immutable analysis, and never treat a button click as
a capability fact or as permission to send material to a model.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.models.evidence import Evidence
from app.models.job_analysis import JobAnalysis
from app.models.review_decision import RequirementReviewDecision
from app.runtime.store import check_write_scope
from app.security import authorize_user

router = APIRouter()
Session = Annotated[AsyncSession, Depends(get_session)]
DECISIONS = frozenset({"maybe_support", "irrelevant", "contradiction", "uncertain"})


class DecisionCreate(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    requirement_id: str = Field(min_length=1, max_length=80)
    evidence_id: str = Field(min_length=1, max_length=36)
    decision: Literal["maybe_support", "irrelevant", "contradiction", "uncertain"]
    note: str = Field(default="", max_length=2000)
    expected_revision: int | None = Field(default=None, ge=1)


class DecisionWithdraw(BaseModel):
    user_id: str = Field(min_length=1, max_length=128)
    expected_revision: int = Field(ge=1)


def _out(row: RequirementReviewDecision) -> dict:
    return {
        "id": row.id, "analysis_id": row.analysis_id,
        "requirement_id": row.requirement_id, "evidence_id": row.evidence_id,
        "decision": row.decision, "status": row.status, "note": row.note,
        "revision": row.revision, "profile_effect": "draft_only",
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


async def _owned_analysis(session: AsyncSession, user_id: str, analysis_id: str) -> JobAnalysis:
    row = await session.get(JobAnalysis, analysis_id)
    if row is None or row.user_id != user_id or row.privacy_redacted:
        raise HTTPException(404, "Job analysis not found")
    return row


@router.get("/analyses/{analysis_id}/decisions", response_model=dict)
async def list_decisions(
    analysis_id: str, user_id: str, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=user_id, authorization=authorization, required_scope="read",
    )
    await _owned_analysis(session, user_id, analysis_id)
    rows = await session.scalars(
        select(RequirementReviewDecision).where(
            RequirementReviewDecision.user_id == user_id,
            RequirementReviewDecision.analysis_id == analysis_id,
        ).order_by(RequirementReviewDecision.created_at.desc())
    )
    return {"items": [_out(row) for row in rows]}


@router.post("/analyses/{analysis_id}/decisions", response_model=dict, status_code=201)
async def record_decision(
    analysis_id: str, payload: DecisionCreate, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=payload.user_id, authorization=authorization, required_scope="write",
    )
    await check_write_scope(session, payload.user_id)
    await _owned_analysis(session, payload.user_id, analysis_id)
    evidence = await session.get(Evidence, payload.evidence_id)
    if (evidence is None or evidence.user_id != payload.user_id
            or getattr(evidence, "privacy_redacted", False)):
        raise HTTPException(404, "Evidence not found")
    existing = await session.scalar(
        select(RequirementReviewDecision).where(
            RequirementReviewDecision.user_id == payload.user_id,
            RequirementReviewDecision.analysis_id == analysis_id,
            RequirementReviewDecision.requirement_id == payload.requirement_id,
            RequirementReviewDecision.evidence_id == payload.evidence_id,
        ).with_for_update()
    )
    if existing is not None:
        if (payload.expected_revision is not None
                and existing.revision != payload.expected_revision):
            raise HTTPException(409, "Review decision changed elsewhere")
        existing.decision = payload.decision
        existing.status = "draft"
        existing.note = payload.note
        existing.revision += 1
        await session.flush()
        await session.refresh(existing)
        await session.commit()
        return _out(existing)
    row = RequirementReviewDecision(
        user_id=payload.user_id, analysis_id=analysis_id,
        requirement_id=payload.requirement_id, evidence_id=payload.evidence_id,
        decision=payload.decision, status="draft", note=payload.note,
    )
    session.add(row)
    await session.flush()
    await session.refresh(row)
    await session.commit()
    return _out(row)


@router.post("/decisions/{decision_id}/withdraw", response_model=dict)
async def withdraw_decision(
    decision_id: str, payload: DecisionWithdraw, session: Session,
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    await authorize_user(
        session, user_id=payload.user_id, authorization=authorization, required_scope="write",
    )
    await check_write_scope(session, payload.user_id)
    row = await session.get(RequirementReviewDecision, decision_id)
    if row is None or row.user_id != payload.user_id:
        raise HTTPException(404, "Review decision not found")
    if row.revision != payload.expected_revision:
        raise HTTPException(409, "Review decision changed elsewhere")
    row.status = "withdrawn"
    row.revision += 1
    await session.commit()
    await session.refresh(row)
    return _out(row)
