"""B1/B3/B4：复用 Agent Loop、会话恢复、词法/向量检索与事件。"""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

BRIDGE = Path(__file__).resolve().parents[1]
if str(BRIDGE) not in sys.path:
    sys.path.insert(0, str(BRIDGE))

import core  # noqa: E402
from store import Store  # noqa: E402


class CoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.tmp.name) / "core.db")
        self.session = self.store.create_session("core")

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_mock_turn_calls_tool_and_persists(self) -> None:
        events: list[dict] = []
        result = core.run_turn(
            self.store,
            self.session,
            "查一下 Python 证据",
            on_event=events.append,
        )
        self.assertEqual(result["tool_calls"], ["search_evidence"])
        self.assertEqual(result["stopped_by"], "tool_round")
        self.assertIn("[ev-py-001]", result["answer"])
        self.assertIn("我熟悉 Python", result["answer"])
        self.assertIn("tool_start", [event["type"] for event in events])
        self.assertIn("tool_end", [event["type"] for event in events])

        stored = self.store.messages(self.session)
        self.assertEqual(len(stored), len(result["messages"]))
        self.assertEqual(
            [item["role"] for item in stored], ["user", "assistant", "tool", "assistant"]
        )
        self.assertEqual(stored[2]["content"]["items"][0]["evidence_id"], "ev-py-001")

    def test_second_turn_reuses_persisted_history(self) -> None:
        first = core.run_turn(self.store, self.session, "查一下 Python 证据")
        second = core.run_turn(self.store, self.session, "再说 Docker")
        self.assertGreater(len(second["messages"]), len(first["messages"]))
        self.assertIn("[ev-doc-002]", second["answer"])

    def test_default_lexical_retriever_matches_mini_agent_query(self) -> None:
        from retrieval import DEFAULT_EVIDENCE

        retriever = core.default_retriever(DEFAULT_EVIDENCE)
        hits = retriever("我做过哪些Docker项目", DEFAULT_EVIDENCE)
        self.assertEqual(hits[0]["evidence_id"], "ev-doc-002")

    def test_validation_rejects_empty_and_bad_limits(self) -> None:
        with self.assertRaises(ValueError):
            core.run_turn(self.store, self.session, "   ")
        with self.assertRaises(ValueError):
            core.run_turn(self.store, self.session, "问题", max_turns=0)
        with self.assertRaises(KeyError):
            core.run_turn(self.store, "missing", "问题")

    def test_embedding_retriever_ranks_by_cosine(self) -> None:
        evidence = [
            {"evidence_id": "a", "content": "Python 检索练习"},
            {"evidence_id": "b", "content": "Docker 容器部署"},
        ]

        class FakeEmbedder:
            def embed(self, texts: list[str]) -> list[list[float]]:
                return [
                    [float(text.count("Python")), float(text.count("Docker"))]
                    for text in texts
                ]

        retriever = core.EmbeddingRetriever(FakeEmbedder(), evidence)
        ranked = retriever("Python", evidence)
        self.assertEqual(ranked[0]["evidence_id"], "a")
        self.assertGreater(ranked[0]["score"], ranked[1]["score"])

    def test_default_retriever_falls_back_when_embedding_unreachable(self) -> None:
        events: list[dict] = []
        old = os.environ.get("BRIDGE_EMBEDDING_URL")
        os.environ["BRIDGE_EMBEDDING_URL"] = "http://127.0.0.1:9/v1/embeddings"
        try:
            retriever = core.default_retriever(core.DEFAULT_EVIDENCE, events.append)
            items = retriever("Python 证据", core.DEFAULT_EVIDENCE)
        finally:
            if old is None:
                os.environ.pop("BRIDGE_EMBEDDING_URL", None)
            else:
                os.environ["BRIDGE_EMBEDDING_URL"] = old
        self.assertTrue(items)
        self.assertEqual(events[0]["type"], "retrieval_fallback")


if __name__ == "__main__":
    unittest.main()
