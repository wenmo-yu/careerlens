"""最小工具层：注册表、参数 schema、白名单、非法调用拒绝。

真实项目有 side_effect/scope/审批账本（第 28/39 课）；这里只保留
"模型给的调用必须先过注册表和参数校验"这条最重要的边界。
"""
from __future__ import annotations

from collections.abc import Callable
from typing import Any

ToolHandler = Callable[[dict[str, Any]], dict[str, Any]]


class ToolRejected(ValueError):
    """非法工具名或参数不合法。"""


class ToolSpec:
    def __init__(
        self,
        name: str,
        description: str,
        parameters: dict[str, Any],
        handler: ToolHandler,
    ) -> None:
        self.name = name
        self.description = description
        self.parameters = parameters
        self.handler = handler

    def as_definition(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "parameters": self.parameters,
        }


def _search_handler_factory(evidence: list[dict[str, Any]]) -> ToolHandler:
    from retrieval import search

    def handler(args: dict[str, Any]) -> dict[str, Any]:
        return {"items": search(args["query"], evidence)}

    return handler


def build_registry(evidence: list[dict[str, Any]]) -> dict[str, ToolSpec]:
    """构造工具注册表。写入类工具只有 save_note，且只写内存，不碰数据库。"""
    notes: list[str] = []

    def save_note(args: dict[str, Any]) -> dict[str, Any]:
        text = args["text"]
        notes.append(text)
        return {"saved": True, "count": len(notes), "text": text}

    return {
        "search_evidence": ToolSpec(
            name="search_evidence",
            description="按问题从证据里检索相关条目，返回带 evidence_id 的列表。",
            parameters={
                "type": "object",
                "properties": {"query": {"type": "string", "minLength": 1}},
                "required": ["query"],
                "additionalProperties": False,
            },
            handler=_search_handler_factory(evidence),
        ),
        "save_note": ToolSpec(
            name="save_note",
            description="把一条结论记进本次会话的笔记（只存内存）。",
            parameters={
                "type": "object",
                "properties": {"text": {"type": "string", "minLength": 1}},
                "required": ["text"],
                "additionalProperties": False,
            },
            handler=save_note,
        ),
    }


def definitions(registry: dict[str, ToolSpec]) -> list[dict[str, Any]]:
    return [spec.as_definition() for spec in registry.values()]


def call(registry: dict[str, ToolSpec], name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    """执行工具调用：未知名字、参数缺失、多余字段都被拒，绝不静默执行。"""
    spec = registry.get(name)
    if spec is None:
        raise ToolRejected(f"未注册的工具：{name!r}")
    if not isinstance(arguments, dict):
        raise ToolRejected("工具参数必须是对象")
    schema = spec.parameters
    required = set(schema.get("required", []))
    properties = set(schema.get("properties", {}))
    missing = required - set(arguments)
    if missing:
        raise ToolRejected(f"缺少必需参数：{sorted(missing)}")
    if schema.get("additionalProperties") is False:
        extra = set(arguments) - properties
        if extra:
            raise ToolRejected(f"不允许多余参数：{sorted(extra)}")
    for key, value in arguments.items():
        rule = schema.get("properties", {}).get(key, {})
        if rule.get("type") == "string" and not isinstance(value, str):
            raise ToolRejected(f"{key} 必须是字符串")
        if len(value.strip() if isinstance(value, str) else str(value)) < rule.get(
            "minLength", 0
        ):
            raise ToolRejected(f"{key} 太短")
    return spec.handler(arguments)
