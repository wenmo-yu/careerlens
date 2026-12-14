"""B2：教学库的会话、消息与证据读写。"""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

BRIDGE = Path(__file__).resolve().parents[1]
if str(BRIDGE) not in sys.path:
    sys.path.insert(0, str(BRIDGE))

from store import SCHEMA_VERSION, Store  # noqa: E402


class StoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.tmp.name) / "bridge.db")

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_schema_version_is_recorded(self) -> None:
        with self.store._tx() as conn:  # noqa: SLF001 - 测试需要核对 schema
            row = conn.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
        self.assertEqual(row["value"], SCHEMA_VERSION)

    def test_session_and_messages_roundtrip(self) -> None:
        session_id = self.store.create_session("第一轮")
        self.assertTrue(self.store.has_session(session_id))
        self.store.append_messages(
            session_id,
            [
                {"role": "user", "content": "有 Python 证据吗"},
                {
                    "role": "assistant",
                    "content": "",
                    "tool_calls": [{"name": "search_evidence", "arguments": {"query": "Python"}}],
                },
                {
                    "role": "tool",
                    "name": "search_evidence",
                    "content": {"items": [{"evidence_id": "ev-py-001"}]},
                },
            ],
        )
        messages = self.store.messages(session_id)
        self.assertEqual([m["role"] for m in messages], ["user", "assistant", "tool"])
        self.assertEqual(messages[1]["tool_calls"][0]["name"], "search_evidence")
        self.assertEqual(messages[2]["content"]["items"][0]["evidence_id"], "ev-py-001")

    def test_seq_is_monotonic_across_calls(self) -> None:
        session_id = self.store.create_session()
        self.store.append_messages(session_id, [{"role": "user", "content": "一"}])
        self.store.append_messages(session_id, [{"role": "assistant", "content": "二"}])
        with self.store._tx() as conn:  # noqa: SLF001
            seqs = [row["seq"] for row in conn.execute("SELECT seq FROM messages ORDER BY seq")]
        self.assertEqual(seqs, [1, 2])

    def test_append_to_unknown_session_raises(self) -> None:
        with self.assertRaises(KeyError):
            self.store.append_messages("missing", [{"role": "user", "content": "x"}])

    def test_evidence_seed_is_idempotent(self) -> None:
        items = [{"evidence_id": "ev-1", "content": "合成证据", "source_name": "测试"}]
        self.assertEqual(self.store.seed_evidence(items), 1)
        self.assertEqual(self.store.seed_evidence(items), 0)
        self.assertEqual(len(self.store.evidence()), 1)


if __name__ == "__main__":
    unittest.main()
