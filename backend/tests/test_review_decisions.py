"""W0/C2.2: candidate decisions are user-owned drafts, never profile facts."""

BASE = "/api/v1"


async def _seed_analysis(client, user_id):
    await client.post(f"{BASE}/evidence/text", json={
        "user_id": user_id, "content": "负责 Kubernetes 集群升级。",
    })
    assert (await client.post(f"{BASE}/profiles/{user_id}/rebuild")).is_success
    analysis = await client.post(f"{BASE}/jobs/analyze", json={
        "user_id": user_id, "title": "岗位", "jd_text": "必须精通 Kubernetes。",
    })
    assert analysis.is_success, analysis.text
    evidence = await client.get(f"{BASE}/evidence", params={"user_id": user_id})
    return analysis.json()["id"], evidence.json()["items"][0]["id"]


async def test_decision_create_update_and_withdraw(client):
    user_id = "review-decision-user"
    analysis_id, evidence_id = await _seed_analysis(client, user_id)
    path = f"{BASE}/reviews/analyses/{analysis_id}/decisions"
    body = {
        "user_id": user_id, "requirement_id": "r-k8s", "evidence_id": evidence_id,
        "decision": "maybe_support", "note": "待本人核对",
    }
    created = await client.post(path, json=body)
    assert created.status_code == 201, created.text
    row = created.json()
    assert row["status"] == "draft" and row["profile_effect"] == "draft_only"
    assert row["revision"] == 1

    updated = await client.post(path, json={
        **body, "decision": "uncertain", "expected_revision": 1,
    })
    assert updated.status_code == 201 and updated.json()["revision"] == 2
    stale = await client.post(path, json={**body, "expected_revision": 1})
    assert stale.status_code == 409

    listed = await client.get(path, params={"user_id": user_id})
    assert len(listed.json()["items"]) == 1
    withdrawn = await client.post(f"{BASE}/reviews/decisions/{row['id']}/withdraw", json={
        "user_id": user_id, "expected_revision": 2,
    })
    assert withdrawn.json()["status"] == "withdrawn"
    exported = await client.get(f"{BASE}/privacy/{user_id}/export")
    assert exported.status_code == 200, exported.text
    rows = exported.json()["requirement_review_decisions"]
    assert rows[0]["status"] == "withdrawn"


async def test_decision_requires_owned_live_evidence(client):
    user_id = "review-decision-owner"
    analysis_id, evidence_id = await _seed_analysis(client, user_id)
    path = f"{BASE}/reviews/analyses/{analysis_id}/decisions"
    body = {
        "user_id": user_id, "requirement_id": "r-k8s", "evidence_id": evidence_id,
        "decision": "maybe_support",
    }
    wrong_user = await client.post(path, json={**body, "user_id": "another"})
    assert wrong_user.status_code == 404
    created = await client.post(path, json=body)
    assert created.status_code == 201
    deleted = await client.delete(
        f"{BASE}/evidence/{evidence_id}", params={"user_id": user_id},
    )
    assert deleted.is_success
    assert (await client.post(path, json=body)).status_code == 404
    exported = await client.get(f"{BASE}/privacy/{user_id}/export")
    assert exported.status_code == 200, exported.text
    rows = exported.json()["requirement_review_decisions"]
    assert rows[0]["status"] == "withdrawn"
