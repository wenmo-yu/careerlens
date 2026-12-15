# ruff: noqa: E402, I001
"""W08/RAG 示范：在固定教学集上做「查询改写」单变量对照。

只复用 mini_agent 的词法检索；不调用生产检索、不调用模型、不写生产库。
唯一实验变量是 `--mode`：baseline 用原查询，improved 先做确定性同义词改写。
其余（数据集、top_k、阈值、评分函数）完全相同，由 compare_runs.py 校验。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
BRIDGE = HERE.parent
MINI_AGENT = BRIDGE.parent / "mini_agent"
if str(MINI_AGENT) not in sys.path:
    sys.path.insert(0, str(MINI_AGENT))

from retrieval import search  # noqa: E402

CASE_DIR = HERE / "rag_query_rewrite"
DATASET = CASE_DIR / "dataset.json"
MINIMUMS = CASE_DIR / "minimums.json"

# 教学用的固定同义词表：故意包含一条过宽规则（服务→docker），
# 使对照里出现「改造后反而错」的真实失败例，而不是只展示理想提升。
ALIASES = {
    "容器": "docker",
    "部署": "docker",
    "服务": "docker",
    "智能体": "agent",
    "记忆": "状态管理",
}
_TOKEN = re.compile(r"[A-Za-z0-9\u4e00-\u9fff]+")


def rewrite_query(query: str) -> str:
    """按固定词表改写；不是语义模型，也不保证改写一定提升召回。"""
    return " ".join(ALIASES.get(token, token) for token in _TOKEN.findall(query.lower()))


def _sha256(path: Path) -> str:
    # Windows checkouts may convert LF to CRLF (core.autocrlf). Normalize line
    # endings so the recorded dataset fingerprint is stable across platforms.
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def _git_sha() -> str:
    root = BRIDGE
    while not (root / ".git").exists() and root.parent != root:
        root = root.parent
    try:
        result = subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True, timeout=15,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return "<unknown>"
    return result.stdout.strip() if result.returncode == 0 else "<unknown>"


def evaluate(mode: str) -> dict[str, Any]:
    dataset = json.loads(DATASET.read_text(encoding="utf-8"))
    minimums = json.loads(MINIMUMS.read_text(encoding="utf-8"))
    recall_k = int(dataset["recall_k"])

    evidence: list[dict[str, Any]] = []
    seen: set[str] = set()
    queries: list[dict[str, Any]] = []
    for case in dataset["cases"]:
        for item in case.get("evidence", []):
            if item["id"] not in seen:
                seen.add(item["id"])
                evidence.append(item)
        queries.extend(case.get("retrieval_queries", []))

    per_query: list[dict[str, Any]] = []
    for query in queries:
        text = rewrite_query(query["query"]) if mode == "improved" else query["query"]
        hits = search(text, evidence, top_k=recall_k)
        retrieved = [str(hit.get("evidence_id")) for hit in hits if hit.get("evidence_id")]
        expected = list(query["relevant_evidence_ids"])
        found = [item for item in expected if item in retrieved]
        per_query.append({
            "id": query.get("id", query["query"]),
            "query": query["query"],
            "evaluated_query": text,
            "expected": expected,
            "retrieved": retrieved,
            "hit": bool(found),
            "recall": round(len(found) / len(expected), 4) if expected else 0.0,
        })

    total = len(per_query)
    recall = round(sum(row["recall"] for row in per_query) / total, 4) if total else 0.0
    hits = sum(1 for row in per_query if row["hit"])
    rules_sha = hashlib.sha256(
        json.dumps(ALIASES, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()
    return {
        "dataset": dataset["name"],
        "dataset_sha256": _sha256(DATASET),
        "evaluation_params": {
            "recall_k": recall_k,
            "case_count": total,
            "minimums": minimums,
            "baseline_file": MINIMUMS.name,
        },
        "metrics": {
            "evidence_recall_at_k": recall,
            "query_hit_rate": round(hits / total, 4) if total else 0.0,
            "failure_count": total - hits,
        },
        "environment": {
            "git_sha": _git_sha(),
            "strategy": mode,
            "retriever": "mini_agent.retrieval.search (deterministic lexical)",
            "model": "none",
            "python": sys.version.split()[0],
            "rewrite_rules_sha256": rules_sha,
        },
        "per_query": per_query,
        "failures": [row for row in per_query if not row["hit"]],
        "note": "合成教学集、词法检索、非语义改写；指标不等于真实业务召回率。",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", required=True, choices=["baseline", "improved"])
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = evaluate(args.mode)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    rendered = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    args.output.write_text(rendered, encoding="utf-8")
    print(json.dumps({
        "mode": args.mode,
        "dataset_sha256": result["dataset_sha256"],
        "metrics": result["metrics"],
        "output": str(args.output),
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
