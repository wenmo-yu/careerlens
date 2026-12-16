"""Validate model-authored Evidence references before showing them to users.

`validated_citations` answers "is this id allowed". `supported_references` goes
one step further: it checks that a quoted excerpt still exists in the original
and records where. Neither decides whether the quote *supports* the claim —
that stays `not_reviewed` until a real review pass runs (ADR 0034).
"""

import hashlib
import re

_INLINE_CITATION = re.compile(r"\[Evidence:\s*([^\]\n]+)\]")
_QUOTE = re.compile(r"「([^」\n]+)」\s*$")

# Version of the reference-review contract stored with every citation record.
POLICY_VERSION = "claim-review-v1"
# Deterministic quote lookup. A model-based reviewer uses its own method id.
REVIEW_METHOD = "deterministic_quote_v1"
MAX_QUOTE_CHARS = 500


def validated_citations(
    texts: list[str], requested_ids: list[str], allowed_ids: set[str]
) -> list[str]:
    """Return allowed IDs in first-seen order, rejecting fabricated inline references."""
    inline_ids = [
        match.group(1).strip() for value in texts for match in _INLINE_CITATION.finditer(value)
    ]
    if any(evidence_id not in allowed_ids for evidence_id in inline_ids):
        raise ValueError("Model answer contains an unknown Evidence citation")
    return list(
        dict.fromkeys(
            evidence_id
            for evidence_id in [*inline_ids, *requested_ids]
            if evidence_id in allowed_ids
        )
    )


def quote_span(content: str, quote: str) -> tuple[int, int] | None:
    """Raw offsets of `quote` inside `content`, or None when it is not verbatim.

    Offsets always index the stored original, so a reader can highlight exact
    characters. A whitespace-normalised match deliberately returns None instead
    of a guessed position.
    """
    if not content or not quote:
        return None
    start = content.find(quote)
    if start < 0:
        return None
    return start, start + len(quote)


def classify_claim(claim: str) -> str:
    """C3: only factual claims are candidates for evidence verification."""
    text = str(claim or "").strip()
    if not text:
        return "fact"
    if any(text.startswith(prefix) for prefix in ("建议", "可以", "应当", "推荐", "考虑")):
        return "advice"
    if "计划" in text or "打算" in text or "目标是" in text:
        return "plan_goal"
    if "本人自述" in text or "自评" in text:
        return "self_report"
    return "fact"


def claim_id(claim: str, evidence_id: str, quote: str) -> str:
    digest = hashlib.sha256(f"{claim}|{evidence_id}|{quote}".encode()).hexdigest()
    return digest[:16]


def claim_record(*, claim: str, evidence_id: str, excerpt: str, original: str) -> dict:
    """Build one verified reference record.

    Two independent facts are recorded: whether the excerpt is verbatim
    (`reference_check`), and whether it supports the claim (`semantic_review`,
    always `not_reviewed` here). User confirmation starts `unconfirmed`.
    """
    verified = bool(excerpt and " ".join(excerpt.split()) in " ".join(original.split()))
    quote = excerpt[:MAX_QUOTE_CHARS] if verified else ""
    span = (
        quote_span(original, excerpt)
        if verified and len(excerpt) <= MAX_QUOTE_CHARS
        else None
    )
    reference: dict = {"evidence_id": evidence_id, "quote": quote}
    if span is not None:
        reference["start"], reference["end"] = span
    claim_type = classify_claim(claim)
    return {
        "claim_id": claim_id(claim, evidence_id, quote),
        "claim": claim[:500],
        "claim_type": claim_type,
        "requires_evidence": claim_type == "fact",
        "evidence_id": evidence_id,
        "quote": quote,
        # `support` is the historical key; it never meant semantic support.
        "support": "exact_quote" if verified else "reference_only",
        "reference_check": "exact_quote" if verified else "reference_only",
        "evidence_refs": [reference],
        "semantic_review": "not_reviewed" if claim_type == "fact" else "not_applicable",
        "review_reason": (
            "引用只回答定位与原文存在，不证明语义支持"
            if claim_type == "fact" else "非事实主张，不强制证据核实"
        ),
        "review_method": REVIEW_METHOD,
        "confirmation": "unconfirmed",
        "policy_version": POLICY_VERSION,
    }


def supported_references(text: str, originals: dict[str, str]) -> list[dict]:
    """Check quotation text independently of whether it supports the claim."""
    validated_citations([text], [], set(originals))
    references = []
    for line in text.splitlines():
        for match in _INLINE_CITATION.finditer(line):
            evidence_id = match.group(1).strip()
            quote = _QUOTE.search(line[:match.start()])
            excerpt = quote.group(1) if quote else ""
            claim = " ".join(line[:match.start()].split())
            references.append(
                claim_record(
                    claim=claim, evidence_id=evidence_id,
                    excerpt=excerpt, original=originals[evidence_id],
                )
            )
    return references
