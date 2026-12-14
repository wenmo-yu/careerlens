"""B5：教学 MCP 客户端。

- 子进程启动 `mcp_server.py`，只读写 JSONL；
- 客户端自己维护请求 id，并把「哪些工具可以调用」写成白名单；
- 超时、未知工具、服务端错误都会变成明确异常，而不是静默重试。
"""
from __future__ import annotations

import json
import queue
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any

ALLOWED_TOOLS = {"search_evidence"}
SERVER = Path(__file__).resolve().parent / "mcp_server.py"


class MCPError(RuntimeError):
    def __init__(self, code: int | None, message: str) -> None:
        super().__init__(message)
        self.code = code


class MCPClient:
    def __init__(self, server: Path = SERVER, timeout: float = 5.0) -> None:
        self.timeout = timeout
        self.process = subprocess.Popen(
            [sys.executable, str(server)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )
        self._lines: queue.Queue[str | None] = queue.Queue()
        self._next_id = 0
        self._reader = threading.Thread(target=self._read, daemon=True)
        self._reader.start()
        self.initialize()

    def _read(self) -> None:
        assert self.process.stdout is not None
        for line in self.process.stdout:
            self._lines.put(line.strip())
        self._lines.put(None)

    def _send(self, payload: dict[str, Any]) -> None:
        assert self.process.stdin is not None
        self.process.stdin.write(json.dumps(payload, ensure_ascii=False) + "\n")
        self.process.stdin.flush()

    def request(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        self._next_id += 1
        request_id = self._next_id
        payload: dict[str, Any] = {"jsonrpc": "2.0", "id": request_id, "method": method}
        if params is not None:
            payload["params"] = params
        self._send(payload)
        while True:
            try:
                line = self._lines.get(timeout=self.timeout)
            except queue.Empty as exc:
                raise MCPError(None, f"MCP 超时：{method}") from exc
            if line is None:
                stderr = self.process.stderr.read() if self.process.stderr else ""
                raise MCPError(None, f"MCP 进程已退出：{stderr.strip()[:200]}")
            if not line:
                continue
            try:
                message = json.loads(line)
            except json.JSONDecodeError:
                continue
            if message.get("id") != request_id:
                continue
            if "error" in message:
                error = message["error"]
                raise MCPError(error.get("code"), error.get("message", "未知 MCP 错误"))
            return message.get("result", {})

    def initialize(self) -> dict[str, Any]:
        result = self.request(
            "initialize",
            {
                "protocolVersion": "2024-11-05",
                "clientInfo": {"name": "bridge-client", "version": "1.0"},
            },
        )
        self._send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        return result

    def list_tools(self) -> list[dict[str, Any]]:
        return self.request("tools/list").get("tools", [])

    def call_tool(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        if name not in ALLOWED_TOOLS:
            raise MCPError(-32602, f"客户端白名单拒绝：{name}")
        result = self.request("tools/call", {"name": name, "arguments": arguments})
        content = result.get("content") or []
        if not content or content[0].get("type") != "text":
            raise MCPError(None, "MCP 返回格式不符合预期")
        return json.loads(content[0]["text"])

    def close(self) -> None:
        if self.process.stdin:
            self.process.stdin.close()
        self.process.terminate()
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.process.kill()

    def __enter__(self) -> MCPClient:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()


def _demo() -> None:
    with MCPClient() as client:
        print("server:", client.initialize()["serverInfo"]["name"])
        print("tools:", [tool["name"] for tool in client.list_tools()])
        print("search:", client.call_tool("search_evidence", {"query": "Python", "limit": 2}))


if __name__ == "__main__":
    _demo()
