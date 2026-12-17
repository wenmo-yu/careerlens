"""W0/A3: single-Evidence deletion must redact derived goal-plan snapshots."""

from test_goal_overview import USER, _analyze, _goal, _job, _req, _seed

from app.models.career_tracking import CareerGoalPlan
from app.models.evidence import Evidence
from app.security import Principal
from app.services.privacy import delete_evidence_record


async def test_evidence_deletion_redacts_only_affected_goal_plan(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        evidence = await session.get(Evidence, "e-python")
        _job(session, "redact-job", "岗位", "岗位必需条件：能使用 Python 开发。")
        goal = _goal(session, USER, "目标", ["redact-job"])
        analysis = await _analyze(
            session, "岗位", "岗位必需条件：能使用 Python 开发。",
            requirements=[_req("r-python", "Python")], saved_job_id="redact-job",
        )
        # Deterministic dependency for this counterexample: the analysis cites
        # the evidence that is about to be deleted.
        analysis.report = {**analysis.report, "referenced_evidence_ids": [evidence.id]}

        affected = CareerGoalPlan(
            user_id=USER, goal_id=goal.id, request_key="affected", weekly_hours=6,
            source_digest="a" * 64, source_goal_revision=1,
            snapshot={"stages": [{
                "skill": "Python", "source_analysis_ids": [analysis.id], "weeks": 2,
            }]},
        )
        unrelated = CareerGoalPlan(
            user_id=USER, goal_id=goal.id, request_key="unrelated", version=2, weekly_hours=6,
            source_digest="b" * 64, source_goal_revision=1,
            snapshot={"stages": [{
                "skill": "写作", "source_analysis_ids": ["other-analysis"], "weeks": 1,
            }]},
        )
        session.add_all([affected, unrelated])
        await session.commit()

        result = await delete_evidence_record(
            session, record=evidence, principal=Principal(USER, None, ("*",)), commit=False,
        )
        await session.commit()
        await session.refresh(affected)
        await session.refresh(unrelated)

    assert result["deleted"] is True
    assert affected.status == "redacted"
    assert affected.snapshot["redacted"] is True
    assert affected.snapshot["reason"] == "source_evidence_deleted"
    assert affected.source_digest == "" and affected.source_goal_revision == 0
    assert unrelated.status == "confirmed"
    assert unrelated.snapshot["stages"][0]["skill"] == "写作"


async def test_needs_attention_source_is_redacted_and_terminal(session_factory):
    from app.services import goal_plan

    await _seed(session_factory)
    async with session_factory() as session:
        evidence = await session.get(Evidence, "e-python")
        _job(session, "attention-job", "岗位", "岗位必需条件：能使用 Python 开发。")
        goal = _goal(session, USER, "待核对目标", ["attention-job"])
        analysis = await _analyze(
            session, "岗位", "岗位必需条件：能使用 Python 开发。",
            requirements=[_req("r-python", "Python")], saved_job_id="attention-job",
        )
        analysis.report = {**analysis.report, "referenced_evidence_ids": [evidence.id]}
        plan = CareerGoalPlan(
            user_id=USER, goal_id=goal.id, request_key="attention-only", weekly_hours=6,
            source_digest="c" * 64, source_goal_revision=1,
            snapshot={"stages": [], "needs_attention": [{
                "skill": "Python", "action_type": "verify_requirement",
                "source_analysis_ids": [analysis.id],
            }]},
        )
        session.add(plan)
        await session.commit()
        await delete_evidence_record(
            session, record=evidence, principal=Principal(USER, None, ("*",)), commit=False,
        )
        await session.commit()
        await session.refresh(plan)
        assert plan.status == "redacted"
        assert plan.snapshot["redacted"] is True
        import pytest

        with pytest.raises(goal_plan.GoalPlanConflict, match="terminal"):
            await goal_plan.archive_plan(
                session, USER, goal.id, plan.id, expected_version=1,
            )
