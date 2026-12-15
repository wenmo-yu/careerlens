"""W09: conservative prompt budget, atomic compaction and session memory bounds."""

from types import SimpleNamespace

from app.core.config import get_settings
from app.runtime.agent import context
from app.runtime.agent.scheduler import _agent_env, _cli_env, _sandbox_cli_env


def test_input_budget_reserves_all_components_and_honours_hard_cap():
    settings = SimpleNamespace(
        agent_context_input_budget_bytes=10_000,
        agent_context_system_reserve_bytes=500,
        agent_context_tools_reserve_bytes=1_000,
        agent_context_citations_reserve_bytes=500,
        agent_context_output_reserve_bytes=2_000,
        agent_context_serialization_overhead_bytes=500,
    )
    budget = context.input_budget(settings)
    assert budget["input_limit_bytes"] == 10_000
    assert budget["message_budget_bytes"] == 5_500
    assert budget["estimated_input_tokens"] == 5_000
    assert budget["estimated_output_tokens"] == 1_000
    assert budget["clamped"] is False
    assert "不是精确 tokenizer" in budget["estimate_note"]

    capped = context.input_budget(
        SimpleNamespace(agent_context_input_budget_bytes=999_999), hard_cap=60_000,
    )
    assert capped["input_limit_bytes"] == 60_000
    assert capped["message_budget_bytes"] <= 60_000


def test_input_budget_clamps_reserves_above_the_hard_cap():
    settings = SimpleNamespace(
        agent_context_input_budget_bytes=8_000,
        agent_context_system_reserve_bytes=10_000,
        agent_context_tools_reserve_bytes=10_000,
        agent_context_citations_reserve_bytes=10_000,
        agent_context_output_reserve_bytes=10_000,
        agent_context_serialization_overhead_bytes=10_000,
    )
    budget = context.input_budget(settings)
    assert budget["clamped"] is True
    assert budget["message_budget_bytes"] >= context.MIN_CONTEXT_BUDGET_BYTES
    reserves = (
        budget["system_reserve_bytes"] + budget["tools_reserve_bytes"]
        + budget["citations_reserve_bytes"] + budget["output_reserve_bytes"]
        + budget["serialization_overhead_bytes"]
    )
    assert reserves + budget["message_budget_bytes"] == budget["input_limit_bytes"]


def test_default_budget_uses_settings_and_stays_below_hard_cap():
    budget = context.input_budget()
    assert budget["message_budget_bytes"] > 0
    assert budget["message_budget_bytes"] < context.MAX_PROMPT_BYTES
    assert budget["estimated_input_tokens"] + budget["estimated_output_tokens"] <= (
        context.MAX_PROMPT_BYTES // 2 + 1
    )


def test_pack_keeps_system_messages_and_complete_tool_exchanges():
    messages = [
        {"role": "system", "content": "你是职业助手。"},
        {"role": "user", "content": "旧的约束"},
        {"role": "assistant", "content": "", "tool_calls": [
            {"id": "call-1", "name": "get_evidence"},
        ]},
        {"role": "tool", "tool_call_id": "call-1", "content": {"items": []}},
        {"role": "user", "content": "当前请求"},
        {"role": "assistant", "content": "", "tool_calls": [
            {"id": "call-2", "name": "get_evidence"},
        ]},
        {"role": "tool", "tool_call_id": "call-2", "content": {"items": []}},
    ]
    packed = context.pack(messages, 6_000)
    assert packed[0] == messages[0]
    assert packed[-1]["role"] == "tool" and packed[-1]["tool_call_id"] == "call-2"
    tool_ids = {item["tool_call_id"] for item in packed if item["role"] == "tool"}
    call_ids = {
        call["id"] for item in packed for call in (item.get("tool_calls") or [])
    }
    assert tool_ids <= call_ids  # no orphan tool result


def test_compact_turn_keeps_pending_state_as_state_not_instruction():
    def turn(index: int) -> list[dict]:
        payload = {"items": [{"evidence_id": "ev-1", "content": "证据" * 80}]}
        if index == 0:
            payload.update({
                "result_ref": "res-1", "approval_id": "ap-1",
                "status": "waiting_confirmation", "pending_tool": "save_report_draft",
            })
        return [
            {"role": "assistant", "content": "", "tool_calls": [
                {"id": f"call-{index}", "name": "get_evidence"},
            ]},
            {"role": "tool", "tool_call_id": f"call-{index}", "content": payload},
        ]

    history = [
        {"role": "user", "content": "开始"},
        *(item for index in range(8) for item in turn(index)),
        {"role": "user", "content": "当前请求"},
    ]
    recent, summary = context.compact_turn(history, [], 3_000)
    state_line = next(line for line in summary if "未完成状态" in line)
    assert "res-1" in state_line and "ap-1" in state_line
    assert "save_report_draft" in state_line
    assert "请勿" not in state_line  # state is labelled, not phrased as an instruction
    assert recent[-1]["content"] == "当前请求"
    call_ids = {
        call["id"]
        for item in recent if item.get("tool_calls")
        for call in item["tool_calls"]
    }
    assert all(item["tool_call_id"] in call_ids for item in recent if item["role"] == "tool")


def test_memory_revocation_assistant_suggestions_and_current_user_priority():
    first = context.update_memory(
        None, "每周投入 6 小时。\n我决定采用 Python。",
        "建议每周 10 小时。\n决定采用 Go。", epoch=3, message_seq=7,
    )
    entries = first["entries"]
    assert entries["constraints"]["weekly_hours"]["message_seq"] == 7
    assert "Python" in " ".join(item["text"] for item in entries["decisions"].values())
    assert all("Go" not in item["text"] for item in entries["decisions"].values())
    assert all(item["confirmed"] is False for item in entries["suggestions"])

    second = context.update_memory(
        first, "撤回每周 6 小时，改为每周 4 小时。", "", epoch=3, message_seq=9,
    )
    entries = second["entries"]
    assert "4 小时" in entries["constraints"]["weekly_hours"]["text"]
    assert entries["constraints"]["weekly_hours"]["message_seq"] == 9
    assert entries["revocations"][0]["source"] == "user"
    assert entries["revocations"][0]["message_seq"] == 9
    assert entries["revocations"][0]["removed"]
    message = context.memory_message(second, epoch=3)
    assert message and "用户撤回" in message["content"]
    assert "助手建议" in message["content"]


def test_retrieval_hint_is_bounded_and_never_fabricates_a_result():
    hint = context.tool_result_retrieval_hint("res-1")
    assert "read_tool_result" in hint and "res-1" in hint and "has_more" in hint
    assert "仅在当前会话" in hint
    assert "无法按 ID 回查" in context.tool_result_retrieval_hint(
        "res-1", "storage_limit_exceeded",
    )
    assert context.tool_result_retrieval_hint(None) is None
    assert context.tool_result_retrieval_hint("x" * 37) is None
    assert context.tool_result_retrieval_hint({"id": "res-1"}) is None

    compacted = context.compact_result({
        "items": [{"evidence_id": f"ev-{index}", "content": "证据" * 90} for index in range(80)],
    }, tool="search_evidence")
    assert compacted.get("truncated") is True
    assert "result_ref" not in compacted


def test_scheduler_relays_budget_without_secrets():
    settings = get_settings()
    env = _cli_env()
    sandbox = _sandbox_cli_env(settings)
    for name in (
        "AGENT_CONTEXT_INPUT_BUDGET_BYTES", "AGENT_CONTEXT_SYSTEM_RESERVE_BYTES",
        "AGENT_CONTEXT_TOOLS_RESERVE_BYTES", "AGENT_CONTEXT_CITATIONS_RESERVE_BYTES",
        "AGENT_CONTEXT_OUTPUT_RESERVE_BYTES", "AGENT_CONTEXT_SERIALIZATION_OVERHEAD_BYTES",
    ):
        assert name in env and name in sandbox
    assert env["AGENT_CONTEXT_INPUT_BUDGET_BYTES"] == str(
        settings.agent_context_input_budget_bytes,
    )
    assert not any("KEY" in name and name in env for name in ("AI_API_KEY", "AGENT_API_KEY"))


def test_shared_agent_env_helper_is_pure_and_used_by_both_launch_paths():
    settings = get_settings()
    shared = _agent_env(settings)
    assert shared["PYTHONUNBUFFERED"] == "1"
    assert shared["PYTHONUTF8"] == "1"
    assert shared == _agent_env(settings)  # deterministic, no hidden host env
    assert not any("KEY" in key or "TOKEN" in key for key in shared)

    normal = _cli_env()
    sandbox = _sandbox_cli_env(settings)
    for key, value in shared.items():
        assert normal[key] == value and sandbox[key] == value
    assert "PYTHONPATH" in sandbox  # staged runtime path is always set
