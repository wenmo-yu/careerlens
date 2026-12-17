"""W06 G2: confirmed goal-plan snapshots, default-off and non-destructive."""

from types import SimpleNamespace

import pytest
from test_goal_overview import USER, _analyze, _goal, _job, _req, _seed

from app.models.career_tracking import CareerGoalPlan
from app.services import goal_plan
from app.services.goal_overview import build_goal_overview

ON = SimpleNamespace(goal_plan_storage_enabled=True)
OFF = SimpleNamespace(goal_plan_storage_enabled=False)
GAPS = {"confirmed_gaps": ["Docker"], "education": None}


async def _seed_goal(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        _job(session, "plan-job", "岗位", "岗位要求 Docker 容器。")
        goal = _goal(session, USER, "目标计划", ["plan-job"])
        await _analyze(
            session, "岗位", "岗位要求 Docker 容器。",
            requirements=[_req("r-docker", "Docker")], saved_job_id="plan-job",
            self_assessment=GAPS,
        )
        await session.commit()
        return goal.id


async def test_storage_is_disabled_until_explicitly_enabled(session_factory):
    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        with pytest.raises(goal_plan.GoalPlanDisabled):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=OFF, weekly_hours=6,
                expected_digest="0" * 64, request_key="r1",
            )


async def test_confirm_snapshot_does_not_touch_progress_or_goal(session_factory):
    from sqlalchemy import func, select

    from app.models.learning import LearningProgress

    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal_id)
        digest = overview["budget_preview"]["digest"]
        before = await session.scalar(select(func.count()).select_from(LearningProgress))
        result = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="confirm-1",
        )
        await session.commit()
        after = await session.scalar(select(func.count()).select_from(LearningProgress))
    assert result["version"] == 1 and result["status"] == "confirmed"
    assert result["source_digest"] == digest
    assert result["source_goal_revision"] == 1
    assert result["snapshot"]["stages"][0]["skill"] == "Docker"
    assert result["dedup"] is False
    assert before == after == 0


async def test_repeated_request_key_dedups_and_new_key_bumps_version(session_factory):
    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        digest = (await build_goal_overview(session, user_id=USER, goal_id=goal_id))[
            "budget_preview"
        ]["digest"]
        first = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="same",
        )
        repeat = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="same",
        )
        second = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="different",
        )
        await session.commit()
    assert repeat["dedup"] is True and repeat["id"] == first["id"]
    assert second["version"] == 2 and second["dedup"] is False


async def test_digest_and_budget_must_match_the_reviewed_preview(session_factory):
    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        with pytest.raises(goal_plan.GoalPlanConflict, match="weekly_hours"):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=ON, weekly_hours=10,
                expected_digest="0" * 64, request_key="bad-budget",
            )
        with pytest.raises(goal_plan.GoalPlanConflict, match="digest"):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=ON, weekly_hours=6,
                expected_digest="0" * 64, request_key="bad-digest",
            )


async def test_user_isolation_and_archive_cas(session_factory):
    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        digest = (await build_goal_overview(session, user_id=USER, goal_id=goal_id))[
            "budget_preview"
        ]["digest"]
        created = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="archive",
        )
        await session.commit()
    async with session_factory() as session:
        assert await goal_plan.list_plans(session, "other-user", goal_id) == []
        with pytest.raises(goal_plan.GoalPlanNotFound):
            await goal_plan.archive_plan(
                session, "other-user", goal_id, created["id"], expected_version=1,
            )
        with pytest.raises(goal_plan.GoalPlanConflict):
            await goal_plan.archive_plan(
                session, USER, goal_id, created["id"], expected_version=2,
            )
        archived = await goal_plan.archive_plan(
            session, USER, goal_id, created["id"], expected_version=1,
        )
        await session.commit()
    assert archived["status"] == "archived"


async def test_request_key_binds_content_and_goal_revision(session_factory):
    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        digest = (await build_goal_overview(session, user_id=USER, goal_id=goal_id))[
            "budget_preview"
        ]["digest"]
        first = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="bound", expected_goal_revision=1,
        )
        await session.commit()
    async with session_factory() as session:
        repeat = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="bound", expected_goal_revision=1,
        )
        assert repeat["dedup"] is True and repeat["id"] == first["id"]
        assert repeat["version"] == first["version"]
        with pytest.raises(goal_plan.GoalPlanConflict, match="request_key_conflict"):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=ON, weekly_hours=6,
                expected_digest="0" * 64, request_key="bound",
                expected_goal_revision=1,
            )
        with pytest.raises(goal_plan.GoalPlanConflict, match="goal_revision"):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=ON, weekly_hours=6,
                expected_digest=digest, request_key="new-key", expected_goal_revision=9,
            )


async def test_archived_and_legacy_keys_are_not_replayed(session_factory):
    goal_id = await _seed_goal(session_factory)
    async with session_factory() as session:
        digest = (await build_goal_overview(session, user_id=USER, goal_id=goal_id))[
            "budget_preview"
        ]["digest"]
        created = await goal_plan.create_plan(
            session, USER, goal_id, settings=ON, weekly_hours=6,
            expected_digest=digest, request_key="archive-replay",
        )
        await session.commit()
        await goal_plan.archive_plan(
            session, USER, goal_id, created["id"], expected_version=1,
        )
        await session.commit()
        with pytest.raises(goal_plan.GoalPlanConflict, match="archived"):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=ON, weekly_hours=6,
                expected_digest=digest, request_key="archive-replay",
            )
        legacy = CareerGoalPlan(
            user_id=USER, goal_id=goal_id, request_key="legacy-key", version=2,
            status="confirmed", weekly_hours=6, source_digest=digest,
            source_goal_revision=1, snapshot={"stages": []},
        )
        session.add(legacy)
        await session.commit()
        with pytest.raises(goal_plan.GoalPlanConflict, match="legacy_request_unverified"):
            await goal_plan.create_plan(
                session, USER, goal_id, settings=ON, weekly_hours=6,
                expected_digest=digest, request_key="legacy-key",
            )
