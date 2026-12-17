"""W0/A2: one server-side analysis availability projection for all readers."""

BASE = "/api/v1"


async def test_detail_and_list_share_analysis_availability(client):
    user_id = "availability-user"
    jd = "岗位必需条件：能使用 Python 独立完成开发。"

    saved = await client.post(f"{BASE}/saved-jobs", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
    })
    assert saved.is_success, saved.text
    saved_job_id = saved.json()["id"]

    await client.post(f"{BASE}/evidence/text", json={
        "user_id": user_id, "content": "用 Python 开发工具。",
    })
    assert (await client.post(f"{BASE}/profiles/{user_id}/rebuild")).is_success
    analysis = await client.post(f"{BASE}/jobs/analyze", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
        "saved_job_id": saved_job_id,
    })
    assert analysis.is_success, analysis.text
    analysis_id = analysis.json()["id"]

    detail = await client.get(f"{BASE}/jobs/{analysis_id}", params={"user_id": user_id})
    assert detail.status_code == 200, detail.text
    current = detail.json()["availability"]
    assert current["freshness"] == "current"
    assert current["source_status"] == "linked_current"
    assert current["capabilities"] == {
        "view_history": True, "generate_current_report": True, "use_as_current_job": True,
    }

    # New profile input invalidates content freshness; history stays readable.
    await client.post(f"{BASE}/evidence/text", json={
        "user_id": user_id, "content": "后来增加了一段实习经历。",
    })
    assert (await client.post(f"{BASE}/profiles/{user_id}/rebuild")).is_success
    detail = await client.get(f"{BASE}/jobs/{analysis_id}", params={"user_id": user_id})
    stale = detail.json()["availability"]
    assert stale["freshness"] == "historical"
    assert stale["freshness_reasons"]
    assert stale["capabilities"]["view_history"] is True
    assert stale["capabilities"]["generate_current_report"] is False

    listing = await client.get(f"{BASE}/jobs", params={"user_id": user_id})
    listed = next(row for row in listing.json()["items"] if row["id"] == analysis_id)
    assert listed["freshness"] == "historical"
    assert listed["availability"]["freshness_reasons"] == stale["freshness_reasons"]


async def test_saved_job_edit_marks_source_edited_without_deleting_history(client):
    user_id = "source-state-user"
    jd = "岗位必需条件：能使用 Python 独立完成开发。"
    saved = await client.post(f"{BASE}/saved-jobs", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
    })
    saved_job_id = saved.json()["id"]
    await client.post(f"{BASE}/evidence/text", json={
        "user_id": user_id, "content": "用 Python 开发工具。",
    })
    assert (await client.post(f"{BASE}/profiles/{user_id}/rebuild")).is_success
    analysis = await client.post(f"{BASE}/jobs/analyze", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
        "saved_job_id": saved_job_id,
    })
    assert analysis.is_success, analysis.text
    analysis_id = analysis.json()["id"]

    edited = await client.put(f"{BASE}/saved-jobs/{saved_job_id}", json={
        "user_id": user_id, "title": "岗位",
        "jd_text": "岗位必需条件：能使用 Python 与 FastAPI 开发。",
        "revision": saved.json()["revision"], "notes": "更新后的 JD",
    })
    assert edited.is_success, edited.text
    detail = await client.get(f"{BASE}/jobs/{analysis_id}", params={"user_id": user_id})
    availability = detail.json()["availability"]
    assert availability["source_status"] == "linked_edited"
    assert availability["capabilities"]["use_as_current_job"] is False


async def test_analyze_response_and_exact_saved_job_read(client):
    user_id = "post-availability-user"
    jd = "岗位必需条件：能使用 Python 开发。"
    await client.post(f"{BASE}/evidence/text", json={
        "user_id": user_id, "content": "用 Python 开发工具。",
    })
    assert (await client.post(f"{BASE}/profiles/{user_id}/rebuild")).is_success
    analyzed = await client.post(f"{BASE}/jobs/analyze", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
    })
    assert analyzed.is_success, analyzed.text
    availability = analyzed.json()["availability"]
    assert availability["freshness"] == "current"
    assert availability["source_status"] == "unlinked"
    assert availability["capabilities"]["generate_current_report"] is True

    saved = await client.post(f"{BASE}/saved-jobs", json={
        "user_id": user_id, "title": "岗位", "jd_text": jd,
    })
    saved_id = saved.json()["id"]
    exact = await client.get(f"{BASE}/saved-jobs/{saved_id}", params={"user_id": user_id})
    assert exact.status_code == 200 and exact.json()["id"] == saved_id
    wrong = await client.get(f"{BASE}/saved-jobs/{saved_id}", params={"user_id": "other"})
    assert wrong.status_code == 404
    assert (await client.get(f"{BASE}/saved-jobs/compare", params={
        "user_id": user_id, "ids": [saved_id],
    })).status_code == 422
