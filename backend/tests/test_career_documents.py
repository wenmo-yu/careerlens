import io
from uuid import uuid4

from docx import Document


async def test_dossier_resume_and_intro_versions_share_owned_confirmed_input(client):
    user_id = "document-owner"
    root = f"/api/v1/career/{user_id}"
    imported = await client.post("/api/v1/evidence/text", json={
        "user_id": user_id, "content": "使用 Python 开发数据核对工具。",
    })
    assert imported.is_success, imported.text
    source_id = imported.json()["items"][0]["id"]
    draft_entry = await client.get(f"{root}/dossier/source-draft/{source_id}")
    assert draft_entry.is_success, draft_entry.text
    assert (await client.get(f"{root}/dossier")).json()["revision"] == 0
    project = {
        **draft_entry.json(), "title": "数据核对工具", "organization": "教学实践",
        "skills": ["Python"], "bullets": ["实现每周的数据核对。"],
    }
    payload = {
        "expected_revision": 0, "basic_info": {"name": "林澈", "headline": "数据分析"},
        "entries": [project], "section_states": {"award": "none"},
    }
    saved = await client.put(f"{root}/dossier", json=payload)
    assert saved.is_success, saved.text
    assert saved.json()["section_states"] == {"project": "provided", "award": "none"}
    assert (await client.put(f"{root}/dossier", json=payload)).status_code == 409

    intro = await client.post(f"{root}/documents/draft", json={
        "kind": "interview_intro", "purpose": "数据质量岗位", "language": "zh-CN",
    })
    assert intro.is_success, intro.text
    assert intro.json()["generation_method"] == "deterministic_template"
    assert "数据质量岗位" in str(intro.json()["content"])

    resume = await client.post(f"{root}/documents/draft", json={"kind": "resume"})
    assert resume.is_success, resume.text
    draft = resume.json()
    draft.pop("generation_method")
    draft["content"]["sections"][-1]["lines"].append("可以在 Word 中继续编辑。")
    save_payload = {**draft, "save_key": str(uuid4())}
    v1 = await client.post(f"{root}/documents", json=save_payload)
    assert v1.status_code == 201, v1.text
    repeated = await client.post(f"{root}/documents", json=save_payload)
    assert repeated.json()["id"] == v1.json()["id"]
    version = v1.json()
    endpoint = f"{root}/documents/{version['id']}/download"
    md = await client.get(endpoint)
    word = await client.get(endpoint, params={"format": "docx"})
    assert word.is_success and md.is_success
    assert "可以在 Word 中继续编辑。" in md.text
    paragraphs = [item.text for item in Document(io.BytesIO(word.content)).paragraphs]
    assert "可以在 Word 中继续编辑。" in paragraphs and "林澈 · 简历" in paragraphs
    assert not any("获奖" in line for line in paragraphs)
    denied = await client.get(f"/api/v1/career/another-user/documents/{version['id']}/download")
    assert denied.status_code == 404

    draft["content"]["sections"][-1]["lines"] = ["新的编辑版本。"]
    next_version = await client.post(f"{root}/documents", json={
        **draft, "document_id": version["document_id"], "expected_version": 1,
        "save_key": str(uuid4()),
    })
    assert next_version.status_code == 201 and next_version.json()["version"] == 2
    assert "可以在 Word 中继续编辑。" in (await client.get(endpoint)).text
    assert (await client.delete(f"/api/v1/evidence/{source_id}")).is_success
    assert (await client.get(f"{root}/documents")).json() == []
    assert (await client.get(endpoint)).status_code == 404
    assert (await client.get(f"{root}/dossier")).json()["entries"][0]["source_refs"] == []


async def test_dossier_replacement_updates_evidence_without_reintroducing_old_text(client):
    user_id = "edit-dossier"
    root = f"/api/v1/career/{user_id}"
    project = {
        "id": str(uuid4()), "section": "project", "title": "日志服务",
        "bullets": ["使用 Python 完成日志统计。"],
    }
    assert (await client.put(f"{root}/dossier", json={
        "expected_revision": 0, "entries": [project],
    })).is_success
    profile = await client.post(f"/api/v1/profiles/{user_id}/rebuild")
    assert profile.is_success and profile.json()["freshness"]["status"] == "current"
    project["bullets"] = ["使用 Java 重写日志服务。"]
    revised = await client.put(f"{root}/dossier", json={
        "expected_revision": 1, "entries": [project],
    })
    assert revised.is_success, revised.text
    items = (await client.get("/api/v1/evidence", params={"user_id": user_id})).json()["items"]
    assert len(items) == 1 and "Java" in items[0]["content"] and "Python" not in items[0]["content"]
    stale = (await client.get(f"/api/v1/profiles/{user_id}")).json()["freshness"]
    assert stale["status"] == "stale" and stale["evidence_revision"] == 2
