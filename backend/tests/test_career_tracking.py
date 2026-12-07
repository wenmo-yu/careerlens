"""Long-term goals and application tracking stay user-owned and fact-free."""

from app.models.career_tracking import CareerGoal, JobApplication


async def _goal_payload(user_id: str, title: str = "AI Agent 工程师") -> dict:
    return {
        "user_id": user_id, "title": title, "target_role": "AI Agent 开发工程师",
        "target_date": "2027-06", "weekly_hours": 8, "status": "active",
        "saved_job_ids": [], "note": "目标岗位",
    }


async def test_goal_crud_and_validation(client):
    user_id = "goal-user"
    created = await client.post("/api/v1/career-goals", json=await _goal_payload(user_id))
    assert created.status_code == 200, created.text
    body = created.json()
    goal_id = body["id"]
    assert body["revision"] == 1

    # Duplicate title is rejected for the same user.
    dup = await client.post("/api/v1/career-goals", json=await _goal_payload(user_id))
    assert dup.status_code == 409

    listed = await client.get("/api/v1/career-goals", params={"user_id": user_id})
    assert listed.status_code == 200
    assert [row["id"] for row in listed.json()["items"]] == [goal_id]

    updated = await client.put(f"/api/v1/career-goals/{goal_id}", json={
        "user_id": user_id, "expected_revision": 1,
        "fields": {
            "title": "AI Agent 工程师", "target_role": "高级 Agent 工程师",
            "target_date": "2027-12", "weekly_hours": 10, "status": "active",
            "saved_job_ids": [], "note": "延后半年",
        },
    })
    assert updated.status_code == 200, updated.text
    assert updated.json()["revision"] == 2
    assert updated.json()["target_date"] == "2027-12"

    stale = await client.put(f"/api/v1/career-goals/{goal_id}", json={
        "user_id": user_id, "expected_revision": 1, "fields": {
            "title": "AI Agent 工程师", "target_role": "x", "target_date": "",
            "weekly_hours": 1, "status": "active", "saved_job_ids": [], "note": "",
        },
    })
    assert stale.status_code == 409

    bad_date = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(user_id, "另一个目标"), "target_date": "2027-13",
    })
    assert bad_date.status_code == 422

    # Another user cannot see or edit this goal.
    other = await client.get("/api/v1/career-goals", params={"user_id": "goal-other"})
    assert other.status_code == 200 and other.json()["items"] == []

    deleted = await client.delete(
        f"/api/v1/career-goals/{goal_id}", params={"user_id": user_id},
    )
    assert deleted.status_code == 200
    listed = await client.get("/api/v1/career-goals", params={"user_id": user_id})
    assert listed.json()["items"] == []


async def test_goal_links_only_own_saved_jobs(client):
    user_id = "goal-link-user"
    mine = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "Agent", "jd_text": "要求 Python。",
    })
    assert mine.is_success
    job_id = mine.json()["id"]
    created = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(user_id), "saved_job_ids": [job_id],
    })
    assert created.status_code == 200, created.text
    assert created.json()["saved_job_ids"] == [job_id]

    foreign = await client.post("/api/v1/saved-jobs", json={
        "user_id": "someone-else", "title": "Other", "jd_text": "要求 RAG。",
    })
    assert foreign.is_success
    bad = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(user_id, "第二目标"),
        "saved_job_ids": [foreign.json()["id"]],
    })
    assert bad.status_code == 422


async def test_application_stage_flow_and_refs(client):
    user_id = "apply-user"
    saved = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "Agent 岗", "jd_text": "要求 MCP。",
    })
    assert saved.is_success
    job_id = saved.json()["id"]
    created = await client.post("/api/v1/job-applications", json={
        "user_id": user_id, "company": "示例科技", "role_title": "Agent 工程师",
        "stage": "待评估", "saved_job_id": job_id,
        "applied_at": "2026-12-07", "next_follow_up_at": "",
        "note": "手工维护",
    })
    assert created.status_code == 200, created.text
    app_id = created.json()["id"]
    assert created.json()["history"][0]["stage"] == "待评估"
    assert created.json()["revision"] == 1

    # Stage transition is explicit and append-only.
    advanced = await client.post(f"/api/v1/job-applications/{app_id}/stage", json={
        "user_id": user_id, "stage": "已投递", "note": "官网投递", "expected_revision": 1,
    })
    assert advanced.status_code == 200, advanced.text
    assert advanced.json()["stage"] == "已投递"
    assert [item["stage"] for item in advanced.json()["history"]] == ["待评估", "已投递"]
    assert advanced.json()["revision"] == 2

    stale = await client.post(f"/api/v1/job-applications/{app_id}/stage", json={
        "user_id": user_id, "stage": "Offer", "note": "", "expected_revision": 1,
    })
    assert stale.status_code == 409

    # Invalid stage and invalid date are rejected.
    bad_stage = await client.post(f"/api/v1/job-applications/{app_id}/stage", json={
        "user_id": user_id, "stage": "待跟进", "note": "", "expected_revision": 2,
    })
    assert bad_stage.status_code == 422  # "待跟进" is a tag, not a stage
    bad_date = await client.post("/api/v1/job-applications", json={
        "user_id": user_id, "company": "X", "role_title": "Y",
        "applied_at": "2026-02-30",
    })
    assert bad_date.status_code == 422

    listed = await client.get("/api/v1/job-applications", params={"user_id": user_id})
    assert listed.status_code == 200
    assert listed.json()["items"][0]["stage"] == "已投递"
    assert "待评估" in listed.json()["stages"]

    # Deleting the saved job keeps the application and marks the link deleted.
    await client.delete(
        f"/api/v1/saved-jobs/{job_id}", params={"user_id": user_id},
    )
    after = await client.get("/api/v1/job-applications", params={"user_id": user_id})
    assert after.status_code == 200
    assert after.json()["items"][0]["links"]["saved_job"] == "来源已删除"


async def test_tracking_records_exported_and_deleted(session_factory):
    from app.security import Principal
    from app.services.privacy import delete_user_account, export_user_data

    user_id = "tracking-cleanup"
    async with session_factory() as session:
        session.add_all([
            CareerGoal(id="cg1", user_id=user_id, title="目标", status="active"),
            JobApplication(
                id="ja1", user_id=user_id, company="清理测试", role_title="Agent",
                stage="待评估",
                history=[{"stage": "待评估", "at": "2026-12-07", "note": ""}],
            ),
        ])
        await session.commit()
        principal = Principal(
            user_id=user_id, token_id=None,
            scopes=("read", "write", "export", "delete", "manage"),
        )
        exported = await export_user_data(session, principal=principal)
        assert exported["career_goals"][0]["title"] == "目标"
        assert exported["job_applications"][0]["company"] == "清理测试"

        deleted = await delete_user_account(session, principal=principal)
        assert deleted["deleted_counts"]["career_goals"] == 1
        assert deleted["deleted_counts"]["job_applications"] == 1
        assert await session.get(CareerGoal, "cg1") is None
        assert await session.get(JobApplication, "ja1") is None


async def test_atomic_update_rejects_stale_revision_across_sessions():
    """Two independent sessions cannot both win the same revision (CAS)."""
    import asyncio

    from fastapi import HTTPException
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
    from sqlalchemy.pool import StaticPool

    from app.api.routes.career_tracking import atomic_update

    # One shared in-memory DB; two distinct sessions/transactions.
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False}, poolclass=StaticPool,
    )
    factory = async_sessionmaker(engine, expire_on_commit=False)
    from app.core.database import Base
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    uid = "cas-user"
    async with factory() as s:
        s.add(JobApplication(
            id="cas-app", user_id=uid, company="X", role_title="Y",
            stage="待评估", history=[], revision=3,
        ))
        await s.commit()

    async def attempt(stage: str):
        async with factory() as s:
            try:
                row = await atomic_update(
                    s, JobApplication, row_id="cas-app", user_id=uid,
                    expected_revision=3, values={"stage": stage, "history": []},
                    not_found="not found", conflict="changed",
                )
                await s.commit()
                return row.revision
            except HTTPException as exc:
                return exc.status_code

    # Both read revision 3; only one conditional UPDATE can match.
    results = await asyncio.gather(attempt("已投递"), attempt("Offer"))
    assert sorted(results) == [4, 409], results  # one success -> revision 4, one 409

    async with factory() as s:
        final = await s.get(JobApplication, "cas-app")
        assert final.revision == 4
        assert final.stage in {"已投递", "Offer"}
    await engine.dispose()
