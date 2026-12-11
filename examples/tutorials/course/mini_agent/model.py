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
    """确定性教学模型：按最后一条用户消息决定是否请求工具。

    - 含「证据/Python/检索」等词 → 请求 search_evidence 工具；
    - 本轮工具结果回来后 → 直接给出带证据的回答；
    - 从不产生非法工具名，也不无限循环。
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
        has_tool_result = any(
            m.get("role") == "tool" for m in messages[last_user_index + 1 :]
        )

        if not has_tool_result and any(
            kw in last for kw in ("证据", "Python", "检索", "查", "找")
        ):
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
            "content": f"根据可用材料：{last}（这是一个确定性教学答复，不是真实模型生成）"
            if not has_tool_result
            else f"综合检索结果，回答：{last}",
            "tool_calls": [],
        }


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
