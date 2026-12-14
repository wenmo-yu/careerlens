# ruff: noqa: E402, I001
"""桥接层共用逻辑：复用 mini_agent 的 Agent Loop，加上持久化、检索与事件。

这里刻意不复制 `agent.py`：循环、工具校验和终止条件仍由 mini_agent 提供；
桥接只做四件教学应用必须做的事：

1. 从 SQLite 恢复历史，再交给同一个 Agent；
2. 把本轮新增的消息写回数据库（seq 单调）；
3. 用可替换的检索适配器（词法 / 真实 embedding）；
4. 在模型与工具边界发出事件，供 SSE 观察。
"""
from __future__ import annotations

import json
import math
import os
import sys
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any

MINI_AGENT = Path(__file__).resolve().parents[1] / "mini_agent"
if str(MINI_AGENT) not in sys.path:
    sys.path.insert(0, str(MINI_AGENT))

from agent import Agent
from model import build_model
from retrieval import DEFAULT_EVIDENCE, search as lexical_search
from store import Store
from tools import build_registry

Event = dict[str, Any]
Emitter = Callable[[Event], None]


def _noop(_: Event) -> None:
    return None


# --------------------------------------------------------------------- events
class ObservedModel:
    """在模型调用前后发事件；不改模型本身的契约。"""

    def __init__(self, inner: Any, emit: Emitter) -> None:
        self.inner = inner
        self.emit = emit

    def complete(self, messages: list[dict], tools: list[dict]) -> dict:
        self.emit({"type": "model", "messages": len(messages)})
        reply = self.inner.complete(messages, tools)
        names = [call.get("name", "") for call in reply.get("tool_calls") or []]
        self.emit({"type": "model_reply", "tool_calls": names})
        return reply


def observed_registry(registry: dict[str, Any], emit: Emitter) -> dict[str, Any]:
    """包裹工具处理器：记录开始、结果条数与错误；校验逻辑仍在原处理器里。"""
    for spec in registry.values():
        original = spec.handler
        name = spec.name

        def handler(args: dict[str, Any], _original=original, _name=name) -> dict[str, Any]:
            emit({"type": "tool_start", "tool": _name})
            try:
                result = _original(args)
            except Exception as exc:  # noqa: BLE001 - 教学层要把错误如实发出
                emit({"type": "tool_error", "tool": _name, "message": str(exc)})
                raise
            items = result.get("items") if isinstance(result, dict) else None
            emit({"type": "tool_end", "tool": _name, "items": len(items) if items else 0})
            return result

        spec.handler = handler
    return registry


# ------------------------------------------------------------------ retrieval
def cosine(left: list[float], right: list[float]) -> float:
    if not left or len(left) != len(right):
        return 0.0
    dot = sum(a * b for a, b in zip(left, right, strict=False))
    norm = math.sqrt(sum(a * a for a in left)) * math.sqrt(sum(b * b for b in right))
    return dot / norm if norm else 0.0


class RemoteEmbedder:
    """可选的真实 embedding：OpenAI 兼容 /embeddings，出错时由调用方决定降级。"""

    def __init__(
        self,
        url: str | None = None,
        key: str | None = None,
        model: str | None = None,
        timeout: float = 8.0,
    ) -> None:
        self.url = url or os.environ.get("BRIDGE_EMBEDDING_URL", "")
        self.key = key or os.environ.get("BRIDGE_EMBEDDING_KEY", "")
        self.model = model or os.environ.get("BRIDGE_EMBEDDING_MODEL", "")
        self.timeout = timeout

    def embed(self, texts: list[str]) -> list[list[float]]:
        if not self.url:
            raise RuntimeError("未配置 BRIDGE_EMBEDDING_URL")
        payload = json.dumps({"model": self.model, "input": texts}).encode()
        headers = {"Content-Type": "application/json"}
        if self.key:
            headers["Authorization"] = f"Bearer {self.key}"
        request = urllib.request.Request(self.url, data=payload, headers=headers, method="POST")
        with urllib.request.urlopen(request, timeout=self.timeout) as response:
            body = json.loads(response.read().decode())
        return [row["embedding"] for row in body.get("data", [])]


class EmbeddingRetriever:
    """小型向量检索：纯 Python 余弦，足够讲清 dense 检索，不做索引工程。"""

    def __init__(self, embedder: RemoteEmbedder, evidence: list[dict[str, Any]], limit: int = 3):
        self.embedder = embedder
        self.limit = limit
        self.texts = [item["content"] for item in evidence]
        self.vectors = embedder.embed(self.texts) if self.texts else []

    def __call__(self, query: str, evidence: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if len(evidence) != len(self.texts):
            self.texts = [item["content"] for item in evidence]
            self.vectors = self.embedder.embed(self.texts) if self.texts else []
        query_vector = self.embedder.embed([query])[0]
        scored = [
            (cosine(query_vector, vector), item)
            for vector, item in zip(self.vectors, evidence, strict=False)
        ]
        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [
            {**item, "score": round(score, 4)}
            for score, item in scored[: self.limit]
        ]


def default_retriever(evidence: list[dict[str, Any]], emit: Emitter = _noop) -> Callable:
    """默认词法；只有显式配置 embedding 且首次调用成功时才换 dense。"""
    url = os.environ.get("BRIDGE_EMBEDDING_URL", "")
    if not url:
        return lexical_search
    try:
        dense = EmbeddingRetriever(RemoteEmbedder(), evidence)
    except Exception as exc:  # noqa: BLE001 - 外部服务不可用时明确降级
        emit({"type": "retrieval_fallback", "reason": f"embedding 不可用：{exc}"})
        return lexical_search

    def search(query: str, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not items:
            return []
        try:
            return dense(query, items)
        except Exception as exc:  # noqa: BLE001
            emit({"type": "retrieval_fallback", "reason": f"embedding 调用失败：{exc}"})
            return lexical_search(query, items)

    return search


# ------------------------------------------------------------------ execution
def seed_default_evidence(store: Store) -> int:
    if store.evidence():
        return 0
    return store.seed_evidence(DEFAULT_EVIDENCE)


def load_evidence(store: Store) -> list[dict[str, Any]]:
    seed_default_evidence(store)
    return store.evidence()


def build_bridge_registry(
    evidence: list[dict[str, Any]],
    retriever: Callable | None = None,
    emit: Emitter = _noop,
) -> dict[str, Any]:
    registry = build_registry(evidence)
    if retriever is not None:
        registry["search_evidence"].handler = lambda args: {
            "items": retriever(args["query"], evidence)
        }
    return observed_registry(registry, emit)


def run_turn(
    store: Store,
    session_id: str,
    question: str,
    *,
    use_mock: bool = True,
    max_turns: int = 5,
    on_event: Emitter | None = None,
    retriever: Callable | None = None,
) -> dict[str, Any]:
    """跑一轮并把新增消息落库；历史形状与 Agent 内部 messages 完全一致。"""
    emit = on_event or _noop
    text = (question or "").strip()
    if not text:
        raise ValueError("问题不能为空")
    if len(text) > 2000:
        raise ValueError("问题不能超过 2000 字")
    if not store.has_session(session_id):
        raise KeyError(f"未知会话：{session_id}")
    if max_turns < 1 or max_turns > 10:
        raise ValueError("max_turns 必须在 1–10 之间")

    history = store.messages(session_id)
    before = len(history)
    evidence = load_evidence(store)
    emit({"type": "turn_start", "messages": before})

    registry = build_bridge_registry(
        evidence, retriever or default_retriever(evidence, emit), emit
    )
    agent = Agent(ObservedModel(build_model(use_mock), emit), registry, max_turns=max_turns)
    # 传副本：Agent 会原地 append，共享列表会让下面的切片永远为空。
    agent.history = [dict(item) for item in history]

    result = agent.ask(text)
    new_messages = result.messages[before:]
    store.append_messages(session_id, new_messages)
    payload = {
        "answer": result.answer,
        "tool_calls": result.tool_calls,
        "stopped_by": result.stopped_by,
        "turns": result.turns,
        "messages": store.messages(session_id),
    }
    emit({"type": "turn_end", "tool_calls": result.tool_calls, "stopped_by": result.stopped_by})
    return payload
