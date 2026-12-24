"""P4 concurrency and fairness: pending seats and per-user scheduling."""

import asyncio

import pytest

from app.core.config import get_settings
from app.models.multi import AgentTask
from app.models.run import AgentRun
from app.runtime.agent import multi, store, store_claim
from app.runtime.agent.scheduler import SchedulerConfig


async def _queue(factory, *, user: str, text: str) -> str:
    async with factory.begin() as session:
        record = await store.create_session(session, user_id=user, title=text)
        run, _ = await store.submit_turn(
            session,
            user_id=user,
            session_id=record.id,
            text=text,
            token_id=None,
            request_key=f"p4:{user}:{record.id}",
        )
        return run.id


async def test_claim_fair_across_users_and_respects_per_user_cap(session_factory):
    a1 = await _queue(session_factory, user="user-a", text="a1")
    await asyncio.sleep(0.002)
    a2 = await _queue(session_factory, user="user-a", text="a2")
    await asyncio.sleep(0.002)
    a3 = await _queue(session_factory, user="user-a", text="a3")
    await asyncio.sleep(0.002)
    b1 = await _queue(session_factory, user="user-b", text="b1")

    async with session_factory.begin() as session:
        first = await store.claim_agent_run(
            session, owner="scheduler", max_running=4, max_running_per_user=2,
        )
        second = await store.claim_agent_run(
            session, owner="scheduler", max_running=4, max_running_per_user=2,
        )
        third = await store.claim_agent_run(
            session, owner="scheduler", max_running=4, max_running_per_user=2,
        )
        blocked = await store.claim_agent_run(
            session, owner="scheduler", max_running=4, max_running_per_user=2,
        )
        assert [first.run_id, second.run_id, third.run_id] == [a1, b1, a2]
        assert blocked is None  # user-a already holds two running slots

    async with session_factory.begin() as session:
        finished = await session.get(AgentRun, a1)
        finished.status = "succeeded"
        finished.result = {"message": "done", "citations": [], "usage": {}}

    async with session_factory.begin() as session:
        resumed = await store.claim_agent_run(
            session, owner="scheduler", max_running=4, max_running_per_user=2,
        )
        assert resumed is not None and resumed.run_id == a3


async def test_parked_coordinator_releases_pending_seat(session_factory, monkeypatch):
    settings = get_settings().model_copy(update={"agent_pending_per_user": 4})
    monkeypatch.setattr(store, "get_settings", lambda: settings)
    monkeypatch.setattr(store_claim, "get_settings", lambda: settings)

    async with session_factory.begin() as session:
        identity = await store.create_session(
            session, user_id="cap-user", title="lead", workspace_id="default",
        )
        run, _ = await store.submit_turn(
            session,
            user_id="cap-user",
            session_id=identity.id,
            text="lead a team",
            token_id=None,
            request_key="p4:cap:lead",
        )
        parent_run_id = run.id

    async with session_factory.begin() as session:
        claim = await store.claim_agent_run(session, owner="scheduler", max_running=2)
        assert claim is not None and claim.run_id == parent_run_id
        generation = await store.bind_generation(session, claim=claim)
        await store.acknowledge(session, claim=claim, generation=generation, slot_id="s1")

    async with session_factory.begin() as session:
        parent_run, _ = await store.require_active_execution(
            session, claim, generation=generation, lock=True,
        )
        team = await multi.delegate(
            session,
            run=parent_run,
            args={
                "title": "并行团队",
                "experts": [
                    {"role": "researcher", "input": "查证据"},
                    {"role": "reviewer", "input": "复核证据"},
                ],
            },
            invocation_id="p4-team",
            args_digest="a" * 64,
            continuation={"turn": 0},
        )
        assert team["waiting"] is True
        await session.refresh(parent_run, ["status", "error_code"])
        assert (parent_run.status, parent_run.error_code) == (
            "interrupted", store.AWAITING_EXPERTS,
        )
        # Two queued children consume seats; the parked coordinator does not.
        assert await store.available_agent_slots(session, "cap-user") == 2

    async with session_factory.begin() as session:
        tasks = await multi.list_team_tasks(
            session, user_id="cap-user", team_id=team["team_id"],
        )
        parent_task = next(item for item in tasks if item.parent_id is None)
        for child in (item for item in tasks if item.parent_id is not None):
            child.status = "succeeded"
            child.result = {"text": "done", "citations": []}
            child_run = await session.get(AgentRun, child.run_id)
            child_run.status = "succeeded"
            child_run.attempts = 1
            child_run.result = {"message": "done", "citations": [], "usage": {}}
        await session.flush()
        await multi.refresh_parent(
            session, user_id="cap-user", parent_id=parent_task.id,
        )
        assert (await session.get(AgentTask, parent_task.id)).status == "succeeded"
        # The coordinator is now waiting to resume, so it counts again.
        assert await store.available_agent_slots(session, "cap-user") == 3

    for index in range(3):
        async with session_factory.begin() as session:
            extra = await store.create_session(
                session, user_id="cap-user", title=f"extra {index}",
            )
            await store.submit_turn(
                session, user_id="cap-user", session_id=extra.id, text=f"extra {index}",
                token_id=None, request_key=f"p4:cap:extra-{index}",
            )
            assert await store.available_agent_slots(session, "cap-user") == 2 - index

    with pytest.raises(store.AgentQueueFull):
        async with session_factory.begin() as session:
            extra = await store.create_session(
                session, user_id="cap-user", title="extra blocked",
            )
            await store.submit_turn(
                session, user_id="cap-user", session_id=extra.id, text="blocked",
                token_id=None, request_key="p4:cap:extra-blocked",
            )


def test_scheduler_config_reads_per_user_cap(monkeypatch):
    settings = get_settings().model_copy(
        update={"agent_max_running": 4, "agent_max_running_per_user": 1}
    )
    monkeypatch.setattr(
        "app.runtime.agent.scheduler_support.get_settings", lambda: settings,
    )
    config = SchedulerConfig.from_settings()
    assert config.max_running == 4
    assert config.max_running_per_user == 1
