"""W0/A1 counterexamples: saved-job identity must not come from JD text."""

from test_goal_overview import USER, _analyze, _job, _req, _seed

from app.api.routes.learning import compare_saved_jobs


async def test_identical_jd_only_linked_job_is_current(session_factory):
    """A and B share JD text; only A has an analysis linked by saved_job_id."""
    await _seed(session_factory)
    jd = "岗位必需条件：能使用 Python 独立完成开发。"
    async with session_factory() as session:
        _job(session, "link-a", "岗位 A", jd)
        _job(session, "link-b", "岗位 B", jd)
        await _analyze(
            session, "岗位 A", jd,
            requirements=[_req("r-python", "Python")], saved_job_id="link-a",
        )
        await session.commit()
        result = await compare_saved_jobs(
            user_id=USER, session=session, authorization=None, ids=["link-a", "link-b"],
        )

    by_id = {row["id"]: row["analysis"] for row in result["jobs"]}
    assert by_id["link-a"] != {"freshness": "missing"}
    # Current code partitions by jd_text, so B is incorrectly treated as analyzed.
    assert by_id["link-b"] == {"freshness": "missing"}


async def test_saving_after_analysis_establishes_exact_link(client):
    user_id = "save-after-analysis"
    jd = "岗位必需条件：能使用 Python 独立完成开发。"
    await client.post("/api/v1/evidence/text", json={
        "user_id": user_id, "content": "用 Python 开发工具。",
    })
    assert (await client.post(f"/api/v1/profiles/{user_id}/rebuild")).is_success
    analyzed = await client.post("/api/v1/jobs/analyze", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
    })
    assert analyzed.is_success, analyzed.text
    analysis_id = analyzed.json()["id"]
    assert analyzed.json()["saved_job_id"] is None

    saved = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
        "analysis_id": analysis_id,
    })
    assert saved.is_success, saved.text
    detail = await client.get(f"/api/v1/jobs/{analysis_id}", params={"user_id": user_id})
    assert detail.json()["saved_job_id"] == saved.json()["id"]
    compare = await client.get("/api/v1/saved-jobs/compare", params={
        "user_id": user_id, "ids": [saved.json()["id"]],
    })
    assert compare.status_code == 422  # compare needs 2–3 jobs

    second = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "另一个岗位", "jd_text": "岗位必需条件：能使用 RAG。",
    })
    compare = await client.get("/api/v1/saved-jobs/compare", params={
        "user_id": user_id, "ids": [saved.json()["id"], second.json()["id"]],
    })
    rows = {row["id"]: row["analysis"] for row in compare.json()["jobs"]}
    assert rows[saved.json()["id"]]["freshness"] == "current"
    assert rows[saved.json()["id"]]["saved_job_id"] == saved.json()["id"]
    assert rows[second.json()["id"]] == {"freshness": "missing"}


async def test_saving_second_job_does_not_steal_existing_analysis_link(client):
    user_id = "link-not-stolen"
    jd = "岗位必需条件：能使用 Python 开发。"
    await client.post("/api/v1/evidence/text", json={
        "user_id": user_id, "content": "用 Python 开发工具。",
    })
    assert (await client.post(f"/api/v1/profiles/{user_id}/rebuild")).is_success
    analysis = await client.post("/api/v1/jobs/analyze", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
    })
    analysis_id = analysis.json()["id"]
    first = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "原岗位", "jd_text": jd, "analysis_id": analysis_id,
    })
    second = await client.post("/api/v1/saved-jobs", json={
        "user_id": user_id, "title": "同文新岗位", "jd_text": jd + " ",
        "analysis_id": analysis_id,
    })
    assert second.is_success, second.text
    detail = await client.get(f"/api/v1/jobs/{analysis_id}", params={"user_id": user_id})
    assert detail.json()["saved_job_id"] == first.json()["id"]
    assert detail.json()["availability"]["source_status"] == "linked_current"
