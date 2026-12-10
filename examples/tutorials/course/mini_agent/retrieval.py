"""最小检索：词面匹配 + Evidence ID，够讲清 RAG 的输入输出契约。

真实项目用 Dense+Sparse+RRF+引用校验；这里只用标准库做词面召回，
目的是让学习者看清"检索 = 按问题从证据里挑相关的几条，每条带 ID"。
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

# 自带夹具：空白环境也能跑。与教程 26 课的种子数据同源。
DEFAULT_EVIDENCE = [
    {
        "evidence_id": "ev-py-001",
        "content": "我熟悉 Python，做过 LangGraph 状态管理与证据检索的练习。",
        "source_name": "自述-技术栈",
    },
    {
        "evidence_id": "ev-doc-002",
        "content": "了解 Docker 基础命令，用容器跑过本地服务。",
        "source_name": "自述-部署",
    },
]

_TOKEN = re.compile(r"[A-Za-z0-9\u4e00-\u9fff]+")


def load_evidence(state_dir: Path | None = None) -> list[dict[str, Any]]:
    """优先读课程产物 evidence_dedup.json / evidence.json；没有则用自带夹具。

    这正是 Level 1 → Level 2 的衔接：学过 06–08 课的人可以直接接上自己的 state。
    """
    if state_dir:
        for name in ("evidence_dedup", "evidence"):
            target = state_dir / f"{name}.json"
            if not target.exists():
                continue
            raw = json_loads(target.read_text(encoding="utf-8"))
            items = _extract_items(raw)
            if items:
                return items
    return [dict(item) for item in DEFAULT_EVIDENCE]


def _extract_items(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, list):
        return [x for x in raw if isinstance(x, dict) and x.get("content")]
    if isinstance(raw, dict):
        for key in ("items", "evidence", "records"):
            value = raw.get(key)
            if isinstance(value, list):
                return [x for x in value if isinstance(x, dict) and x.get("content")]
    return []


def json_loads(text: str) -> Any:
    import json

    return json.loads(text)


def search(query: str, evidence: list[dict[str, Any]], top_k: int = 3) -> list[dict[str, Any]]:
    """按词面重合度召回，返回带 evidence_id 的条目；无命中返回空列表。"""
    q_tokens = set(_TOKEN.findall(query.lower()))
    if not q_tokens:
        return []
    scored = []
    for item in evidence:
        content = item.get("content") or ""
        c_tokens = set(_TOKEN.findall(content.lower()))
        overlap = q_tokens & c_tokens
        if overlap:
            scored.append((len(overlap) / max(len(q_tokens), 1), item))
    scored.sort(key=lambda pair: -pair[0])
    return [
        {
            "evidence_id": item.get("evidence_id") or item.get("id"),
            "content": item.get("content"),
            "source_name": item.get("source_name"),
            "score": round(score, 3),
        }
        for score, item in scored[:top_k]
    ]
