"""B5：MCP 客户端的白名单、协议往返与服务端拒绝。"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

BRIDGE = Path(__file__).resolve().parents[1]
if str(BRIDGE) not in sys.path:
    sys.path.insert(0, str(BRIDGE))

from mcp_client import MCPClient, MCPError  # noqa: E402


class MCPTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = MCPClient(timeout=8)

    def tearDown(self) -> None:
        self.client.close()

    def test_initialize_and_tool_list(self) -> None:
        payload = self.client.initialize()
        self.assertEqual(payload["serverInfo"]["name"], "careerlens-bridge-mcp")
        tools = self.client.list_tools()
        self.assertEqual([tool["name"] for tool in tools], ["search_evidence"])

    def test_call_tool_returns_evidence(self) -> None:
        result = self.client.call_tool("search_evidence", {"query": "Python", "limit": 2})
        self.assertTrue(result["items"])
        self.assertEqual(result["items"][0]["evidence_id"], "ev-py-001")

    def test_call_tool_understands_mixed_chinese_query(self) -> None:
        result = self.client.call_tool(
            "search_evidence", {"query": "查一下状态管理", "limit": 2}
        )
        self.assertEqual(result["items"][0]["evidence_id"], "ev-py-001")

    def test_client_allowlist_blocks_unknown_tool(self) -> None:
        with self.assertRaises(MCPError) as raised:
            self.client.call_tool("run_shell", {"command": "dir"})
        self.assertEqual(raised.exception.code, -32602)

    def test_server_rejects_unknown_tool_and_bad_limit(self) -> None:
        with self.assertRaises(MCPError):
            self.client.request("tools/call", {"name": "run_shell", "arguments": {}})
        with self.assertRaises(MCPError):
            self.client.request(
                "tools/call",
                {"name": "search_evidence", "arguments": {"query": "x", "limit": 99}},
            )


if __name__ == "__main__":
    unittest.main()
