"""Bounded requirement-level evidence review (W03a).

This module answers one question for a job analysis: "the profile does not
support this requirement — does the user's own material mention it at all?"

It never changes a match status, a score or a learning plan. It only returns
candidate references that a user can inspect, and diagnostics that say whether
the check actually ran. Semantic support is deliberately left `not_reviewed`
until W04 lands a real review pass.
"""

import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.retrieval.service import search_evidence as default_search
from app.services.job_requirements import SKILL_ALIASES, normalize_skill

REVIEW_POLICY_VERSION = "requirement-review-v1"
REVIEW_METHOD = "retrieval_candidate_v1"

# Baseline statuses worth a lookup. `gap` is a user decision, `strong` is
# already supported; neither should trigger a model-free corpus search.
PENDING_STATUSES = frozenset({"unknown", "partial"})

# Hard ceiling for the excerpt stored in the report JSON.
EXCERPT_CHARS = 240

SearchFn = Callable[..., Awaitable[tuple[list[dict], dict]]]


@dataclass(frozen=True)
class ReviewBudget:
    max_requirements: int = 5
    top_k: int = 3
    max_candidates: int = 12
    timeout_seconds: float = 6.0
    # C2.1: per-requirement timeout is not a task-level budget.
    max_total_requests: int = 12
    total_timeout_seconds: float = 25.0


def budget_from_settings() -> ReviewBudget:
    settings = get_settings()
    return ReviewBudget(
        max_requirements=settings.requirement_review_max_requirements,
        top_k=settings.requirement_review_top_k,
        max_candidates=settings.requirement_review_max_candidates,
        timeout_seconds=settings.requirement_review_timeout_seconds,
        max_total_requests=max(
            settings.requirement_review_max_requirements,
            settings.requirement_review_max_candidates,
        ),
        total_timeout_seconds=max(
            10.0, min(60.0, settings.requirement_review_max_requirements
                      * settings.requirement_review_timeout_seconds),
        ),
    )


def review_enabled() -> bool:
    return get_settings().requirement_review_enabled


def build_query(requirement: dict) -> str:
    name = str(requirement.get("name") or "").strip()
    quote = " ".join(str(requirement.get("raw_quote") or "").split())
    if quote and quote.casefold() != name.casefold():
        # Keep the JD wording as context, but the skill name leads the query.
        return f"{name} {quote[:120]}".strip()[:200]
    return name[:200]


def _terms(requirement: dict) -> list[str]:
    name = str(requirement.get("name") or "").strip()
    if not name:
        return []
    aliases = SKILL_ALIASES.get(normalize_skill(name), ())
    terms = [name, *aliases]
    return [term.casefold() for term in terms if term]


def excerpt(content: str, requirement: dict) -> tuple[str, str]:
    """Return (quote, reference_check).

    A quote is only marked `exact_quote` when the normalized excerpt is a
    verbatim substring of the original content; otherwise the excerpt is
    labelled `normalized_match` and must never be presented as a verbatim
    citation. Neither state claims semantic support.
    """
    terms = _terms(requirement)
    text = " ".join(str(content or "").split())
    if not text:
        return "", "reference_only"
    segments = [part.strip() for part in _split_segments(text) if part.strip()]
    best, best_hits = "", 0
    for segment in segments:
        lowered = segment.casefold()
        hits = sum(lowered.count(term) for term in terms)
        if hits > best_hits:
            best, best_hits = segment, hits
    if not best:
        return "", "reference_only"
    excerpt_text = best[:EXCERPT_CHARS]
    check = "exact_quote" if best in str(content or "") else "normalized_match"
    return excerpt_text, check


def _split_segments(text: str) -> list[str]:
    out: list[str] = []
    current: list[str] = []
    for char in text:
        current.append(char)
        if char in "。！？；!?;":
            out.append("".join(current))
            current = []
    if current:
        out.append("".join(current))
    return out


def _candidate(result: dict, requirement: dict) -> dict | None:
    evidence_id = result.get("evidence_id") or result.get("id")
    if not isinstance(evidence_id, str) or not evidence_id:
        return None
    quote, check = excerpt(result.get("content") or "", requirement)
    return {
        "evidence_id": evidence_id,
        "source_name": str(result.get("source_name") or "")[:200],
        "quote": quote,
        "reference_check": check,
        "semantic_review": "not_reviewed",
        "review_method": REVIEW_METHOD,
        "confirmation": "unconfirmed",
    }


def pending_requirements(
    requirements: list[dict], matches: list[dict], confirmed_gaps: frozenset[str],
) -> list[dict]:
    by_id = {row.get("id"): row for row in matches if row.get("id")}
    pending: list[dict] = []
    seen: set[str] = set()
    for requirement in requirements:
        if requirement.get("category", "skill") != "skill":
            continue
        name = str(requirement.get("name") or "").strip()
        if not name or name.casefold() in confirmed_gaps:
            continue
        row = by_id.get(requirement.get("id"))
        if row is None or row.get("status") not in PENDING_STATUSES:
            continue
        key = str(requirement.get("id") or name)
        if key in seen:
            continue
        seen.add(key)
        pending.append({**requirement, "baseline_status": row.get("status")})
    return pending


def prioritized_pending(pending: list[dict]) -> list[dict]:
    """C2.1: required/unknown first, then stable by original order and id."""
    return [
        row for _, row in sorted(
            enumerate(pending),
            key=lambda item: (
                0 if item[1].get("priority") == "required" else 1,
                0 if item[1].get("baseline_status") == "unknown" else 1,
                item[0],
                str(item[1].get("id") or item[1].get("name") or ""),
            ),
        )
    ]


async def review_requirements(
    session: AsyncSession,
    user_id: str,
    *,
    requirements: list[dict],
    matches: list[dict],
    confirmed_gaps: frozenset[str] = frozenset(),
    enabled: bool | None = None,
    budget: ReviewBudget | None = None,
    search: SearchFn | None = None,
) -> tuple[list[dict], dict]:
    budget = budget or budget_from_settings()
    if enabled is None:
        enabled = review_enabled()
    if not enabled:
        return [], {
            "status": "not_checked",
            "reason": "disabled",
            "policy_version": REVIEW_POLICY_VERSION,
        }

    pending = prioritized_pending(pending_requirements(
        requirements, matches, confirmed_gaps,
    ))
    if not pending:
        return [], {
            "status": "not_checked",
            "reason": "no_pending_requirements",
            "policy_version": REVIEW_POLICY_VERSION,
        }

    search = search or default_search
    selected = pending[: max(0, budget.max_requirements)]
    reviews: list[dict] = []
    total_candidates = 0
    degraded = 0
    truncated = len(pending) > len(selected)
    unchecked: list[dict] = [
        {
            "requirement_id": row.get("id"), "requirement_name": row.get("name"),
            "reason": "budget_exhausted",
        }
        for row in pending[len(selected):]
    ]
    if not selected:
        return [], {
            "status": "not_checked",
            "reason": "budget_exhausted",
            "policy_version": REVIEW_POLICY_VERSION,
            "requirements_pending": len(pending),
            "requirements_checked": 0,
            "requirements_unchecked": len(pending),
            "unchecked": unchecked,
            "degraded_requirements": 0,
            "candidates": 0,
            "truncated": bool(pending),
            "partial_coverage": bool(pending),
        }

    deadline = time.perf_counter() + budget.total_timeout_seconds
    requests_made = 0
    for requirement in selected:
        query = build_query(requirement)
        entry = {
            "requirement_id": requirement.get("id"),
            "requirement_name": requirement.get("name"),
            "priority": requirement.get("priority"),
            "baseline_status": requirement["baseline_status"],
            "review_status": "not_checked",
            "candidates": [],
            "diagnostics": {},
        }
        if not query:
            entry["diagnostics"] = {"reason": "empty_query"}
            unchecked.append({
                "requirement_id": entry["requirement_id"],
                "requirement_name": entry["requirement_name"], "reason": "empty_query",
            })
            reviews.append(entry)
            continue
        remaining_candidate_budget = budget.max_candidates - total_candidates
        if remaining_candidate_budget <= 0:
            entry["diagnostics"] = {"reason": "candidate_budget_exhausted"}
            unchecked.append({
                "requirement_id": entry["requirement_id"],
                "requirement_name": entry["requirement_name"],
                "reason": "candidate_budget_exhausted",
            })
            truncated = True
            reviews.append(entry)
            continue
        remaining_seconds = deadline - time.perf_counter()
        if requests_made >= budget.max_total_requests or remaining_seconds <= 0:
            reason = (
                "request_budget_exhausted" if requests_made >= budget.max_total_requests
                else "global_budget_exhausted"
            )
            entry["diagnostics"] = {"reason": reason}
            unchecked.append({
                "requirement_id": entry["requirement_id"],
                "requirement_name": entry["requirement_name"],
                "reason": reason,
            })
            truncated = True
            reviews.append(entry)
            continue
        requests_made += 1
        timeout_seconds = min(budget.timeout_seconds, remaining_seconds)
        global_deadline_binds = remaining_seconds <= budget.timeout_seconds
        try:
            results, diagnostics = await asyncio.wait_for(
                search(
                    user_id=user_id, query=query, session=session, limit=budget.top_k,
                ),
                timeout=timeout_seconds,
            )
        except Exception as exc:  # timeout, retrieval outage, provider failure
            degraded += 1
            if global_deadline_binds and isinstance(exc, TimeoutError):
                # A timeout rounded to the event loop's tick can return before the
                # wall-clock deadline; do not let another request slip into that tick.
                deadline = time.perf_counter()
            entry["review_status"] = "degraded"
            entry["diagnostics"] = {"reason": type(exc).__name__, "candidate_count": 0}
            unchecked.append({
                "requirement_id": entry["requirement_id"],
                "requirement_name": entry["requirement_name"],
                "reason": type(exc).__name__,
            })
            reviews.append(entry)
            continue

        candidates: list[dict] = []
        seen_ids: set[str] = set()
        candidate_budget_exhausted = False
        for result in results:
            if total_candidates >= budget.max_candidates:
                truncated = True
                candidate_budget_exhausted = True
                break
            candidate = _candidate(result, requirement)
            if candidate is None or candidate["evidence_id"] in seen_ids:
                continue
            seen_ids.add(candidate["evidence_id"])
            candidates.append(candidate)
            total_candidates += 1

        entry["candidates"] = candidates
        if candidate_budget_exhausted:
            entry["review_status"] = "candidates_found" if candidates else "not_checked"
            if not candidates:
                unchecked.append({
                    "requirement_id": entry["requirement_id"],
                    "requirement_name": entry["requirement_name"],
                    "reason": "candidate_budget_exhausted",
                })
        else:
            entry["review_status"] = "candidates_found" if candidates else "no_candidate"
        entry["diagnostics"] = {
            "reason": "candidate_budget_exhausted" if candidate_budget_exhausted else
                (diagnostics or {}).get("reason") or (diagnostics or {}).get("fallback"),
            "backend": (diagnostics or {}).get("backend"),
            "candidate_count": len(candidates),
            "retrieved_count": len(results),
        }
        reviews.append(entry)

    found = sum(entry["review_status"] == "candidates_found" for entry in reviews)
    completed = sum(
        entry["review_status"] in {"candidates_found", "no_candidate"} for entry in reviews
    )
    partial = truncated or degraded or completed < len(pending)
    if degraded:
        status, reason = "degraded", "partial_coverage"
    elif requests_made == 0 or completed == 0:
        status, reason = "not_checked", "budget_exhausted"
    elif found:
        status, reason = "candidates_found", "partial_coverage" if partial else None
    else:
        status, reason = "no_candidate", None
    return reviews, {
        "status": status,
        "reason": reason,
        "policy_version": REVIEW_POLICY_VERSION,
        "requirements_pending": len(pending),
        "requirements_attempted": requests_made,
        "requirements_checked": completed,
        "requirements_unchecked": len(unchecked),
        "unchecked": unchecked[:20],
        "degraded_requirements": degraded,
        "candidates": total_candidates,
        "truncated": truncated,
        "partial_coverage": partial,
    }


def candidate_evidence_ids(reviews: list[dict]) -> set[str]:
    ids: set[str] = set()
    for review in reviews or []:
        for candidate in review.get("candidates") or []:
            evidence_id: Any = candidate.get("evidence_id")
            if isinstance(evidence_id, str) and evidence_id:
                ids.add(evidence_id)
    return ids
