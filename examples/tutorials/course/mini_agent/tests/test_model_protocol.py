"""模型适配层测试：不依赖真实 API Key，用本地模拟 HTTP 服务验证协议。

运行：python3 -m unittest discover -s examples/tutorials/course/mini_agent/tests -v
"""
from __future__ import annotations

import json
import os
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

AGENT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AGENT_DIR))

from agent import Agent  # noqa: E402
from model import EchoModel, OpenAICompatModel, to_provider_messages  # noqa: E402
from retrieval import DEFAULT_EVIDENCE  # noqa: E402

from tools import build_registry  # noqa: E402


class TestEchoMultiTurn(unittest.TestCase):
    def test_each_question_triggers_its_own_retrieval(self) -> None:
        agent = Agent(EchoModel(), build_registry(DEFAULT_EVIDENCE))
        first = agent.ask("查一下 Python 证据")
        self.assertIn("search_evidence", first.tool_calls)

        second = agent.ask("查一下 Docker 证据")
        # 上一轮的历史里有 tool 消息，但本轮必须重新检索，不能直接回答。
        self.assertIn("search_evidence", second.tool_calls)
        tool_messages = [
            m for m in second.messages if m.get("role") == "tool"
        ]
        self.assertGreaterEqual(len(tool_messages), 2)


class TestProviderProtocol(unittest.TestCase):
    def test_to_provider_messages_links_tool_call_id(self) -> None:
        internal = [
            {"role": "user", "content": "Python 证据"},
            {
                "role": "assistant",
                "content": "",
                "tool_calls": [
                    {"name": "search_evidence", "arguments": {"query": "Python"}}
                ],
            },
            {
                "role": "tool",
                "name": "search_evidence",
                "content": {"items": [{"evidence_id": "ev-py-001"}]},
            },
            {"role": "assistant", "content": "综合检索结果", "tool_calls": []},
        ]
        provider = to_provider_messages(internal)
        assistant = next(m for m in provider if m["role"] == "assistant" and m.get("tool_calls"))
        tool = next(m for m in provider if m["role"] == "tool")
        call = assistant["tool_calls"][0]
        self.assertEqual(call["type"], "function")
        self.assertEqual(call["function"]["name"], "search_evidence")
        self.assertIsInstance(call["function"]["arguments"], str)
        self.assertEqual(tool["tool_call_id"], call["id"])
        self.assertIsInstance(tool["content"], str)


class _Recorder(BaseHTTPRequestHandler):
    captured: list[dict[str, Any]] = []

    def do_POST(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler API
        length = int(self.headers.get("Content-Length", "0"))
        payload = json.loads(self.rfile.read(length) or b"{}")
        type(self).captured.append(payload)
        if len(type(self).captured) == 1:
            message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": "call_real_1",
                        "type": "function",
                        "function": {
                            "name": "search_evidence",
                            "arguments": json.dumps({"query": "Python"}),
                        },
                    }
                ],
            }
        else:
            message = {"role": "assistant", "content": "综合检索结果，回答：Python"}
        body = json.dumps({"choices": [{"message": message}]}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args: Any) -> None:
        pass


class TestOpenAICompatRoundTrip(unittest.TestCase):
    def test_two_consecutive_requests_use_provider_protocol(self) -> None:
        _Recorder.captured = []
        server = ThreadingHTTPServer(("127.0.0.1", 0), _Recorder)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        port = server.server_address[1]
        env = {
            "AGENT_MODEL_URL": f"http://127.0.0.1:{port}/v1/chat/completions",
            "AGENT_MODEL_KEY": "local-test-key",
            "AGENT_MODEL_NAME": "local-test-model",
        }
        previous = {key: os.environ.get(key) for key in env}
        try:
            os.environ.update(env)
            agent = Agent(OpenAICompatModel(), build_registry(DEFAULT_EVIDENCE))
            result = agent.ask("查一下 Python 证据")
        finally:
            for key, value in previous.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

        self.assertEqual(result.answer, "综合检索结果，回答：Python")
        self.assertEqual(result.tool_calls, ["search_evidence"])
        self.assertEqual(len(_Recorder.captured), 2)

        first = _Recorder.captured[0]
        self.assertEqual(first["model"], "local-test-model")
        self.assertTrue(all(m["role"] == "user" for m in first["messages"]))
        tool_def = first["tools"][0]
        self.assertEqual(tool_def["type"], "function")
        self.assertEqual(tool_def["function"]["name"], "search_evidence")

        second = _Recorder.captured[1]
        assistant = next(
            m for m in second["messages"] if m["role"] == "assistant" and m.get("tool_calls")
        )
        tool = next(m for m in second["messages"] if m["role"] == "tool")
        call = assistant["tool_calls"][0]
        self.assertEqual(call["type"], "function")
        self.assertIsInstance(call["function"]["arguments"], str)
        self.assertEqual(tool["tool_call_id"], call["id"])
        self.assertIsInstance(tool["content"], str)


if __name__ == "__main__":
    unittest.main()
