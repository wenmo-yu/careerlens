"""Direct route-function tests so coverage traces the async bodies.

The HTTP client tests in test_career_tracking.py exercise the same code through
ASGITransport (anyio worker thread), which the coverage C tracer does not
follow on this platform. Calling the coroutine directly keeps these branches
visible to coverage while still going through authorize/check_write_scope.
"""

from fastapi import HTTPException

from app.api.routes.career_tracking import (
    ApplicationCreate,
    ApplicationUpdate,
    GoalCreate,
    GoalUpdate,
    StageChange,
    change_stage,
    create_application,
    create_goal,
    delete_application,
    delete_goal,
    list_applications,
    list_goals,
    update_application,
    update_goal,
)
from app.security import Principal

UID = "route-direct"


async def _call(fn, *args, **kwargs):
    """Call a route coroutine with a real session from the shared fixture."""
    return await fn(*args, **kwargs)


async def test_direct_goal_routes_are_covered(session_factory):
    principal = Principal(
        user_id=UID, token_id=None,
        scopes=("read", "write", "export", "delete", "manage"),
    )
    auth = None
    # The routes call authorize_user(session, ...). It reads principal from the
    # authorization header in production; tests use the session-scoped user
    # context. We pass a token only if authorization requires it.
    async with session_factory() as session:
        created = await create_goal(
            GoalCreate(user_id=UID, title="直接目标", status="active"),
            session, authorization=auth,
        )
        assert created["title"] == "直接目标"
        assert created["revision"] == 1

        listed = await list_goals(UID, session, authorization=auth)
        assert len(listed["items"]) == 1

        goal_id = created["id"]
        updated = await update_goal(goal_id, GoalUpdate(
            user_id=UID, expected_revision=1,
            fields=GoalCreate(user_id=UID, title="直接目标", status="archived"),
        ), session, authorization=auth)
        assert updated["status"] == "archived"

        deleted = await delete_goal(goal_id, UID, session, authorization=auth)
        assert deleted["deleted"] is True
        try:
            await delete_goal(goal_id, UID, session, authorization=auth)
        except HTTPException as exc:
            assert exc.status_code == 404
        else:
            raise AssertionError("second delete should be 404")
    assert principal.user_id == UID  # keep principal referenced for clarity


async def test_direct_application_routes_are_covered(session_factory):
    auth = None
    async with session_factory() as session:
        created = await create_application(
            ApplicationCreate(
                user_id=UID, company="直连公司", role_title="直连岗位",
                applied_at="2026-12-01", next_follow_up_at="2026-12-20",
            ),
            session, authorization=auth,
        )
        app_id = created["id"]
        assert created["history"][0]["stage"] == "待评估"

        listed = await list_applications(UID, session, authorization=auth, q="直连")
        assert len(listed["items"]) == 1
        empty = await list_applications(UID, session, authorization=auth, q="无匹配")
        assert empty["items"] == []

        advanced = await change_stage(app_id, StageChange(
            user_id=UID, stage="已投递", note="直连流转", expected_revision=1,
        ), session, authorization=auth)
        assert advanced["stage"] == "已投递"

        edited = await update_application(app_id, ApplicationUpdate(
            user_id=UID, expected_revision=2,
            fields=ApplicationCreate(
                user_id=UID, company="直连公司", role_title="资深直连岗位",
                stage="笔试/面试", note="直连编辑",
            ),
        ), session, authorization=auth)
        assert edited["stage"] == "笔试/面试"

        deleted = await delete_application(app_id, UID, session, authorization=auth)
        assert deleted["deleted"] is True
        try:
            await delete_application(app_id, UID, session, authorization=auth)
        except HTTPException as exc:
            assert exc.status_code == 404
        else:
            raise AssertionError("second delete should be 404")
