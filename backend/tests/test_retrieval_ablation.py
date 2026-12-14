"""W05: local signal ablation stays reproducible and does not claim semantics."""

import json
from pathlib import Path

import pytest

from app.evaluation.retrieval_ablation import ABLATIONS, run_ablation
from app.retrieval.hybrid import hybrid_search
from app.schemas.evaluation import EvaluationDataset

DATASET = Path(__file__).resolve().parent.parent / "app/evaluation/sample_dataset.json"


def _dataset() -> EvaluationDataset:
    return EvaluationDataset.model_validate(json.loads(DATASET.read_text(encoding="utf-8")))


def test_ablation_reports_every_strategy_with_bounded_metrics():
    result = run_ablation(_dataset())
    assert set(result["strategies"]) == set(ABLATIONS)
    for name, row in result["strategies"].items():
        assert row["signals"] == list(ABLATIONS[name])
        assert row["queries"] == result["evaluation_params"]["query_count"]
        assert 0.0 <= row["recall_at_k"] <= 1.0
        assert 0.0 <= row["mrr"] <= 1.0


def test_ablation_can_restrict_signals_and_says_what_it_does_not_cover():
    result = run_ablation(_dataset(), strategies=("dense", "hybrid"))
    assert set(result["strategies"]) == {"dense", "hybrid"}
    assert result["dataset_kind"] == "synthetic_dev_benchmark"
    assert "Qwen dense embeddings" in result["not_covered"]
    assert "不代表真实检索质量" in result["note"]


def test_unknown_ablation_name_is_rejected():
    with pytest.raises(ValueError):
        run_ablation(_dataset(), strategies=("dense", "magic"))


def test_hybrid_search_defaults_are_unchanged_and_strategies_validated():
    records = [{"id": "a", "content": "Python 服务", "source_type": "t", "source_name": "n"}]
    assert [row["evidence_id"] for row in hybrid_search("Python", records)] == ["a"]
    assert hybrid_search("Python", records, strategies=("exact",))[0]["evidence_id"] == "a"
    with pytest.raises(ValueError):
        hybrid_search("Python", records, strategies=("nope",))
    with pytest.raises(ValueError):
        hybrid_search("Python", records, strategies=())
