"""Controlled retrieval ablation for the offline evaluation layer (W05).

The production retriever fuses three local signals (hash "dense", sparse IDF,
literal phrase). This module reuses that exact implementation with signal
subsets so a comparison is reproducible without a second retriever.

It measures the **local Hash/lexical** ranker only. It does not measure Qwen
dense embeddings, Qdrant's sparse IDF at scale, or a cross-encoder reranker, and
its output says so. Numbers from here must never be presented as semantic-search
quality.
"""

import argparse
import hashlib
import json
import sys
from collections.abc import Sequence
from pathlib import Path

from app.core.config import get_settings
from app.retrieval.hybrid import STRATEGIES, hybrid_search
from app.retrieval.providers import embedding_fingerprint
from app.schemas.evaluation import EvaluationDataset

ABLATIONS: dict[str, tuple[str, ...]] = {
    "dense": ("dense",),
    "sparse": ("sparse",),
    "exact": ("exact",),
    "hybrid": STRATEGIES,
}

NOT_COVERED = [
    "Qwen dense embeddings",
    "Qdrant sparse IDF at scale",
    "cross-encoder / Qwen reranker",
]


def _records(case) -> list[dict]:
    """Plain dicts keep the ablation runnable without a database engine import."""
    return [
        {
            "id": item.id, "content": item.content,
            "source_type": item.source_type, "source_name": item.source_name,
        }
        for item in case.evidence
    ]


def run_ablation(
    dataset: EvaluationDataset, *, k: int | None = None,
    strategies: Sequence[str] = tuple(ABLATIONS),
) -> dict:
    """Recall@K and MRR per local ranking signal subset."""
    unknown = set(strategies) - set(ABLATIONS)
    if unknown:
        raise ValueError(f"Unknown ablation strategies: {sorted(unknown)}")
    limit = k or dataset.recall_k
    stats = {
        name: {"recall_sum": 0.0, "reciprocal_rank_sum": 0.0, "queries": 0}
        for name in strategies
    }
    for case in dataset.cases:
        records = _records(case)
        for query in case.retrieval_queries:
            relevant = set(query.relevant_evidence_ids)
            if not relevant:
                continue
            for name in strategies:
                results = hybrid_search(
                    query.query, records, limit=limit, strategies=ABLATIONS[name],
                )
                retrieved = [item["evidence_id"] for item in results]
                bucket = stats[name]
                bucket["queries"] += 1
                bucket["recall_sum"] += len(set(retrieved) & relevant) / len(relevant)
                rank = next(
                    (index for index, item in enumerate(retrieved, start=1) if item in relevant),
                    None,
                )
                bucket["reciprocal_rank_sum"] += 1 / rank if rank else 0.0
    strategies_out = {
        name: {
            "recall_at_k": round(bucket["recall_sum"] / bucket["queries"], 4)
            if bucket["queries"] else None,
            "mrr": round(bucket["reciprocal_rank_sum"] / bucket["queries"], 4)
            if bucket["queries"] else None,
            "queries": bucket["queries"],
            "signals": list(ABLATIONS[name]),
        }
        for name, bucket in stats.items()
    }
    return {
        "dataset": dataset.name,
        "evaluation_params": {
            "k": limit,
            "case_count": len(dataset.cases),
            "query_count": sum(len(case.retrieval_queries) for case in dataset.cases),
            "ranker": "local_hash_lexical",
            "retrieval_fingerprint": embedding_fingerprint(get_settings()),
        },
        "dataset_kind": "synthetic_dev_benchmark",
        "note": (
            "仓库自带的开发集是合成样本、用于防回归；分数接近上限不代表真实检索质量，"
            "也不代表 Qwen 语义向量或 CrossEncoder 的效果。"
        ),
        "not_covered": NOT_COVERED,
        "strategies": strategies_out,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Local retrieval signal ablation (not semantic quality)",
    )
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--k", type=int, default=None)
    parser.add_argument(
        "--strategies", default="dense,sparse,exact,hybrid",
        help="Comma-separated subset of: " + ", ".join(ABLATIONS),
    )
    parser.add_argument("--output", type=Path)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    dataset = EvaluationDataset.model_validate(
        json.loads(args.dataset.read_text(encoding="utf-8"))
    )
    names = tuple(item.strip() for item in args.strategies.split(",") if item.strip())
    result = {
        "status": "ok",
        "dataset_sha256": hashlib.sha256(args.dataset.read_bytes()).hexdigest(),
        **run_ablation(dataset, k=args.k, strategies=names),
    }
    rendered = json.dumps(result, ensure_ascii=False, indent=2)
    print(rendered)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(f"{rendered}\n", encoding="utf-8")
    return 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
