"""B1/B4：HTTP 接口与 SSE。FastAPI 属可选依赖，未安装时跳过而不是失败。"""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

BRIDGE = Path(__file__).resolve().parents[1]
if str(BRIDGE) not in sys.path:
    sys.path.insert(0, str(BRIDGE))

_TMP_HOME = tempfile.mkdtemp(prefix="bridge-app-")
os.environ.setdefault("BRIDGE_DB", str(Path(_TMP_HOME) / "module.db"))

try:  # pragma: no cover - 依赖缺失时的分支
    from fastapi.testclient import TestClient
    from store import Store

    from app import create_app

    READY = True
except Exception:  # noqa: BLE001 - 缺依赖是预期的可选路径
    READY = False


@unittest.skipUnless(READY, "未安装 fastapi / httpx，跳过 HTTP 层测试")
class AppTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.tmp.name) / "app.db")  # type: ignore[name-defined]
        self.client = TestClient(create_app(self.store))  # type: ignore[name-defined]

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def new_session(self) -> str:
        response = self.client.post("/api/sessions")
        self.assertEqual(response.status_code, 201)
        return response.json()["id"]

    def test_health_reports_seeded_evidence(self) -> None:
        body = self.client.get("/api/health").json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["evidence"], 2)

    def test_ask_persists_and_recovers_messages(self) -> None:
        session_id = self.new_session()
        response = self.client.post(
            f"/api/sessions/{session_id}/ask", json={"question": "查一下 Python 证据"}
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("[ev-py-001]", body["answer"])
        self.assertEqual(body["tool_calls"], ["search_evidence"])

        history = self.client.get(f"/api/sessions/{session_id}").json()["messages"]
        self.assertEqual(len(history), len(body["messages"]))
        self.assertEqual(history[0], {"role": "user", "content": "查一下 Python 证据"})

    def test_validation_and_unknown_session(self) -> None:
        session_id = self.new_session()
        self.assertEqual(
            self.client.post(f"/api/sessions/{session_id}/ask", json={"question": ""}).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                f"/api/sessions/{session_id}/ask", json={"question": "x", "max_turns": 0}
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post("/api/sessions/missing/ask", json={"question": "x"}).status_code, 404
        )
        self.assertEqual(self.client.get("/api/sessions/missing").status_code, 404)

    def test_stream_reports_tool_and_end_events(self) -> None:
        session_id = self.new_session()
        response = self.client.get(
            f"/api/sessions/{session_id}/stream", params={"question": "查一下 Python 证据"}
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.headers["content-type"].startswith("text/event-stream"))
        self.assertIn("event: tool_start", response.text)
        self.assertIn("event: turn_end", response.text)
        self.assertIn("event: close", response.text)

    def test_index_page_is_served(self) -> None:
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("CareerLens 教学桥接", response.text)


if __name__ == "__main__":
    unittest.main()
