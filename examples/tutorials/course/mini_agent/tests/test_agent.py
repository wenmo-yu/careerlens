"""mini_agent 的教学测试：证明 Agent Loop 真的会转、会停、会拒绝非法调用。

运行：python3 -m unittest discover -s examples/tutorials/course/mini_agent/tests -v
"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AGENT_DIR))

from agent import Agent  # noqa: E402
from model import EchoModel  # noqa: E402
from retrieval import DEFAULT_EVIDENCE, search  # noqa: E402

from tools import ToolRejected, build_registry, call, definitions  # noqa: E402


class FakeModel:
    """按脚本回复的模型，用来精确测试循环与终止，不依赖 EchoModel 的策略。"""

    def __init__(self, replies: list[dict]) -> None:
        self.replies = list(replies)
        self.seen: list[list[dict]] = []

    def complete(self, messages: list[dict], tools: list[dict]) -> dict:
        self.seen.append([dict(m) for m in messages])
        return self.replies.pop(0) if self.replies else {"content": "fallback", "tool_calls": []}


class TestRetrieval(unittest.TestCase):
    def test_search_hits_with_evidence_id(self) -> None:
        hits = search("Python", DEFAULT_EVIDENCE)
        self.assertTrue(hits)
        self.assertTrue(all(h.get("evidence_id") for h in hits))

    def test_search_no_hit(self) -> None:
        self.assertEqual(search("Kubernetes 上线", DEFAULT_EVIDENCE), [])


class TestTools(unittest.TestCase):
    def setUp(self) -> None:
        self.registry = build_registry(DEFAULT_EVIDENCE)

    def test_definitions_have_schema(self) -> None:
        defs = definitions(self.registry)
        self.assertTrue(defs)
        for item in defs:
            self.assertIn("name", item)
            self.assertIn("parameters", item)

    def test_unknown_tool_rejected(self) -> None:
        with self.assertRaises(ToolRejected):
            call(self.registry, "drop_all", {})

    def test_missing_and_extra_args_rejected(self) -> None:
        with self.assertRaises(ToolRejected):
            call(self.registry, "search_evidence", {})
        with self.assertRaises(ToolRejected):
            call(self.registry, "search_evidence", {"query": "x", "evil": 1})

    def test_tool_returns_evidence(self) -> None:
        result = call(self.registry, "search_evidence", {"query": "Python"})
        self.assertTrue(result["items"])
        self.assertIn("evidence_id", result["items"][0])


class TestAgentLoop(unittest.TestCase):
    def test_echo_model_calls_tool_then_answers(self) -> None:
        agent = Agent(EchoModel(), build_registry(DEFAULT_EVIDENCE))
        result = agent.ask("查一下 Python 证据")
        self.assertIn("search_evidence", result.tool_calls)
        self.assertTrue(any(m.get("role") == "tool" for m in result.messages))
        self.assertTrue(result.answer)

    def test_tool_result_is_fed_back(self) -> None:
        call = {
            "name": "search_evidence",
            "arguments": {"query": "Python"},
        }
        model = FakeModel([
            {"content": "", "tool_calls": [call]},
            {"content": "最终答复", "tool_calls": []},
        ])
        result = Agent(model, build_registry(DEFAULT_EVIDENCE)).ask("Python")
        self.assertEqual(result.answer, "最终答复")
        second_call_messages = model.seen[1]
        self.assertTrue(any(m.get("role") == "tool" for m in second_call_messages))

    def test_illegal_tool_is_rejected_and_loop_continues(self) -> None:
        model = FakeModel([
            {"content": "", "tool_calls": [{"name": "drop_all", "arguments": {}}]},
            {"content": "已纠正", "tool_calls": []},
        ])
        result = Agent(model, build_registry(DEFAULT_EVIDENCE)).ask("测试")
        self.assertEqual(result.answer, "已纠正")
        tool_msg = next(m for m in result.messages if m.get("role") == "tool")
        self.assertIn("error", tool_msg["content"])

    def test_max_turns_terminates(self) -> None:
        model = FakeModel([
            {"content": "", "tool_calls": [{"name": "save_note", "arguments": {"text": "x"}}]}
            for _ in range(10)
        ])
        result = Agent(model, build_registry(DEFAULT_EVIDENCE), max_turns=2).ask("循环")
        self.assertEqual(result.stopped_by, "max_turns")

    def test_multi_turn_history_grows(self) -> None:
        agent = Agent(EchoModel(), build_registry(DEFAULT_EVIDENCE))
        agent.ask("Python 证据")
        first_len = len(agent.history)
        agent.ask("另一个问题")
        self.assertGreater(len(agent.history), first_len)

    def test_empty_question_rejected(self) -> None:
        with self.assertRaises(ValueError):
            Agent(EchoModel(), build_registry(DEFAULT_EVIDENCE)).ask("  ")


if __name__ == "__main__":
    unittest.main()
