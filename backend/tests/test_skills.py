import json

import pytest

from app import skills
from app.graph import career
from app.runtime.agent import tools

EXPECTED_INTENT_SKILLS = {
    "evidence_explanation": "evidence_audit",
    "skill_gap": "gap_and_next_step",
    "career_direction": "direction_review",
    "profile_question": "profile_review",
}


def test_builtin_skills_validate_and_map_intents():
    ids = {item["id"] for item in skills.catalog()}
    assert {
        "evidence_audit", "profile_review", "gap_and_next_step", "direction_review",
        "job_match_review", "citation_review", "synthesis_brief", "delegation_playbook",
    } <= ids
    for intent, expected in EXPECTED_INTENT_SKILLS.items():
        skill = skills.for_intent(intent)
        assert skill is not None and skill.id == expected
        assert skill.instructions and skill.output_contract
    assert skills.for_intent("off_topic") is None
    for skill in skills.all_skills():
        for tool in skill.tools:
            assert tool in tools.TOOLS, f"{skill.id} references unknown tool {tool}"


def test_role_skill_injection_covers_experts_and_main_agent():
    researcher = "\n".join(skills.agent_instructions("researcher"))
    assert "evidence_audit" in researcher and "输出要求" in researcher
    assert "citation_review" in "\n".join(skills.agent_instructions("reviewer"))
    assert "synthesis_brief" in "\n".join(skills.agent_instructions("synthesizer"))
    assert "job_match_review" in "\n".join(skills.agent_instructions("job_analyst"))
    assert "gap_and_next_step" in "\n".join(skills.agent_instructions("learning_planner"))
    assistant = "\n".join(skills.agent_instructions("assistant"))
    assert "load_skill" in assistant and "delegation_playbook" in assistant
    assert "一次委派最多 3 个专家" in assistant
    assert skills.agent_instructions("unknown_role") == []


async def test_load_skill_tool_returns_contract_and_rejects_unknown():
    assert "load_skill" in tools.read_tools()
    assert "load_skill" not in tools.write_tools()
    handler = tools.TOOLS["load_skill"].handler
    payload = await handler(None, "skill-user", {"skill_id": "evidence_audit"}, None)
    assert payload["id"] == "evidence_audit"
    assert "evidence_id" in payload["instructions"] + payload["output_contract"]
    assert payload["recommended_tools"]
    with pytest.raises(tools.ToolRejected) as exc:
        await handler(None, "skill-user", {"skill_id": "missing"}, None)
    assert exc.value.code == "unknown_skill"


async def test_copilot_prompt_includes_selected_skill(monkeypatch):
    captured = {}

    class CaptureProvider:
        diagnostics = {"provider": "stub", "model": "capture"}

        async def generate_json(self, **kwargs):
            captured.update(kwargs)
            return {"answer": "已确认缺口。[Evidence: e1]", "cited_evidence_ids": ["e1"]}

    monkeypatch.setattr(career, "get_llm_provider", lambda _: CaptureProvider())
    result = await career.compose_answer({
        "message": "我还差什么？",
        "intent": "skill_gap",
        "profile": [],
        "retrieved_evidence": [{"evidence_id": "e1", "content": "Python 项目"}],
    })
    assert "gap_and_next_step" in captured["system_prompt"]
    assert "缺口核对与下一步计划" in captured["system_prompt"]
    assert "已确认缺口" in result["answer"]


def test_skill_loader_rejects_duplicate_intent_and_unknown_fields(tmp_path):
    base = {
        "id": "first_skill", "name": "一", "description": "d", "version": 1,
        "intents": ["skill_gap"], "roles": [], "tools": [],
        "instructions": "i", "output_contract": "o",
    }
    (tmp_path / "first_skill.json").write_text(
        json.dumps(base, ensure_ascii=False), encoding="utf-8",
    )
    second = {**base, "id": "second_skill"}
    (tmp_path / "second_skill.json").write_text(
        json.dumps(second, ensure_ascii=False), encoding="utf-8",
    )
    with pytest.raises(skills.SkillError, match="claimed by both"):
        skills.load_directory(tmp_path)
    second["intents"] = []
    second["extra"] = True
    (tmp_path / "second_skill.json").write_text(
        json.dumps(second, ensure_ascii=False), encoding="utf-8",
    )
    with pytest.raises(skills.SkillError, match="unknown"):
        skills.load_directory(tmp_path)
