"""W04a: deterministic citation review — verbatim spans, never semantic claims."""

import pytest

from app.services.citations import (
    POLICY_VERSION,
    REVIEW_METHOD,
    claim_record,
    quote_span,
    supported_references,
    validated_citations,
)

ORIGINAL = "2025 年实习：负责 Docker 部署与发布脚本。"
TEXT = "我用 Docker 部署过内部服务：「负责 Docker 部署」[Evidence: E1]"


def test_quote_is_located_in_the_original_with_raw_offsets():
    references = supported_references(TEXT, {"E1": ORIGINAL})
    [reference] = references
    assert reference["reference_check"] == "exact_quote"
    assert reference["support"] == "exact_quote"
    ref = reference["evidence_refs"][0]
    assert ORIGINAL[ref["start"]:ref["end"]] == ref["quote"] == "负责 Docker 部署"


def test_reference_is_reviewed_independent_of_support():
    [reference] = supported_references(TEXT, {"E1": ORIGINAL})
    # The quote exists; nothing claims it supports the sentence.
    assert reference["semantic_review"] == "not_reviewed"
    assert reference["confirmation"] == "unconfirmed"
    assert reference["review_method"] == REVIEW_METHOD
    assert reference["policy_version"] == POLICY_VERSION
    assert reference["claim_id"]


def test_fabricated_quote_degrades_to_reference_only():
    [reference] = supported_references(
        "我用 Kubernetes 做过生产运维：「负责 Kubernetes 集群」[Evidence: E1]",
        {"E1": ORIGINAL},
    )
    assert reference["reference_check"] == "reference_only"
    assert reference["quote"] == ""
    assert reference["evidence_refs"][0]["quote"] == ""
    assert "start" not in reference["evidence_refs"][0]


def test_whitespace_difference_keeps_reference_but_drops_offsets():
    [reference] = supported_references(
        "部署过内部服务：「负责 Docker   部署」[Evidence: E1]", {"E1": ORIGINAL},
    )
    assert reference["reference_check"] == "exact_quote"
    # A normalised match is not a verbatim span, so no offsets are invented.
    assert "start" not in reference["evidence_refs"][0]


def test_citation_without_quote_is_reference_only():
    [reference] = supported_references("看过这份材料 [Evidence: E1]", {"E1": ORIGINAL})
    assert reference["reference_check"] == "reference_only"
    assert reference["claim"]


def test_unknown_evidence_id_is_rejected():
    with pytest.raises(ValueError):
        supported_references("答案 [Evidence: missing]", {"E1": ORIGINAL})
    with pytest.raises(ValueError):
        validated_citations(["答案 [Evidence: missing]"], [], {"E1"})


def test_claim_id_is_stable_and_distinct():
    first = claim_record(claim="a", evidence_id="E1", excerpt="负责 Docker 部署", original=ORIGINAL)
    again = claim_record(claim="a", evidence_id="E1", excerpt="负责 Docker 部署", original=ORIGINAL)
    other = claim_record(claim="b", evidence_id="E1", excerpt="负责 Docker 部署", original=ORIGINAL)
    assert first["claim_id"] == again["claim_id"] != other["claim_id"]


def test_long_quote_is_truncated_without_a_span():
    long_original = "前缀" + "很长的原文" * 120
    quote = "很长的原文" * 120
    reference = claim_record(
        claim="长引文", evidence_id="E1", excerpt=quote, original=long_original,
    )
    assert len(reference["quote"]) == 500
    assert reference["reference_check"] == "exact_quote"
    assert "start" not in reference["evidence_refs"][0]


def test_quote_span_requires_verbatim_text():
    start = ORIGINAL.index("Docker")
    assert quote_span(ORIGINAL, "Docker") == (start, start + 6)
    assert quote_span(ORIGINAL, "Docker   部署") is None
    assert quote_span("", "x") is None
    assert quote_span(ORIGINAL, "") is None


def test_exact_quote_never_becomes_semantic_support():
    [reference] = supported_references(TEXT, {"E1": ORIGINAL})
    assert reference["reference_check"] == "exact_quote"
    assert reference["claim_type"] == "fact"
    assert reference["requires_evidence"] is True
    assert reference["semantic_review"] == "not_reviewed"
    assert reference["support"] == "exact_quote"  # historical key, not semantic support


def test_advice_and_plan_claims_are_not_forced_into_fact_review():
    advice = claim_record(
        claim="建议先学习 Docker", evidence_id="E1",
        excerpt="负责 Docker 部署", original=ORIGINAL,
    )
    assert advice["claim_type"] == "advice"
    assert advice["requires_evidence"] is False
    assert advice["semantic_review"] == "not_applicable"
    plan = claim_record(
        claim="我计划下周部署服务", evidence_id="E1",
        excerpt="负责 Docker 部署", original=ORIGINAL,
    )
    assert plan["claim_type"] == "plan_goal"
