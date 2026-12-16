"""HY4-C: saved JDs and learning progress cannot manufacture capability facts."""

import asyncio
from uuid import uuid4

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.database import Base, build_engine
from app.models.job_analysis import JobAnalysis
from app.models.learning import LearningProgress, SavedJob
from app.security import Principal
from app.services.learning_progress import ProgressConflict
from app.services.learning_schedule import commit_schedule, preview_schedule, schedule_stages
from app.services.privacy import delete_user_account, export_user_data


async def test_saved_jobs_dedupe_and_compare(client):
    user_id = "saved-jobs"
    payload = {"user_id": user_id, "title": "Agent 开发", "jd_text": "要求 Python、FastAPI。"}
    for _ in range(2):
        response = await client.post("/api/v1/saved-jobs", json=payload)
        assert response.status_code == 200, response.text
    listed = await client.get("/api/v1/saved-jobs", params={"user_id": user_id})
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    second = await client.post("/api/v1/saved-jobs", json={
        **payload, "title": "LLM 应用", "jd_text": "要求 RAG、Qdrant。",
    })
    assert second.status_code == 200
    compare = await client.get("/api/v1/saved-jobs/compare", params={"user_id": user_id})
    assert compare.status_code == 200
    assert compare.json()["count"] == 2
    assert "重复要求" in compare.json()["note"]


async def test_saved_job_comparison_uses_owned_current_analysis(client):
    user_id = "compare-analysis"
    qualification_jd = "招聘资格：已取得本科及以上学历。"
    skill_jd = "岗位必需条件：能使用 Python 独立完成开发。"
    ids = []
    for text in (qualification_jd, skill_jd):
        response = await client.post("/api/v1/saved-jobs", json={
            "user_id": user_id, "title": text, "jd_text": text,
        })
        assert response.is_success, response.text
        ids.append(response.json()["id"])
    response = await client.post("/api/v1/jobs/analyze", json={
        "user_id": "another-user", "title": "相同描述", "jd_text": qualification_jd,
    })
    assert response.is_success, response.text
    params = {"user_id": user_id, "ids": ids[::-1]}
    compare = await client.get("/api/v1/saved-jobs/compare", params=params)
    assert [row["id"] for row in compare.json()["jobs"]] == ids[::-1]
    assert all(row["analysis"] == {"freshness": "missing"} for row in compare.json()["jobs"])
    response = await client.post("/api/v1/evidence/text", json={
        "user_id": user_id, "content": "用 Python 开发工具。",
    })
    assert response.is_success, response.text
    response = await client.post(f"/api/v1/profiles/{user_id}/rebuild")
    assert response.is_success, response.text
    # A1: a current comparison requires the analysis to be linked to its
    # saved job; an unlinked analysis with the same JD is only a candidate.
    for text, saved_job_id in zip((qualification_jd, skill_jd), ids, strict=True):
        response = await client.post("/api/v1/jobs/analyze", json={
            "user_id": user_id, "title": text, "jd_text": text,
            "saved_job_id": saved_job_id,
        })
        assert response.is_success, response.text
    compare = await client.get("/api/v1/saved-jobs/compare", params=params)
    skill, qualification = [row["analysis"] for row in compare.json()["jobs"]]
    assert skill["freshness"] == qualification["freshness"] == "current"
    assert skill["skill_match_score"] is not None
    assert qualification["skill_match_score"] is None
    assert qualification["qualification_summary"]["required_unknown"] == 1
    response = await client.post("/api/v1/evidence/text", json={
        "user_id": user_id, "content": "后来增加了一段实习经历。",
    })
    assert response.is_success, response.text
    compare = await client.get("/api/v1/saved-jobs/compare", params=params)
    stale = compare.json()["jobs"][0]["analysis"]
    assert stale["freshness"] == "stale"
    assert stale["availability"]["freshness"] == "historical"
    assert stale["availability"]["capabilities"]["generate_current_report"] is False
    assert compare.json()["jobs"][1]["analysis"]["freshness"] == "current"
    wrong_owner = await client.get("/api/v1/saved-jobs/compare", params={
        "ids": ids, "user_id": "another-user",
    })
    assert wrong_owner.status_code == 404
    duplicate_ids = await client.get("/api/v1/saved-jobs/compare", params={
        "ids": [ids[0], ids[0]], "user_id": user_id,
    })
    assert duplicate_ids.status_code == 422


async def test_saved_job_edit_keeps_the_original_analysis_and_rejects_old_revision(client):
    user_id = "saved-edit"
    old_text = "本科及以上学历，需提供毕业证明。"
    new_text = "硕士及以上学历，需提供毕业证明。"
    saved = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "数据研究", "jd_text": old_text,
    })
    assert saved.is_success, saved.text
    row = saved.json()
    analysis = await client.post("/api/v1/jobs/analyze", json={
        "user_id": user_id, "title": row["title"], "jd_text": old_text,
    })
    assert analysis.is_success, analysis.text
    path = f"/api/v1/saved-jobs/{row['id']}"
    patch = {
        "user_id": user_id, "title": "研究主管", "jd_text": new_text,
        "revision": row["revision"], "notes": "已更新招聘资格",
    }
    assert (await client.put(path, json={**patch, "user_id": "other-user"})).status_code == 404
    edited = await client.put(path, json=patch)
    assert edited.is_success, edited.text
    assert edited.json()["revision"] != row["revision"]
    assert (await client.put(path, json=patch)).status_code == 409
    assert (await client.delete(path, params={"user_id": "other-user"})).status_code == 404
    page = await client.get("/api/v1/saved-jobs", params={"user_id": user_id, "q": "硕士"})
    assert [item["title"] for item in page.json()] == ["研究主管"]
    assert (await client.delete(path, params={"user_id": user_id})).is_success
    history = await client.get("/api/v1/jobs", params={"user_id": user_id, "q": "数据"})
    assert [item["id"] for item in history.json()["items"]] == [analysis.json()["id"]]
    detail = await client.get(f"/api/v1/jobs/{analysis.json()['id']}")
    assert detail.json()["jd_text"] == old_text


async def test_progress_only_links_existing_evidence(client):
    user_id = "progress-user"
    created = await client.post(
        "/api/v1/evidence/text",
        json={"user_id": user_id, "content": "我用 RAG 做过检索。"},
    )
    assert created.status_code == 201
    e_real = created.json()["items"][0]["id"]
    rebuilt = await client.post(f"/api/v1/profiles/{user_id}/rebuild")
    assert rebuilt.is_success
    analyzed = await client.post("/api/v1/jobs/analyze", json={
        "user_id": user_id, "title": "搜索开发", "jd_text": "岗位需要熟悉 RAG 检索应用方法。",
        "self_assessment": {"confirmed_gaps": ["RAG"]},
    })
    assert analyzed.is_success, analyzed.text
    plan_id = analyzed.json()["id"]
    plan_url = f"/api/v1/learning/plans/{plan_id}"

    response = await client.post(
        f"{plan_url}/progress",
        params={"user_id": user_id},
        json={"skill": "RAG", "stage": 1, "status": "待提交作品",
              "evidence_ids": [e_real], "actual_hours": 3, "expected_revision": 0},
    )
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "待提交作品"

    bad = await client.post(
        f"{plan_url}/progress",
        params={"user_id": user_id},
        json={"skill": "RAG", "stage": 1, "status": "已核对", "evidence_ids": ["not-mine"]},
    )
    assert bad.status_code == 422

    bad_status = await client.post(
        f"{plan_url}/progress",
        params={"user_id": user_id},
        json={"skill": "RAG", "stage": 2, "status": "已完成"},
    )
    assert bad_status.status_code == 422

    updated = await client.post(f"{plan_url}/progress", params={"user_id": user_id}, json={
        "skill": "RAG", "stage": 1, "status": "已核对", "expected_revision": 1,
    })
    assert updated.is_success and updated.json()["revision"] == 2
    stale = await client.post(f"{plan_url}/progress", params={"user_id": user_id}, json={
        "skill": "RAG", "stage": 1, "actual_hours": 0, "expected_revision": 1,
    })
    assert stale.status_code == 409
    assert (await client.get("/api/v1/learning/plans/manual-plan",
                             params={"user_id": user_id})).status_code == 404
    plan = await client.get(plan_url, params={"user_id": user_id})
    assert plan.status_code == 200
    assert plan.json()["items"][0]["evidence_ids"] == [e_real]
    assert plan.json()["items"][0]["actual_hours"] == 3


async def test_new_tables_are_exported_and_deleted(session_factory):
    user_id = "hy4-privacy"
    async with session_factory() as session:
        session.add_all([
            SavedJob(
                id="sj1", user_id=user_id, title="JD",
                jd_text="要求 Python", source_hash="h1",
            ),
            LearningProgress(id="lp1", user_id=user_id, plan_id="p1", skill="Python", stage=1),
        ])
        await session.commit()
        principal = Principal(
            user_id=user_id, token_id=None,
            scopes=("read", "write", "export", "delete", "manage"),
        )
        exported = await export_user_data(session, principal=principal)
        assert exported["schema_version"] == "1.0"
        assert exported["saved_jobs"][0]["title"] == "JD"
        assert exported["learning_progress"][0]["skill"] == "Python"

        deleted = await delete_user_account(session, principal=principal)
        assert deleted["deleted_counts"]["saved_jobs"] == 1
        assert deleted["deleted_counts"]["learning_progress"] == 1
        assert await session.get(SavedJob, "sj1") is None
        assert await session.get(LearningProgress, "lp1") is None


async def test_progress_estimated_hours_override(client):
    """A user may adjust a stage's estimate; it never becomes a capability fact."""
    user_id = "hours-override-user"
    created = await client.post(
        "/api/v1/evidence/text",
        json={"user_id": user_id, "content": "我用 RAG 做过检索系统。"},
    )
    assert created.status_code == 201
    await client.post(f"/api/v1/profiles/{user_id}/rebuild")
    analyzed = await client.post("/api/v1/jobs/analyze", json={
        "user_id": user_id, "title": "搜索开发",
        "jd_text": "岗位需要熟悉 RAG 检索应用方法。",
        "self_assessment": {"confirmed_gaps": ["RAG"]},
    })
    assert analyzed.is_success, analyzed.text
    plan_id = analyzed.json()["id"]
    plan_url = f"/api/v1/learning/plans/{plan_id}"
    plan = await client.get(plan_url, params={"user_id": user_id})
    assert plan.status_code == 200
    stage = plan.json()["stages"][0]
    skill, stage_no, base_estimate = stage["skill"], stage["stage"], stage["estimated_hours"]

    response = await client.post(f"{plan_url}/progress", params={"user_id": user_id}, json={
        "skill": skill, "stage": stage_no, "estimated_hours_override": 5,
        "expected_revision": 0,
    })
    assert response.status_code == 200, response.text
    assert response.json()["estimated_hours_override"] == 5
    assert response.json()["effective_hours"] == 5
    assert response.json()["revision"] == 1

    stored = await client.get(plan_url, params={"user_id": user_id})
    item = stored.json()["items"][0]
    assert item["estimated_hours_override"] == 5
    assert item["effective_hours"] == 5
    assert item["status"] == "待开始"  # planning input does not change the status

    # Clearing the override falls back to the generated plan estimate.
    cleared = await client.post(f"{plan_url}/progress", params={"user_id": user_id}, json={
        "skill": skill, "stage": stage_no, "estimated_hours_override": None,
        "expected_revision": 1,
    })
    assert cleared.is_success and cleared.json()["effective_hours"] == base_estimate

    # Out-of-range planning input is rejected; no capability fact is created.
    invalid = await client.post(f"{plan_url}/progress", params={"user_id": user_id}, json={
        "skill": skill, "stage": stage_no, "estimated_hours_override": 0,
        "expected_revision": 2,
    })
    assert invalid.status_code == 422

def test_schedule_golden_weeks_use_order_and_saved_estimates():
    steps = [
        {"stage": index, "skill": label, "estimated_hours": hours}
        for index, (label, hours) in enumerate([("A", 8), ("B", 12), ("C", 8)], 1)
    ]
    for hours, overrides, expected in [
        (4, {}, [2, 3, 2]), (4, {(1, "A"): 24}, [6, 3, 2]), (12, {(1, "A"): 24}, [2, 1, 1]),
    ]:
        result = schedule_stages(steps, hours, overrides)
        assert [row["weeks"] for row in result] == expected
        assert [row["start_week"] for row in result] == [1, 1 + expected[0], 1 + sum(expected[:2])]
    assert [row["estimated_hours"] for row in steps] == [8, 12, 8]


async def test_schedule_versions_keep_analysis_reports_and_progress_separate(client):
    user_id = "schedule-owner"
    query = {"user_id": user_id}
    evidence = await client.post("/api/v1/evidence/text", json={
        **query, "content": "我为课程项目写过 Python 检索服务。",
    })
    assert evidence.is_success
    evidence_id = evidence.json()["items"][0]["id"]
    assert (await client.post(f"/api/v1/profiles/{user_id}/rebuild")).is_success
    analyzed = await client.post("/api/v1/jobs/analyze", json={
        **query, "title": "搜索开发", "jd_text": "必需掌握 Python 和 Docker。",
        "weekly_hours": 4, "self_assessment": {"confirmed_gaps": ["Docker"]},
    })
    assert analyzed.is_success, analyzed.text
    analysis = analyzed.json()
    plan_id = analysis["id"]
    plan_path = f"/api/v1/learning/plans/{plan_id}"
    schedule = plan_path + "/schedule"
    report_input = {**query, "job_analysis_id": plan_id}
    old_report = await client.post("/api/v1/reports", json=report_input)
    assert old_report.is_success, old_report.text
    first = old_report.json()

    async def preview():
        response = await client.post(schedule + "/preview", params=query, json={"weekly_hours": 12})
        assert response.is_success, response.text
        return response.json()

    initial = await preview()
    step = initial["stages"][0]
    progress = await client.post(plan_path + "/progress", params=query, json={
        "skill": step["skill"], "stage": step["stage"], "status": "已核对",
        "estimated_hours_override": 24, "actual_hours": 7, "evidence_ids": [evidence_id],
        "expected_revision": 0,
    })
    assert progress.is_success, progress.text
    unchanged = (await client.get(plan_path, params=query)).json()
    assert unchanged["original_schedule"] == unchanged["effective_schedule"]
    assert unchanged["effective_schedule"]["version"] == 0

    async def commit(draft, key):
        return await client.post(schedule + "/commit", params=query, json={
            "weekly_hours": draft["weekly_hours"], "fingerprint": draft["fingerprint"],
            "expected_revision": draft["base_revision"], "request_key": key,
        })

    assert (await commit(initial, str(uuid4()))).status_code == 409
    updated = await preview()
    assert updated["stages"][0]["estimated_hours"] == 24
    assert updated["stages"][0]["weeks"] == 2
    key = str(uuid4())
    saved = await commit(updated, key)
    assert saved.is_success, saved.text
    version = saved.json()
    assert version["version"] == 1
    assert (await commit(updated, key)).json() == version
    assert (await commit(updated, str(uuid4()))).status_code == 409
    reopened = (await client.get(plan_path, params=query)).json()
    assert reopened["effective_schedule"] == version
    assert reopened["items"] == [progress.json()]
    assert reopened["stages"] == analysis["learning_path"]
    detail = (await client.get(f"/api/v1/jobs/{plan_id}")).json()
    def strip(value):
        return {key: item for key, item in value.items() if key != "availability"}
    assert strip(detail) == strip(analysis)
    assert detail["availability"]["freshness"] in {"current", "historical"}

    stored = (await client.get(f"/api/v1/reports/{first['id']}")).json()
    assert stored["content"] == first["content"]
    legacy_report = await client.post("/api/v1/reports", json=report_input)
    assert legacy_report.is_success
    assert legacy_report.json()["content"]["learning_path"] == analysis["learning_path"]
    new_report = await client.post("/api/v1/reports", json={
        **report_input, "schedule_version_id": version["id"],
    })
    assert new_report.is_success, new_report.text
    assert new_report.json()["content"]["learning_schedule_version_id"] == version["id"]
    assert new_report.json()["content"]["learning_path"] == version["stages"]
    assert (await client.get(schedule + "/versions", params=query)).json()["items"] == [version]
    unauthorized = await client.get(schedule + "/versions", params={"user_id": "other"})
    assert unauthorized.status_code == 404

    deleted = await client.delete(f"/api/v1/evidence/{evidence_id}", params=query)
    assert deleted.is_success, deleted.text
    assert (await client.get(schedule + "/versions", params=query)).status_code == 404

async def test_concurrent_schedule_commits_on_independent_sqlite_connections(tmp_path):
    database = tmp_path / "schedules.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{database.as_posix()}")
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
        async with factory() as session:
            plan = JobAnalysis(
                id=str(uuid4()), user_id="schedule-race", title="Test", jd_text="Test",
                score=0, report={"weekly_hours": 4}, learning_path=[
                    {"stage": 1, "skill": "A", "estimated_hours": 8, "start_week": 1, "weeks": 2},
                ],
            )
            session.add(plan)
            await session.commit()
            draft = await preview_schedule(session, plan, 8)

        async def write(key):
            async with factory() as session:
                try:
                    result = await commit_schedule(
                        session, plan.user_id, plan.id, weekly_hours=8, expected_revision=0,
                        fingerprint=draft["fingerprint"], request_key=key,
                    )
                    await session.commit()
                    return result
                except ProgressConflict:
                    return None

        keys = [str(uuid4()), str(uuid4())]
        results = await asyncio.gather(*(write(key) for key in keys))
        assert sum(row is not None for row in results) == 1
        winner = next(index for index, row in enumerate(results) if row is not None)
        assert results[winner]["version"] == 1
        assert await write(keys[winner]) == results[winner]
    finally:
        await engine.dispose()

async def test_file_sqlite_keeps_committed_read_snapshot_during_worker_write(tmp_path):
    url = f"sqlite+aiosqlite:///{(tmp_path / 'shared.db').as_posix()}"
    writer = build_engine(url)
    reader = build_engine(url)
    try:
        async with writer.begin() as conn:
            assert (await conn.exec_driver_sql("PRAGMA journal_mode")).scalar_one() == "wal"
            await conn.exec_driver_sql("CREATE TABLE results (version INTEGER)")
            await conn.exec_driver_sql("INSERT INTO results VALUES (1)")
        async with writer.begin() as conn:
            await conn.exec_driver_sql("UPDATE results SET version = 2")
            async with reader.connect() as read:
                assert (await read.exec_driver_sql("SELECT version FROM results")).scalar_one() == 1
        async with reader.connect() as read:
            assert (await read.exec_driver_sql("SELECT version FROM results")).scalar_one() == 2
    finally:
        await reader.dispose()
        await writer.dispose()
