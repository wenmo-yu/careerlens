"""T03: review decisions must bind to real requirement/candidate pairs."""

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.api.routes.review_decisions import (
    DecisionCreate,
    DecisionWithdraw,
    list_decisions,
    record_decision,
    withdraw_decision,
)
from app.models.evidence import Evidence
from app.models.job_analysis import JobAnalysis
from app.models.profile import ProfileBuildState, ProfileItem
from app.models.review_decision import RequirementReviewDecision
from app.security import Principal
from app.services import jobs as jobs_service
from app.services.privacy import delete_evidence_record

USER = "review-user"
JD = "必须精通 Kubernetes。"


async def _seed(session):
    session.add_all([
        Evidence(
            id="e-k8s", user_id=USER, source_type="note", source_name="实习记录",
            content="负责 K8s 集群升级与 Python 服务维护。",
        ),
        ProfileItem(
            id="p-python", user_id=USER, category="skill", name="Python",
            level=4, confidence=0.9, evidence_ids=["e-k8s"], details={},
        ),
        ProfileBuildState(
            user_id=USER, evidence_revision=1, profile_revision=1,
            built_from_evidence_revision=1,
        ),
    ])
    await session.flush()
    values = await jobs_service.prepare_job_analysis(
        session, USER, title="平台工程师", jd_text=JD, weekly_hours=10,
    )
    requirement_id = values["requirements"][0]["id"]
    values["report"]["requirement_reviews"] = [{
        "requirement_id": requirement_id, "requirement_name": "Kubernetes",
        "priority": "required", "baseline_status": "unknown",
        "review_status": "candidates_found",
        "candidates": [{
            "evidence_id": "e-k8s", "source_name": "实习记录",
            "quote": "负责 K8s 集群升级", "reference_check": "exact_quote",
            "semantic_review": "not_reviewed", "confirmation": "unconfirmed",
        }],
        "diagnostics": {},
    }]
    values["report"]["referenced_evidence_ids"] = ["e-k8s"]
    analysis = JobAnalysis(user_id=USER, **values)
    session.add(analysis)
    await session.commit()
    return analysis.id, requirement_id


def _payload(requirement_id, **overrides):
    values = {
        "user_id": USER, "requirement_id": requirement_id, "evidence_id": "e-k8s",
        "decision": "maybe_support", "note": "待本人核对", "expected_revision": 0,
    }
    values.update(overrides)
    return DecisionCreate(**values)


async def test_decision_requires_real_requirement_and_candidate(session_factory):
    async with session_factory() as session:
        analysis_id, requirement_id = await _seed(session)
        assert await session.get(JobAnalysis, analysis_id) is not None
        created = await record_decision(analysis_id, _payload(requirement_id), session)
        assert created["status"] == "draft" and created["revision"] == 1
        with pytest.raises(HTTPException) as wrong_req:
            await record_decision(analysis_id, _payload("r-other"), session)
        assert wrong_req.value.status_code == 422
        with pytest.raises(HTTPException) as wrong_evidence:
            await record_decision(
                analysis_id,
                _payload(requirement_id, evidence_id="e-other", expected_revision=0), session,
            )
        assert wrong_evidence.value.status_code == 422
        listed = await list_decisions(analysis_id, USER, session)
        assert len(listed["items"]) == 1


async def test_update_requires_revision_and_withdraw_keeps_history(session_factory):
    async with session_factory() as session:
        analysis_id, requirement_id = await _seed(session)
        created = await record_decision(analysis_id, _payload(requirement_id), session)
        with pytest.raises(HTTPException) as missing:
            await record_decision(analysis_id, DecisionCreate(
                user_id=USER, requirement_id=requirement_id, evidence_id="e-k8s",
                decision="uncertain",
            ), session)
        assert missing.value.status_code == 422
        with pytest.raises(HTTPException) as stale:
            await record_decision(
                analysis_id,
                _payload(requirement_id, decision="uncertain", expected_revision=5), session,
            )
        assert stale.value.status_code == 409
        updated = await record_decision(
            analysis_id,
            _payload(requirement_id, decision="uncertain", expected_revision=1), session,
        )
        assert updated["decision"] == "uncertain" and updated["revision"] == 2
        withdrew = await withdraw_decision(
            created["id"], DecisionWithdraw(user_id=USER, expected_revision=2), session,
        )
        assert withdrew["status"] == "withdrawn" and withdrew["revision"] == 3


async def test_evidence_delete_clears_note_without_reviving_terminal_state(session_factory):
    async with session_factory() as session:
        analysis_id, requirement_id = await _seed(session)
        await record_decision(analysis_id, _payload(requirement_id), session)
        decision_id = (await list_decisions(analysis_id, USER, session))["items"][0]["id"]
        withdrew = await withdraw_decision(
            decision_id, DecisionWithdraw(user_id=USER, expected_revision=1), session,
        )
        assert withdrew["note"] == "待本人核对"
        evidence = await session.get(Evidence, "e-k8s")
        await delete_evidence_record(
            session, record=evidence, principal=Principal(USER, None, ("*",)), commit=False,
        )
        await session.commit()
        row = await session.scalar(select(RequirementReviewDecision).where(
            RequirementReviewDecision.id == decision_id,
        ))
        assert row is not None and row.status == "withdrawn" and row.note == ""
        assert row.revision == withdrew["revision"] + 1
