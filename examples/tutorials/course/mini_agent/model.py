"""模型接口：默认确定性 mock（无密钥、可复现），可选 OpenAI 兼容 API。

教学目的：让 Agent Loop 与具体模型解耦。换模型只换这一层，agent.py 不动。
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from collections import deque
from typing import Protocol


class Model(Protocol):
    """最小模型契约：给 messages，返回 assistant 文本或 tool_calls。"""

    def complete(self, messages: list[dict], tools: list[dict]) -> dict:
        ...


def to_provider_messages(messages: list[dict]) -> list[dict]:
    """把内部消息翻译成 Chat Completions 协议。

    agent.py 内部只用 name 关联工具调用；标准接口要求 assistant.tool_calls
    带 id，tool 结果用 tool_call_id 指回同一次调用，且 content 必须是字符串。
    这里按消息顺序分配确定性 id，让每次请求自洽——协议差异被挡在适配层，
    Agent Loop 的教学结构不用改。
    """
    result: list[dict] = []
    pending: dict[str, deque[str]] = {}
    for index, message in enumerate(messages):
        role = message.get("role")
        if role == "assistant" and message.get("tool_calls"):
            calls = []
            for offset, call in enumerate(message["tool_calls"]):
                call_id = f"call_{index}_{offset}"
                calls.append(
                    {
                        "id": call_id,
                        "type": "function",
                        "function": {
                            "name": call["name"],
                            "arguments": json.dumps(
                                call.get("arguments") or {}, ensure_ascii=False
                            ),
                        },
                    }
                )
                pending.setdefault(call["name"], deque()).append(call_id)
            result.append(
                {
                    "role": "assistant",
                    "content": message.get("content") or None,
                    "tool_calls": calls,
                }
            )
        elif role == "tool":
            ids = pending.get(message.get("name", ""), deque())
            call_id = ids.popleft() if ids else f"call_unmatched_{index}"
            content = message.get("content")
            result.append(
                {
                    "role": "tool",
                    "tool_call_id": call_id,
                    "content": content
                    if isinstance(content, str)
                    else json.dumps(content, ensure_ascii=False),
                }
            )
        else:
            result.append({"role": role, "content": message.get("content")})
    return result


class EchoModel:
    """确定性教学模型：每轮先请求检索，再按工具返回的真实结果回答。

    - 本轮还没有工具结果 → 请求 search_evidence；
    - 工具失败 → 明确说检索失败，不编造结论；
    - 0 条命中 → 明确说材料里没有相关证据、暂时无法判断；
    - 有命中 → 逐条引用 [evidence_id] 与原文。
    它不调用任何外部服务，适合空白环境与离线课堂。
    """

    def complete(self, messages: list[dict], tools: list[dict]) -> dict:
        tool_names = {t["name"] for t in tools}
        last_user_index = max(
            (i for i, m in enumerate(messages) if m.get("role") == "user"),
            default=-1,
        )
        last = (
            messages[last_user_index].get("content", "")
            if last_user_index >= 0
            else ""
        )
        # 只看本轮用户消息之后的工具结果：上一轮的 tool 记录不能让本轮跳过检索。
        tool_messages = [
            m for m in messages[last_user_index + 1 :] if m.get("role") == "tool"
        ]

        if not tool_messages:
            if "search_evidence" in tool_names:
                return {
                    "role": "assistant",
                    "content": "",
                    "tool_calls": [
                        {"name": "search_evidence", "arguments": {"query": last}}
                    ],
                }
            return {
                "role": "assistant",
                "content": "没有可用的检索工具，无法查询证据。",
                "tool_calls": [],
            }

        payload = tool_messages[-1].get("content")
        if isinstance(payload, str):
            try:
                payload = json.loads(payload)
            except json.JSONDecodeError:
                payload = {"error": payload}
        if not isinstance(payload, dict):
            payload = {"error": "工具返回格式不是对象"}

        if payload.get("error"):
            return {
                "role": "assistant",
                "content": (
                    f"检索工具执行失败：{payload['error']}。"
                    "本次无法获取有效证据，请检查数据来源后重试。"
                ),
                "tool_calls": [],
            }

        items = payload.get("items")
        if not isinstance(items, list):
            items = []
        if not items:
            return {
                "role": "assistant",
                "content": (
                    f"检索完成，共找到 0 条相关证据。\n"
                    f"当前材料中没有找到与「{last}」相关的经历，暂时无法判断是否具备该能力，"
                    "也不会编造结论。\n"
                    "建议补充项目经历或换一个技术关键词再查。"
                ),
                "tool_calls": [],
            }

        lines = [f"检索完成，共找到 {len(items)} 条相关证据："]
        for item in items:
            eid = item.get("evidence_id") or "无ID"
            content = item.get("content") or ""
            source = item.get("source_name")
            suffix = f"（来源：{source}）" if source else ""
            lines.append(f"- [{eid}] {content}{suffix}")
        lines.append("（确定性 Mock 模型：以上仅复述检索结果，未调用真实模型。）")
        return {"role": "assistant", "content": "\n".join(lines), "tool_calls": []}


class OpenAICompatModel:
    """可选：调用 OpenAI 兼容 chat/completions。仅在显式配置时使用。

    需要设置 AGENT_MODEL_URL / AGENT_MODEL_KEY / AGENT_MODEL_NAME。
    密钥只从环境变量读取，不写进代码、状态文件或报告。
    """

    def __init__(self) -> None:
        self.url = os.environ.get("AGENT_MODEL_URL", "")
        self.key = os.environ.get("AGENT_MODEL_KEY", "")
        self.name = os.environ.get("AGENT_MODEL_NAME", "qwen-plus")
        if not self.url:
            raise ValueError(
                "未配置 AGENT_MODEL_URL；留空则使用默认 EchoModel（--mock）。"
            )

    def complete(self, messages: list[dict], tools: list[dict]) -> dict:
        payload = {
            "model": self.name,
            "messages": to_provider_messages(messages),
            "tools": [
                {
                    "type": "function",
                    "function": {
                        "name": t["name"],
                        "description": t["description"],
                        "parameters": t["parameters"],
                    },
                }
                for t in tools
            ]
            if tools
            else None,
        }
        if payload["tools"] is None:
            payload.pop("tools")
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            self.url,
            data=body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.key}",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read())
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"模型调用失败 HTTP {exc.code}") from exc
        choice = data["choices"][0]["message"]
        calls = [
            {
                "name": item["function"]["name"],
                "arguments": json.loads(item["function"].get("arguments") or "{}"),
            }
            for item in choice.get("tool_calls") or []
        ]
        return {
            "role": "assistant",
            "content": choice.get("content") or "",
            "tool_calls": calls,
        }


def build_model(use_mock: bool) -> Model:
    return EchoModel() if use_mock else OpenAICompatModel()
