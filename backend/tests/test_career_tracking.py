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


async def test_goal_weekly_hours_must_be_positive(client):
    """weekly_hours=0 会在排期计算里除零；创建与更新目标时即拒绝（P0-1）。"""
    uid = "goal-zero-hours"
    created = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(uid), "weekly_hours": 0,
    })
    assert created.status_code == 422
    updated = await client.post("/api/v1/career-goals", json=await _goal_payload(uid))
    assert updated.status_code == 200
    goal_id = updated.json()["id"]
    bad = await client.put(f"/api/v1/career-goals/{goal_id}", json={
        "user_id": uid, "expected_revision": 1,
        "fields": {**await _goal_payload(uid), "weekly_hours": 0},
    })
    assert bad.status_code == 422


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
    from app.models.conversation import ConversationMessage, ConversationThread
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
            # 对话记录也属于用户数据，导出必须包含（P2 回归）。
            ConversationThread(id="ct1", user_id=user_id, thread_id="thread-1"),
            ConversationMessage(
                id="cm1", user_id=user_id, thread_id="thread-1",
                role="user", content="这段经历能证明什么？", evidence_ids=[],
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
        assert exported["conversation_threads"][0]["thread_id"] == "thread-1"
        assert exported["conversation_messages"][0]["content"] == "这段经历能证明什么？"

        deleted = await delete_user_account(session, principal=principal)
        assert deleted["deleted_counts"]["career_goals"] == 1
        assert deleted["deleted_counts"]["job_applications"] == 1
        assert deleted["deleted_counts"]["conversation_messages"] == 1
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


async def test_goal_error_branches(client):
    """Exercise validation, conflict, and not-found paths of goal routes."""
    uid = "goal-edges"

    # Invalid status.
    bad = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(uid, "坏状态"), "status": "paused",
    })
    assert bad.status_code == 422

    # Invalid month range and out-of-range year.
    for month in ("2027-00", "2027-13", "1999-01", "2200-01", "2027/06"):
        bad = await client.post("/api/v1/career-goals", json={
            **await _goal_payload(uid, f"坏日期-{month}"), "target_date": month,
        })
        assert bad.status_code == 422, month

    # Too many saved-job links (no need for real records; rejected before lookup).
    bad = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(uid, "太多关联"),
        "saved_job_ids": [f"j{i}" for i in range(21)],
    })
    assert bad.status_code == 422

    # Duplicate references and foreign/missing references.
    bad = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(uid, "重复关联"), "saved_job_ids": ["same", "same"],
    })
    assert bad.status_code == 422
    bad = await client.post("/api/v1/career-goals", json={
        **await _goal_payload(uid, "缺失关联"), "saved_job_ids": ["no-such-job"],
    })
    assert bad.status_code == 422

    created = await client.post("/api/v1/career-goals", json=await _goal_payload(uid))
    assert created.status_code == 200
    goal_id = created.json()["id"]
    await client.post("/api/v1/career-goals", json=await _goal_payload(uid, "另一目标"))

    # Update: not found, invalid fields, and duplicate title.
    missing = await client.put("/api/v1/career-goals/no-such", json={
        "user_id": uid, "expected_revision": 0, "fields": {
            "title": "x", "status": "active", "saved_job_ids": [],
        },
    })
    assert missing.status_code == 404
    bad = await client.put(f"/api/v1/career-goals/{goal_id}", json={
        "user_id": uid, "expected_revision": 1, "fields": {
            "title": "x", "status": "bad", "saved_job_ids": [],
        },
    })
    assert bad.status_code == 422
    conflict = await client.put(f"/api/v1/career-goals/{goal_id}", json={
        "user_id": uid, "expected_revision": 1, "fields": {
            "title": "另一目标", "status": "active", "saved_job_ids": [],
        },
    })
    assert conflict.status_code == 409

    # Archive then delete; second delete is 404.
    archived = await client.put(f"/api/v1/career-goals/{goal_id}", json={
        "user_id": uid, "expected_revision": 1, "fields": {
            "title": "AI Agent 工程师", "status": "archived", "saved_job_ids": [],
        },
    })
    assert archived.status_code == 200 and archived.json()["status"] == "archived"
    assert (await client.delete(
        f"/api/v1/career-goals/{goal_id}", params={"user_id": uid},
    )).status_code == 200
    assert (await client.delete(
        f"/api/v1/career-goals/{goal_id}", params={"user_id": uid},
    )).status_code == 404


async def test_application_error_branches(client):
    """Exercise validation, conflict, filtering, and not-found paths."""
    uid = "apply-edges"

    # Invalid stage and malformed dates on create.
    for payload in (
        {"company": "A", "role_title": "B", "stage": "待跟进"},
        {"company": "A", "role_title": "B", "applied_at": "2026/12/07"},
        {"company": "A", "role_title": "B", "next_follow_up_at": "2026-13-01"},
    ):
        bad = await client.post("/api/v1/job-applications", json={"user_id": uid, **payload})
        assert bad.status_code == 422, payload

    # Owned references only.
    for key in ("saved_job_id", "analysis_id", "resume_document_id"):
        bad = await client.post("/api/v1/job-applications", json={
            "user_id": uid, "company": "A", "role_title": "B", key: "ghost",
        })
        assert bad.status_code == 422, key

    created = await client.post("/api/v1/job-applications", json={
        "user_id": uid, "company": "星海科技", "role_title": "Agent 工程师",
        "applied_at": "2026-12-01", "next_follow_up_at": "2026-12-20", "note": "n",
    })
    assert created.status_code == 200
    app_id = created.json()["id"]
    assert created.json()["next_follow_up_at"] == "2026-12-20"

    # Duplicate create.
    dup = await client.post("/api/v1/job-applications", json={
        "user_id": uid, "company": "星海科技", "role_title": "Agent 工程师",
    })
    assert dup.status_code == 409

    # Search by company / role, including a no-match query.
    for term, expected in (("星海", 1), ("AGENT", 1), ("不存在", 0)):
        found = await client.get("/api/v1/job-applications",
                                 params={"user_id": uid, "q": term})
        assert found.status_code == 200
        assert len(found.json()["items"]) == expected, term

    await client.post("/api/v1/job-applications", json={
        "user_id": uid, "company": "另一公司", "role_title": "另一个岗位",
    })

    # Update: not found, duplicate target, invalid fields, then a real edit
    # that changes stage and appends history.
    missing = await client.put("/api/v1/job-applications/no-such", json={
        "user_id": uid, "expected_revision": 0,
        "fields": {"company": "x", "role_title": "y", "stage": "待评估"},
    })
    assert missing.status_code == 404
    bad = await client.put(f"/api/v1/job-applications/{app_id}", json={
        "user_id": uid, "expected_revision": 1,
        "fields": {"company": "x", "role_title": "y", "stage": "待跟进"},
    })
    assert bad.status_code == 422
    conflict = await client.put(f"/api/v1/job-applications/{app_id}", json={
        "user_id": uid, "expected_revision": 1,
        "fields": {"company": "另一公司", "role_title": "另一个岗位", "stage": "待评估"},
    })
    assert conflict.status_code == 409
    edited = await client.put(f"/api/v1/job-applications/{app_id}", json={
        "user_id": uid, "expected_revision": 1, "fields": {
            "company": "星海科技", "role_title": "资深 Agent 工程师",
            "stage": "笔试/面试", "note": "更新",
        },
    })
    assert edited.status_code == 200, edited.text
    assert [h["stage"] for h in edited.json()["history"]] == ["待评估", "笔试/面试"]

    # Stage change: not found and invalid stage.
    assert (await client.post("/api/v1/job-applications/no-such/stage", json={
        "user_id": uid, "stage": "Offer", "expected_revision": 0,
    })).status_code == 404
    assert (await client.post(f"/api/v1/job-applications/{app_id}/stage", json={
        "user_id": uid, "stage": "待跟进", "expected_revision": 2,
    })).status_code == 422

    # Delete then second delete is 404.
    assert (await client.delete(
        f"/api/v1/job-applications/{app_id}", params={"user_id": uid},
    )).status_code == 200
    assert (await client.delete(
        f"/api/v1/job-applications/{app_id}", params={"user_id": uid},
    )).status_code == 404
