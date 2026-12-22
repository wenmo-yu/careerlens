"""最小 Agent Loop：模型 → 工具 → 结果回灌 → 再模型，直到无工具调用或到上限。

这是 Level 2 的核心。它演示五个问题（对应审查建议）：
- 为什么需要循环：一次模型调用可能不够，要先取证据再回答；
- 工具参数从哪来：模型按 schema 给，registry 校验；
- 工具结果如何回灌：作为 role=tool 消息追加进 messages；
- 会话历史怎么组织：messages 列表按 user/assistant/tool 顺序累积；
- 循环如何终止：模型不再请求工具，或达到 max_turns；
- 异常/非法工具调用：ToolRejected 变成 role=tool 的错误结果回灌，让模型可纠正。
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from model import Model

from tools import ToolRejected, call, definitions


@dataclass
class TurnResult:
    answer: str
    messages: list[dict[str, Any]] = field(default_factory=list)
    tool_calls: list[str] = field(default_factory=list)
    turns: int = 0
    stopped_by: str = "no_tool_call"  # or max_turns


class Agent:
    def __init__(self, model: Model, registry: dict[str, Any], max_turns: int = 5) -> None:
        if max_turns < 1:
            raise ValueError("max_turns 必须 >= 1")
        self.model = model
        self.registry = registry
        self.max_turns = max_turns
        self.history: list[dict[str, Any]] = []

    def ask(self, question: str) -> TurnResult:
        if not question or not question.strip():
            raise ValueError("问题不能为空")
        self.history.append({"role": "user", "content": question})
        tools = definitions(self.registry)
        used: list[str] = []
        stopped = "no_tool_call"
        rounds = 0

        for _ in range(self.max_turns):
            rounds += 1
            reply = self.model.complete(self.history, tools)
            calls = reply.get("tool_calls") or []
            self.history.append(
                {"role": "assistant", "content": reply.get("content", ""), "tool_calls": calls}
            )
            if not calls:
                answer = reply.get("content") or "（模型没有给出答复）"
                return TurnResult(answer, list(self.history), used, rounds, stopped)

            for tool_call in calls:
                name = tool_call.get("name", "")
                arguments = tool_call.get("arguments") or {}
                used.append(name)
                try:
                    payload = call(self.registry, name, arguments)
                    self.history.append(
                        {"role": "tool", "name": name, "content": payload}
                    )
                except ToolRejected as exc:
                    # 把错误回灌，而不是让整个会话崩掉——模型可据此纠正下一次调用。
                    self.history.append(
                        {"role": "tool", "name": name, "content": {"error": str(exc)}}
                    )
            stopped = "tool_round"
        else:
            stopped = "max_turns"

        last = next(
            (m for m in reversed(self.history) if m.get("role") == "assistant"
             and m.get("content")),
            {},
        )
        return TurnResult(
            last.get("content") or "（达到最大轮数，未产出最终答复）",
            list(self.history),
            used,
            rounds,
            stopped,
        )
