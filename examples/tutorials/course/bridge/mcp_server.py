"""B5：只读教学 MCP 服务（stdio JSON-RPC）。

只暴露一个 `search_evidence` 工具，参数与返回都受限制：
- 没有 shell、文件、网络工具；
- query 1–200 字，limit 1–5；
- 只检索内置合成证据，不读取真实工作区。
它演示 MCP 的 `initialize` / `tools/list` / `tools/call` 三个方法，不是完整 MCP 实现。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

MINI_AGENT = Path(__file__).resolve().parents[1] / "mini_agent"
if str(MINI_AGENT) not in sys.path:
    sys.path.insert(0, str(MINI_AGENT))

from retrieval import DEFAULT_EVIDENCE, search  # noqa: E402

PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "careerlens-bridge-mcp", "version": "1.0.0"}

TOOL = {
    "name": "search_evidence",
    "description": "在合成证据里做词面检索，只读。",
    "inputSchema": {
        "type": "object",
        "properties": {
            "query": {"type": "string", "minLength": 1, "maxLength": 200},
            "limit": {"type": "integer", "minimum": 1, "maximum": 5},
        },
        "required": ["query"],
        "additionalProperties": False,
    },
}


def _error(request_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "error": {"code": code, "message": message}}


def _ok(request_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "result": result}


def handle(request: dict[str, Any]) -> dict[str, Any] | None:
    request_id = request.get("id")
    method = request.get("method")
    params = request.get("params") or {}

    if method == "initialize":
        return _ok(
            request_id,
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": SERVER_INFO,
            },
        )
    if method in {"notifications/initialized", "notifications/cancelled"}:
        return None
    if method == "tools/list":
        return _ok(request_id, {"tools": [TOOL]})
    if method == "tools/call":
        name = params.get("name")
        arguments = params.get("arguments") or {}
        if name != TOOL["name"]:
            return _error(request_id, -32602, f"未授权的工具：{name}")
        if not isinstance(arguments, dict):
            return _error(request_id, -32602, "arguments 必须是对象")
        extra = set(arguments) - {"query", "limit"}
        if extra:
            return _error(request_id, -32602, f"不接受的参数：{sorted(extra)}")
        query = arguments.get("query")
        limit = arguments.get("limit", 3)
        if not isinstance(query, str) or not 1 <= len(query.strip()) <= 200:
            return _error(request_id, -32602, "query 必须是 1–200 字")
        if not isinstance(limit, int) or not 1 <= limit <= 5:
            return _error(request_id, -32602, "limit 必须是 1–5 的整数")
        items = [
            {"evidence_id": row["evidence_id"], "content": row["content"]}
            for row in search(query, DEFAULT_EVIDENCE)[:limit]
        ]
        text = json.dumps({"items": items}, ensure_ascii=False)
        return _ok(request_id, {"content": [{"type": "text", "text": text}]})
    return _error(request_id, -32601, f"未知方法：{method}")


def main() -> int:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            request = json.loads(line)
        except json.JSONDecodeError:
            print(json.dumps(_error(None, -32700, "JSON 解析失败")), flush=True)
            continue
        if not isinstance(request, dict):
            print(json.dumps(_error(None, -32600, "请求必须是对象")), flush=True)
            continue
        response = handle(request)
        if response is not None:
            print(json.dumps(response, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
