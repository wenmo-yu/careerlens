"""M6 team trees and M8 durable schedule gates."""

import pytest
from sqlalchemy import select

from app.models.evidence import Evidence
from app.models.multi import AgentTask, AgentTaskBudgetUse
from app.models.run import AgentRun
from app.models.schedule import AgentScheduleOccurrence
from app.runtime.agent import multi, store
from app.runtime.agent import schedule as schedule_service
from app.runtime.agent.scheduler import AgentScheduler, SchedulerConfig


async def test_team_creates_isolated_child_sessions_and_runs(client):
    response = await client.post(
        "/api/v1/agent/teams",
        json={
            "user_id": "team-user",
            "title": "岗位材料复核",
            "children": [
                {"role": "researcher", "input": "检索 Docker 证据"},
                {"role": "reviewer", "input": "检查证据是否充分"},
                {"role": "synthesizer", "input": "汇总结论"},
            ],
        },
    )
    assert response.status_code == 201, response.text
    team_id = response.json()["team_id"]

    tasks = await client.get(
        f"/api/v1/agent/teams/{team_id}/tasks", params={"user_id": "team-user"}
    )
    assert tasks.status_code == 200
    rows = tasks.json()
    assert len(rows) == 4
    parent = next(row for row in rows if row["parent_id"] is None)
    children = [row for row in rows if row["parent_id"] == parent["id"]]
    assert len(children) == 3
    assert len({row["session_id"] for row in children}) == 3
    assert len({row["run_id"] for row in children}) == 3
    assert all(row["status"] == "queued" for row in children)
    assert parent["status"] == "waiting"


async def test_team_mail_is_idempotent_and_rejects_key_reuse(client):
    team = await client.post(
        "/api/v1/agent/teams",
        json={
            "user_id": "mail-user",
            "title": "团队邮箱",
            "children": [{"role": "researcher", "input": "查证据"}],
        },
    )
    team_id = team.json()["team_id"]
    body = {
        "user_id": "mail-user",
        "message_key": "finding-1",
        "payload": {"summary": "找到两条证据"},
        "citations": ["ev-1"],
    }
    first = await client.post(f"/api/v1/agent/teams/{team_id}/messages", json=body)
    assert first.status_code == 201
    second = await client.post(f"/api/v1/agent/teams/{team_id}/messages", json=body)
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]

    unavailable = await client.post(
        f"/api/v1/agent/teams/{team_id}/messages",
        json={**body, "user_id": "another-account"},
    )
    assert unavailable.status_code == 409

    reused = await client.post(
        f"/api/v1/agent/teams/{team_id}/messages",
        json={**body, "payload": {"summary": "不同内容"}},
    )
    assert reused.status_code == 409

    mail = await client.get(
        f"/api/v1/agent/teams/{team_id}/messages", params={"user_id": "mail-user"}
    )
    assert len(mail.json()) == 1


async def test_cancel_parent_cancels_children_and_runs(client):
    team = await client.post(
        "/api/v1/agent/teams",
        json={
            "user_id": "cancel-user",
            "title": "取消整棵树",
            "children": [
                {"role": "researcher", "input": "A"},
                {"role": "reviewer", "input": "B"},
            ],
        },
    )
    parent_id = team.json()["parent_task_id"]
    cancelled = await client.post(
        f"/api/v1/agent/tasks/{parent_id}/cancel", params={"user_id": "cancel-user"}
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    tasks = await client.get(
        f"/api/v1/agent/teams/{team.json()['team_id']}/tasks",
        params={"user_id": "cancel-user"},
    )
    assert all(row["status"] == "cancelled" for row in tasks.json() if row["parent_id"])


async def test_result_projection_verifies_citations(session_factory):
    async with session_factory.begin() as session:
        parent, children = await multi.create_team(
            session,
            user_id="citation-user",
            workspace_id="default",
            title="引用校验",
            inputs=[{"role": "researcher", "input": "检索"}],
            token_id=None,
        )
        child = children[0]
        session.add(
            Evidence(
                id="ev-live",
                user_id="citation-user",
                source_type="self_statement",
                source_name="synthetic",
                content="有效证据",
            )
        )
        child.result = {
            "text": "结论 " * 1000,
            "citations": ["ev-live", "ev-deleted"],
        }
        await session.flush()
        projection = await multi.project_result(session, user_id="citation-user", task=child)
        assert projection["citations"] == ["ev-live"]
        assert projection["unverified_citations"] == ["ev-deleted"]
        assert projection["truncated"] is True
        assert len(projection["text"]) == 2000


async def test_schedule_trigger_is_idempotent_and_disable_stops_it(client):
    created = await client.post(
        "/api/v1/agent/schedules",
        json={
            "user_id": "plan-user",
            "name": "每小时复盘",
            "prompt": "回顾今天的证据缺口",
            "interval_seconds": 3600,
            "start_at": 1000,
        },
    )
    assert created.status_code == 201, created.text
    schedule_id = created.json()["id"]

    first = await client.post(
        f"/api/v1/agent/schedules/{schedule_id}/trigger",
        params={"user_id": "plan-user", "now": 1000},
    )
    second = await client.post(
        f"/api/v1/agent/schedules/{schedule_id}/trigger",
        params={"user_id": "plan-user", "now": 1000},
    )
    assert first.status_code == 200 and second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert first.json()["status"] == "claimed"

    listed = await client.get(
        "/api/v1/agent/schedules", params={"user_id": "plan-user"}
    )
    assert listed.status_code == 200
    assert listed.json()[0]["next_due"] > 1000

    paused = await client.post(
        f"/api/v1/agent/schedules/{schedule_id}/state",
        json={"user_id": "plan-user", "state": "paused"},
    )
    assert paused.status_code == 200
    blocked = await client.post(
        f"/api/v1/agent/schedules/{schedule_id}/trigger",
        params={"user_id": "plan-user", "now": 5000},
    )
    assert blocked.status_code == 409


async def test_scheduler_syncs_child_result_and_projects_parent(session_factory):
    async with session_factory.begin() as session:
        parent, children = await multi.create_team(
            session,
            user_id="sync-user",
            workspace_id="default",
            title="自动投影",
            inputs=[{"role": "researcher", "input": "查证据"}],
            token_id=None,
        )
        child = children[0]
        session.add(
            Evidence(
                id="ev-1",
                user_id="sync-user",
                source_type="self_statement",
                source_name="synthetic",
                content="有效证据",
            )
        )
        run = await session.get(AgentRun, child.run_id)
        run.status = "succeeded"
        run.attempts = 1
        run.result = {
            "message": "找到一条证据",
            "citations": [{"evidence_id": "ev-1"}],
            "usage": {"output_tokens": 2},
        }
        claim = store.AgentClaim(
            run_id=run.id,
            user_id="sync-user",
            session_id=child.session_id,
            owner="scheduler",
            attempt=1,
            fencing_token=1,
            text="查证据",
        )
    scheduler = AgentScheduler(session_factory, config=SchedulerConfig())
    await scheduler._sync_task(claim)
    await scheduler._sync_task(claim)  # repeated sync must not double-count
    async with session_factory() as session:
        refreshed = await session.get(AgentTask, parent.id)
        assert refreshed.status == "succeeded"
        assert refreshed.result["children"][0]["text"] == "找到一条证据"
        assert refreshed.result["children"][0]["citations"] == ["ev-1"]
        budget = await session.get(AgentTaskBudgetUse, child.id)
        assert budget.attempts == 1
        assert budget.output_tokens == 2


async def test_scheduler_tick_triggers_due_schedules(session_factory):
    async with session_factory.begin() as session:
        await schedule_service.create_schedule(
            session,
            user_id="tick-user",
            workspace_id="default",
            name="周期触发",
            prompt="检查任务",
            interval_seconds=3600,
            actor_token_id=None,
            start_at=schedule_service.now_seconds() - 10,
        )
    scheduler = AgentScheduler(
        session_factory,
        config=SchedulerConfig(max_running=0, warm_target=0, warm_max=0, total_cap=1),
    )
    await scheduler.tick()
    async with session_factory() as session:
        occurrences = list(
            await session.scalars(
                select(AgentScheduleOccurrence).where(
                    AgentScheduleOccurrence.user_id == "tick-user"
                )
            )
        )
    assert len(occurrences) == 1
    assert occurrences[0].status == "claimed"


async def test_misfire_policy_skips_stale_occurrences(session_factory):
    async with session_factory.begin() as session:
        record = await schedule_service.create_schedule(
            session,
            user_id="miss-user",
            workspace_id="default",
            name="错过策略",
            prompt="检查计划",
            interval_seconds=60,
            misfire_policy="skip",
            actor_token_id=None,
            start_at=1000,
        )
        occurrence = await schedule_service.trigger(
            session, user_id="miss-user", schedule_id=record.id, now=10_000
        )
        assert occurrence is not None
        assert occurrence.status == "skipped"
        assert occurrence.reason == "misfire_skipped"
        assert record.next_due > 10_000
        assert record.last_occurrence == 1000


async def test_retry_clones_a_failed_team_without_touching_history(session_factory):
    async with session_factory.begin() as session:
        parent, children = await multi.create_team(
            session,
            user_id="retry-user",
            workspace_id="default",
            title="原始团队",
            inputs=[
                {"role": "researcher", "input": "查证据"},
                {"role": "reviewer", "input": "复核引用"},
            ],
            token_id=None,
        )
        for child in children:
            child.status = "failed"
            child.error = "model_unavailable"

    async with session_factory.begin() as session:
        new_parent, new_children = await multi.retry_task(
            session, user_id="retry-user", task_id=parent.id, token_id=None
        )
        assert new_parent.team_id != parent.team_id
        assert new_parent.title.startswith("重跑：")
        assert sorted(child.role for child in new_children) == ["researcher", "reviewer"]
        assert {child.input for child in new_children} == {"查证据", "复核引用"}

    async with session_factory() as session:
        old = await session.get(multi.AgentTask, parent.id)
        assert old.team_id == parent.team_id
        assert old.title == "原始团队"
        old_children = await multi.list_team_tasks(
            session, user_id="retry-user", team_id=parent.team_id
        )
        assert all(child.status == "failed" for child in old_children if child.parent_id)


async def test_retry_rejects_foreign_and_empty_tasks(session_factory):
    async with session_factory.begin() as session:
        parent, _children = await multi.create_team(
            session,
            user_id="owner-a",
            workspace_id="default",
            title="别人的团队",
            inputs=[{"role": "researcher", "input": "x"}],
            token_id=None,
        )

    async with session_factory() as session:
        with pytest.raises(multi.MultiAgentConflict):
            await multi.retry_task(session, user_id="owner-b", task_id=parent.id, token_id=None)
        with pytest.raises(multi.MultiAgentConflict):
            await multi.retry_task(session, user_id="owner-a", task_id="missing", token_id=None)


async def test_team_dependency_plan_orders_and_validates_children(client):
    created = await client.post(
        "/api/v1/agent/teams",
        json={
            "user_id": "dep-user",
            "title": "依赖团队",
            "children": [
                {"role": "researcher", "input": "查证据"},
                {"role": "reviewer", "input": "复核", "depends_on": ["researcher"]},
            ],
        },
    )
    assert created.status_code == 201, created.text
    tasks = await client.get(
        f"/api/v1/agent/teams/{created.json()['team_id']}/tasks",
        params={"user_id": "dep-user"},
    )
    by_role = {row["role"]: row for row in tasks.json()}
    assert by_role["researcher"]["status"] == "queued"
    assert by_role["reviewer"]["status"] == "waiting"
    assert by_role["reviewer"]["budget"]["depends_on"] == ["researcher"]

    invalid = [
        [{"role": "reviewer", "input": "x", "depends_on": ["researcher"]}],
        [{"role": "researcher", "input": "x", "depends_on": ["researcher"]}],
        [
            {"role": "researcher", "input": "a", "depends_on": ["reviewer"]},
            {"role": "reviewer", "input": "b", "depends_on": ["researcher"]},
        ],
    ]
    for children in invalid:
        response = await client.post(
            "/api/v1/agent/teams",
            json={"user_id": "dep-user", "title": "坏依赖", "children": children},
        )
        assert response.status_code == 409


async def test_scheduler_claim_waits_for_dependency_and_injects_result(session_factory):
    async with session_factory.begin() as session:
        _parent, children = await multi.create_team(
            session,
            user_id="dep-run",
            workspace_id="default",
            title="依赖执行",
            inputs=[
                {"role": "researcher", "input": "查证据"},
                {"role": "reviewer", "input": "复核证据", "depends_on": ["researcher"]},
            ],
            token_id=None,
        )
        researcher, reviewer = children
        session.add(Evidence(
            id="dep-evidence",
            user_id="dep-run",
            source_type="self_statement",
            source_name="synthetic",
            content="有效证据",
        ))

    async with session_factory.begin() as session:
        claim = await store.claim_agent_run(session, owner="scheduler", max_running=4)
        assert claim is not None and claim.run_id == researcher.run_id
        assert "复核证据" not in claim.text
        blocked = await store.claim_agent_run(session, owner="scheduler", max_running=4)
        assert blocked is None

    async with session_factory.begin() as session:
        run = await session.get(AgentRun, researcher.run_id)
        run.status = "succeeded"
        run.attempts = 1
        run.result = {
            "message": "找到一条证据",
            "citations": [{"evidence_id": "dep-evidence"}],
            "usage": {"output_tokens": 2},
        }

    scheduler = AgentScheduler(session_factory, config=SchedulerConfig())
    await scheduler._sync_task(claim)
    await scheduler._sync_task(claim)

    async with session_factory.begin() as session:
        second = await store.claim_agent_run(session, owner="scheduler", max_running=4)
        assert second is not None and second.run_id == reviewer.run_id
        assert "前置专家已完成的结果" in second.text
        assert "找到一条证据" in second.text
        assert "dep-evidence" in second.text
        assert second.text.count("前置专家已完成的结果") == 1


async def test_failed_prerequisite_blocks_dependent_and_fails_parent(session_factory):
    async with session_factory.begin() as session:
        parent, children = await multi.create_team(
            session,
            user_id="dep-fail",
            workspace_id="default",
            title="失败阻塞",
            inputs=[
                {"role": "researcher", "input": "查证据"},
                {"role": "reviewer", "input": "复核证据", "depends_on": ["researcher"]},
            ],
            token_id=None,
        )
        researcher, reviewer = children

    async with session_factory.begin() as session:
        claim = await store.claim_agent_run(session, owner="scheduler", max_running=4)
        assert claim is not None and claim.run_id == researcher.run_id

    async with session_factory.begin() as session:
        run = await session.get(AgentRun, researcher.run_id)
        run.status = "failed"
        run.error_code = "boom"
        run.attempts = 1

    scheduler = AgentScheduler(session_factory, config=SchedulerConfig())
    await scheduler._sync_task(claim)

    async with session_factory() as session:
        reviewer_task = await session.get(AgentTask, reviewer.id)
        parent_task = await session.get(AgentTask, parent.id)
        reviewer_run = await session.get(AgentRun, reviewer.run_id)
        assert reviewer_task.status == "failed"
        assert reviewer_task.error == "dependency_failed"
        assert reviewer_run.status == "cancelled"
        assert parent_task.status == "failed"


async def test_parent_delegation_can_start_a_second_batch_after_first_succeeds(session_factory):
    async with session_factory.begin() as session:
        identity = await store.create_session(
            session, user_id="round-user", title="rounds", workspace_id="default",
        )
        run, _ = await store.submit_turn(
            session,
            user_id="round-user",
            session_id=identity.id,
            text="start",
            token_id=None,
            request_key="round:1",
        )
        run_id = run.id

    async with session_factory.begin() as session:
        claim = await store.claim_agent_run(session, owner="scheduler", max_running=4)
        assert claim is not None and claim.run_id == run_id
        generation = await store.bind_generation(session, claim=claim)
        await store.acknowledge(session, claim=claim, generation=generation, slot_id="s1")

    async with session_factory.begin() as session:
        row, _ = await store.require_active_execution(
            session, claim, generation=generation, lock=True,
        )
        first = await multi.delegate(
            session,
            run=row,
            args={"title": "first batch", "experts": [{"role": "researcher", "input": "查证据"}]},
            invocation_id="first",
            args_digest="a" * 64,
            continuation={"turn": 0},
        )
        assert first["waiting"] is True
        tasks = await multi.list_team_tasks(
            session, user_id="round-user", team_id=first["team_id"],
        )
        parent_task = next(item for item in tasks if item.parent_id is None)
        child = next(item for item in tasks if item.parent_id is not None)
        child_run = await session.get(AgentRun, child.run_id)
        child_run.status = "succeeded"
        child_run.attempts = 1
        child_run.result = {"message": "第一轮完成", "citations": [], "usage": {}}
        child.status = "succeeded"
        await session.flush()
        await multi.refresh_parent(session, user_id="round-user", parent_id=parent_task.id)
        resumed = await session.get(AgentTask, parent_task.id)
        assert resumed.status == "succeeded"

        parent_run = await session.get(AgentRun, run_id)
        await session.refresh(parent_run, ["status", "payload"])
        parent_run.status = "running"
        parent_run.lease_owner = "scheduler"
        parent_run.lease_until = store.now_seconds() + 60
        second = await multi.delegate(
            session,
            run=parent_run,
            args={
                "title": "second batch",
                "experts": [{"role": "reviewer", "input": "复核第一轮结论"}],
            },
            invocation_id="second",
            args_digest="b" * 64,
            continuation={"turn": 1},
        )
        assert second["waiting"] is True
        assert second["team_id"] != first["team_id"]
        assert len(await multi.linked_teams(session, run_id)) == 2
