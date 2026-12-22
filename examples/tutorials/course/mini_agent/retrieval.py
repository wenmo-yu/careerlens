"""最小检索：词面匹配 + Evidence ID，够讲清 RAG 的输入输出契约。

真实项目用 Dense+Sparse+RRF+引用校验；这里只用标准库做词面召回：

- 英文/数字按词切分并小写，常见技术别名归一（如 python3 → python）；
- 中文按相邻两字（bigram）切分，去掉「一下 / 哪些」这类提问虚词；
- 命中依据是问题与证据正文共有的词，分数 = 命中权重 / 问题总权重；
- 无命中返回空列表；每条命中都带 evidence_id。

这样连写的「查一下Python证据」、口语化的「我做过哪些Docker项目」也能召回，
同时保留简单词面检索作为教学基线，方便你对照后续的向量与混合检索。

`load_evidence` 还负责 Level 1 → Level 2 的衔接：读 06–08 课写进 state/ 的
证据产物（evidence.json / evidence_dedup.json / blocks.json），读不到就明确报错，
不会悄悄换成内置示例。
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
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

# 英文技术别名：只做很小一组，覆盖课程与常见提问写法。
_ALIASES = {
    "python3": "python",
    "py": "python",
    "js": "javascript",
    "ts": "typescript",
    "nodejs": "node",
    "k8s": "kubernetes",
    "postgres": "postgresql",
    "golang": "go",
}

# 提问里的虚词与元词：只在问题侧过滤，避免「查一下…证据」这类词造成误命中。
_STOP_TOKENS = frozenset(
    {
        "一下", "查一", "查询", "哪些", "什么", "怎么", "是否", "可以", "帮我", "请问",
        "我的", "我有", "我会", "我们", "你们", "这个", "那个", "做过", "证据", "检索",
    }
)

_EN = re.compile(r"[A-Za-z][A-Za-z0-9+#]*")
_ZH = re.compile(r"[\u4e00-\u9fff]+")

# 课程 state 文件的读取优先级；blocks 是第 08 课的文档证据块（只存预览）。
_STATE_FILES = (
    ("evidence_dedup", "第 07 课去重验证结果"),
    ("evidence", "第 06 课证据"),
    ("blocks", "第 08 课文档证据块"),
)


class EvidenceLoadError(RuntimeError):
    """显式指定 --state-dir，但目录或产物无法读出可用证据。"""


@dataclass(frozen=True)
class EvidenceSource:
    """检索材料及其来源；main.py 用它打印「证据从哪来」。"""

    items: list[dict[str, Any]]
    label: str
    path: Path | None = None
    notes: list[str] = field(default_factory=list)


def _raw_tokens(text: str) -> dict[str, int]:
    """返回 {token: 权重}：英文/技术词 2，中文 bigram 1。"""
    tokens: dict[str, int] = {}
    for word in _EN.findall(text):
        token = word.lower()
        token = _ALIASES.get(token, token)
        if len(token) < 2:
            continue
        tokens[token] = 2
    for run in _ZH.findall(text):
        if len(run) == 1:
            continue
        for index in range(len(run) - 1):
            tokens.setdefault(run[index : index + 2], 1)
    return tokens


def _query_tokens(query: str) -> dict[str, int]:
    raw = _raw_tokens(query)
    filtered = {token: weight for token, weight in raw.items() if token not in _STOP_TOKENS}
    # 整句都是虚词（如「查一下证据」）时保留原词，避免把有效查询清空。
    return filtered or raw


def load_evidence_source(state_dir: Path | None = None) -> EvidenceSource:
    """读取证据材料，并说明来源。

    - 不传 state_dir：用内置示例证据（空白环境可跑）。
    - 传了 state_dir：只读该目录下的课程产物；目录不存在、为空或只有去重元数据
      都抛 EvidenceLoadError，提示先跑对应课程，绝不静默替换成内置示例。
    """
    if state_dir is None:
        return EvidenceSource(
            items=[dict(item) for item in DEFAULT_EVIDENCE],
            label="内置示例证据",
        )
    directory = Path(state_dir)
    if not directory.exists():
        raise EvidenceLoadError(
            f"state 目录不存在：{directory}。请先按第 06 课写入 evidence.json，"
            "或不传 --state-dir 使用内置示例。"
        )
    if not directory.is_dir():
        raise EvidenceLoadError(f"--state-dir 需要目录，实际是文件：{directory}")

    skipped: list[str] = []
    for name, desc in _STATE_FILES:
        target = directory / f"{name}.json"
        if not target.exists():
            continue
        try:
            raw = json.loads(target.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise EvidenceLoadError(f"读取 {target} 失败：{exc}") from exc
        items = _normalize_items(_extract_items(raw))
        if items:
            return EvidenceSource(
                items=items,
                label=f"{desc}（{target.name}）",
                path=target,
                notes=skipped,
            )
        skipped.append(f"{target.name}（{_empty_reason(raw)}）")

    detail = "；".join(skipped) if skipped else "目录里没有 evidence.json / blocks.json"
    raise EvidenceLoadError(
        f"在 {directory} 没找到可用证据：{detail}。"
        "请先跑第 06–08 课生成产物，或不传 --state-dir 使用内置示例。"
    )


def load_evidence(state_dir: Path | None = None) -> list[dict[str, Any]]:
    """只要证据列表时的便捷入口；来源信息见 load_evidence_source。"""
    return load_evidence_source(state_dir).items


def _extract_items(raw: Any) -> list[dict[str, Any]]:
    """兼容四种课程产物形态：证据列表、带 items/evidence/records 的对象、
    第 06 课的单条证据对象，以及第 08 课 blocks.json。"""
    if isinstance(raw, list):
        return [item for item in raw if _content(item)]
    if isinstance(raw, dict):
        for key in ("items", "evidence", "records", "blocks"):
            value = raw.get(key)
            if isinstance(value, list):
                return [item for item in value if isinstance(item, dict) and _content(item)]
        # 第 06 课写入的是单条证据对象：{evidence_id, content, source_type, count}
        if (raw.get("evidence_id") or raw.get("id")) and _content(raw):
            return [raw]
    return []


def _content(item: Any) -> str:
    """正文优先；blocks.json 只有 content_preview，也接受为预览材料。"""
    if not isinstance(item, dict):
        return ""
    for key in ("content", "content_preview"):
        value = item.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return ""


def _normalize_items(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    for index, item in enumerate(items):
        content = _content(item)
        if not content:
            continue
        entry: dict[str, Any] = {
            "evidence_id": item.get("evidence_id") or item.get("id") or f"ev-local-{index + 1}",
            "content": content,
            "source_name": item.get("source_name") or "课程产物",
        }
        if "chunk_index" in item:
            entry["chunk_index"] = item["chunk_index"]
        if isinstance(item.get("content_preview"), str) and not item.get("content"):
            entry["preview_only"] = True
        normalized.append(entry)
    return normalized


def _empty_reason(raw: Any) -> str:
    if isinstance(raw, dict) and (raw.get("verified") is not None or "dedup_key" in raw):
        return "去重验证结果，不含证据正文"
    return "没有可检索的证据正文"


def search(query: str, evidence: list[dict[str, Any]], top_k: int = 3) -> list[dict[str, Any]]:
    """按词面重合度召回，返回带 evidence_id 的条目；无命中返回空列表。"""
    if top_k < 1:
        return []
    q_tokens = _query_tokens(query)
    if not q_tokens:
        return []
    total_weight = sum(q_tokens.values())
    scored = []
    for item in evidence:
        content = item.get("content") or item.get("content_preview") or ""
        c_tokens = _raw_tokens(str(content))
        overlap = q_tokens.keys() & c_tokens.keys()
        if overlap:
            matched_weight = sum(q_tokens[token] for token in overlap)
            scored.append((matched_weight / total_weight, item))
    scored.sort(key=lambda pair: -pair[0])
    return [
        {
            "evidence_id": item.get("evidence_id") or item.get("id"),
            "content": item.get("content") or item.get("content_preview"),
            "source_name": item.get("source_name"),
            "score": round(score, 3),
        }
        for score, item in scored[:top_k]
    ]
