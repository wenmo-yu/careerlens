import hashlib
import json
import re

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.evidence import Evidence
from app.models.job_analysis import JobAnalysis
from app.models.learning import SavedJob
from app.models.profile import ProfileItem
from app.retrieval.providers import embedding_fingerprint
from app.runtime.store import DELETION, check_write_scope, read_scope
from app.schemas.job import JobSelfAssessment, MatchCoverage
from app.services.job_requirements import (
    extract_requirements_with_fallback,
    normalize_skill,
)
from app.services.learning_path import build_learning_path
from app.services.profile import read_profile
from app.services.profile_state import read_build_status
from app.services.requirement_review import (
    REVIEW_POLICY_VERSION,
    candidate_evidence_ids,
    review_requirements,
)

MATCH_METHOD = "weighted_requirements_v4"
# Report structure version, not the scoring version. 1 = before requirement-level review.
ANALYSIS_SCHEMA_VERSION = 2
STATUS_ORDER = {"gap": 0, "unknown": 1, "partial": 2, "strong": 3}
# Inputs that can change the deterministic match result. Retrieval config and
# review policy are recorded in the snapshot for comparability, but they do not
# invalidate a score (ADR 0034).
FRESHNESS_INPUT_KEYS = (
    "jd_digest",
    "evidence_revision",
    "profile_revision",
    "built_from_evidence_revision",
    "self_assessment_digest",
)


def classify_match(level: int, evidence_ids: list[str], minimum_level: int = 3) -> str:
    if not evidence_ids:
        return "unknown"
    return "strong" if level >= minimum_level else "partial"


def supported_skills(
    profile: list[ProfileItem], valid_ids: set[str],
) -> dict[str, tuple[ProfileItem, list[str]]]:
    skills: dict[str, tuple[ProfileItem, list[str]]] = {}
    for item in profile:
        if item.category != "skill" or (
            isinstance(item.details, dict)
            and item.details.get("strength_method") == "unreviewed_quote_candidate_v1"
            and item.details.get("source") != "confirmed_user_update"
        ):
            continue
        name = normalize_skill(item.name).casefold()
        evidence_ids = sorted(set(item.evidence_ids) & valid_ids)
        previous = skills.get(name)
        if evidence_ids and (
            previous is None
            or (item.level, item.confidence) > (previous[0].level, previous[0].confidence)
        ):
            skills[name] = item, evidence_ids
    return skills


def match_requirements(
    requirements: list[dict], profile: list[ProfileItem], valid_ids: set[str],
    confirmed_gaps: frozenset[str] = frozenset(),
) -> tuple[list[dict], float]:
    skills = supported_skills(profile, valid_ids)
    matches: list[dict] = []
    for requirement in requirements:
        if requirement.get("category", "skill") != "skill":
            continue
        name = normalize_skill(requirement["name"]).casefold()
        skill = skills.get(name)
        if name in confirmed_gaps:
            matches.append({
                **requirement, "status": "gap", "evidence_ids": [],
                "assessment_source": "user_confirmed",
                **({"conflicting_evidence_ids": skill[1]} if skill else {}),
            })
            continue
        if skill is None:
            matches.append({**requirement, "status": "unknown", "evidence_ids": []})
            continue
        item, evidence_ids = skill
        status = classify_match(item.level, evidence_ids, requirement.get("minimum_level", 3))
        matches.append({
            **requirement, "status": status, "level": item.level,
            "confidence": item.confidence, "evidence_ids": evidence_ids,
        })
    groups = aggregate_groups(matches)
    denominator = sum(group["weight"] for group in groups)
    score = (
        round(100 * sum(group["contribution"] for group in groups) / denominator, 1)
        if denominator else 0.0
    )
    return matches, score


def aggregate_groups(matches: list[dict]) -> list[dict]:
    by_group: dict[str, list[dict]] = {}
    for row in matches:
        key = row.get("alternative_group") or row.get("id") or row["name"].casefold()
        by_group.setdefault(key, []).append(row)
    groups = []
    for key, members in by_group.items():
        required = any(row["priority"] == "required" for row in members)
        unresolved = any(row.get("unresolved_group") for row in members)
        strongest = max(members, key=lambda row: STATUS_ORDER[row["status"]])
        weight = 0.0 if unresolved else 1.0 if required else 0.5
        status = "unknown" if unresolved else strongest["status"]
        groups.append({
            "id": key, "priority": "required" if required else "preferred",
            "status": status, "scorable": not unresolved, "weight": weight,
            "contribution": weight * {"strong": 1.0, "partial": 0.65}.get(status, 0),
            "evidence_ids": strongest["evidence_ids"] if not unresolved else [],
            "member_ids": [row.get("id", row["name"]) for row in members],
            "representative": {
                **strongest, "status": status, "priority": "required" if required else "preferred",
            },
        })
    return groups


def _digest(value) -> str:
    payload = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def referenced_evidence_ids(matches: list[dict], reviews: list[dict] | None = None) -> list[str]:
    """Every Evidence id this analysis depends on, for privacy redaction."""
    ids: set[str] = set()
    for row in matches or []:
        for key in ("evidence_ids", "conflicting_evidence_ids"):
            values = row.get(key)
            if isinstance(values, list):
                ids.update(item for item in values if isinstance(item, str))
    ids.update(candidate_evidence_ids(reviews or []))
    return sorted(ids)


def snapshot_disagreements(snapshot, analysis: JobAnalysis, freshness: dict | None) -> list[str]:
    """Which inputs changed since the analysis was written.

    Only facts that can change the deterministic match are compared. An empty
    list means the saved snapshot still describes the current inputs.
    """
    if not isinstance(snapshot, dict):
        return []
    if freshness is None:
        return ["profile_freshness"]
    assessment = JobSelfAssessment.model_validate(
        (analysis.report or {}).get("self_assessment") or {}
    )
    current = {
        "jd_digest": _digest(analysis.jd_text),
        "evidence_revision": freshness.get("evidence_revision", 0),
        "profile_revision": freshness.get("profile_revision", 0),
        "built_from_evidence_revision": freshness.get("built_from_evidence_revision"),
        "self_assessment_digest": _digest(assessment.model_dump()),
    }
    return [key for key in FRESHNESS_INPUT_KEYS if snapshot.get(key) != current[key]]


def job_analysis_is_current(
    analysis: JobAnalysis, profile: list[ProfileItem], valid_ids: set[str],
    freshness: dict | None = None, live_ids: set[str] | None = None,
) -> bool:
    report = analysis.report if isinstance(analysis.report, dict) else {}
    method = report.get("match_method")
    if analysis.privacy_redacted or method != MATCH_METHOD:
        return False
    if not report.get("profile_dependency", True):
        return True
    if freshness is None or freshness["status"] != "current":
        return False
    if report.get("profile_snapshot") != freshness:
        return False
    if snapshot_disagreements(report.get("input_snapshot"), analysis, freshness):
        return False
    refs = report.get("referenced_evidence_ids")
    if isinstance(refs, list):
        if any(not isinstance(ref, str) for ref in refs):
            return False
        # `live_ids` is optional so sync readers keep working; callers with a
        # session should pass the user's live Evidence ids (ADR 0034).
        if live_ids is not None and any(ref not in live_ids for ref in refs):
            return False
    assessment = JobSelfAssessment.model_validate(report.get("self_assessment") or {})
    matches, score = match_requirements(
        analysis.requirements, profile, valid_ids, _confirmed_names(assessment),
    )
    return analysis.matches == matches and analysis.score == score


def analysis_availability(
    analysis: JobAnalysis,
    profile: list[ProfileItem],
    valid_ids: set[str],
    freshness: dict | None,
    live_ids: set[str] | None,
    *,
    source_status: str = "unlinked",
) -> dict:
    """A2: one read projection for content freshness and operation capability."""
    current = job_analysis_is_current(analysis, profile, valid_ids, freshness, live_ids)
    reasons = snapshot_disagreements(
        (analysis.report or {}).get("input_snapshot"), analysis, freshness,
    ) if freshness is not None else ["profile_freshness"]
    if analysis.privacy_redacted:
        reasons.append("privacy_redacted")
    if not current and not reasons:
        reasons.append("rule_state_mismatch")
    report = analysis.report if isinstance(analysis.report, dict) else {}
    return {
        "id": analysis.id,
        "saved_job_id": analysis.saved_job_id,
        "freshness": "current" if current else "historical",
        "freshness_reasons": reasons,
        "source_status": source_status,
        "capabilities": {
            "view_history": True,
            "generate_current_report": current,
            "use_as_current_job": current and source_status == "linked_current",
        },
        "analysis_schema_version": report.get("analysis_schema_version", 1),
    }


def job_decision_fields(report: dict) -> dict:
    coverage = report.get("match_coverage", {})
    qualifiers = [
        row for row in coverage.get("qualification_checks", [])
        if row["priority"] == "required"
    ]
    return {
        "score_applicable": report.get("score_applicable"),
        "skill_match_score": report.get("skill_match_score"),
        "unresolved_required": report.get("unresolved_required", False),
        "required_unknown_count": report.get("required_unknown_count"),
        "required_gap_count": report.get("required_gap_count"),
        "qualification_summary": {
            "required_not_met": sum(row["status"] == "not_met" for row in qualifiers),
            "required_unknown": sum(row["status"] == "unknown" for row in qualifiers),
        },
    }


def job_comparison_fields(analysis: JobAnalysis) -> dict:
    return {
        "analysis_id": analysis.id,
        "freshness": "current",
        **job_decision_fields(analysis.report),
        "coverage": analysis.report["match_coverage"],
        "estimated_hours": sum(step.get("estimated_hours", 0) for step in analysis.learning_path),
        "recommendation": analysis.report["recommendation"],
    }


async def analyze_job(
    session: AsyncSession,
    *,
    user_id: str,
    title: str,
    jd_text: str,
    weekly_hours: int,
    self_assessment: dict | None = None,
    saved_job_id: str | None = None,
) -> JobAnalysis:
    generation = await read_scope(session, user_id)
    requirements, extraction = await extract_requirements_with_fallback(jd_text)
    values = await prepare_job_analysis(
        session, user_id, title=title, jd_text=jd_text, weekly_hours=weekly_hours,
        requirements=requirements, extraction=extraction, self_assessment=self_assessment,
        saved_job_id=saved_job_id,
    )
    await check_write_scope(session, user_id, expected=generation)
    analysis = await persist_analysis(session, user_id, values)
    await session.commit()
    await session.refresh(analysis)
    return analysis


def saved_job_digest(jd_text: str) -> str:
    """Content digest used to bind an analysis to a saved job.

    Normalizes line endings and outer whitespace so a trimmed JD analyzed from
    the workspace still matches its saved record. Different from `jd_digest`
    (exact input fingerprint used by freshness, which must not change).
    """
    normalized = jd_text.replace("\r\n", "\n").replace("\r", "\n").strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


async def prepare_job_analysis(session: AsyncSession, user_id: str, **kwargs) -> dict:
    saved_job_id = kwargs.pop("saved_job_id", None)
    saved_job = None
    if saved_job_id:
        saved_job = await session.get(SavedJob, saved_job_id)
        if saved_job is None or saved_job.user_id != user_id:
            raise ValueError("saved_job_not_found: 只能关联自己的收藏岗位。")
        if saved_job_digest(saved_job.jd_text) != saved_job_digest(kwargs.get("jd_text", "")):
            raise ValueError(
                "saved_job_changed: 收藏岗位内容与当前 JD 不一致，请从收藏岗位重新打开后再分析。"
            )
    if "requirements" not in kwargs or "extraction" not in kwargs:
        requirements, extraction = await extract_requirements_with_fallback(
            kwargs.get("jd_text", "")
        )
        kwargs["requirements"] = kwargs.get("requirements", requirements)
        kwargs["extraction"] = kwargs.get("extraction", extraction)
    freshness = await read_build_status(session, user_id)
    profile, valid_ids = await job_inputs(session, user_id, require_profile=False)
    snapshot = await input_snapshot(
        session, user_id, jd_text=kwargs.get("jd_text", ""),
        self_assessment=kwargs.get("self_assessment"), freshness=freshness,
        saved_job=saved_job,
    )
    values = prepare_analysis(profile, valid_ids, snapshot=snapshot, **kwargs)
    values["saved_job_id"] = saved_job.id if saved_job is not None else None
    if values["report"]["profile_dependency"]:
        if freshness["status"] != "current":
            raise ValueError("profile_rebuild_required: 先根据已导入的证据生成或更新画像。")
        values["report"]["profile_snapshot"] = freshness
    assessment = JobSelfAssessment.model_validate(kwargs.get("self_assessment") or {})
    reviews, diagnostics = await review_requirements(
        session, user_id, requirements=values["requirements"], matches=values["matches"],
        confirmed_gaps=_confirmed_names(assessment),
    )
    values["report"]["requirement_reviews"] = reviews
    values["report"]["review_diagnostics"] = diagnostics
    values["report"]["referenced_evidence_ids"] = referenced_evidence_ids(
        values["matches"], reviews,
    )
    return values


async def input_snapshot(
    session: AsyncSession, user_id: str, *, jd_text: str,
    self_assessment: dict | None, freshness: dict,
    saved_job: SavedJob | None = None,
) -> dict:
    """Fingerprints of the inputs this analysis was generated from (ADR 0034)."""
    assessment = JobSelfAssessment.model_validate(self_assessment or {})
    snapshot = {
        "jd_digest": _digest(jd_text),
        "evidence_revision": freshness.get("evidence_revision", 0),
        "profile_revision": freshness.get("profile_revision", 0),
        "built_from_evidence_revision": freshness.get("built_from_evidence_revision"),
        "deletion_epoch": await read_scope(session, user_id, DELETION),
        "retrieval_config_fingerprint": embedding_fingerprint(get_settings()),
        "review_policy_version": REVIEW_POLICY_VERSION,
        "self_assessment_digest": _digest(assessment.model_dump()),
    }
    if saved_job is not None:
        # Source link only: it is not a freshness input, so editing the saved
        # job never silently rewrites a stored analysis.
        snapshot["saved_job"] = {
            "id": saved_job.id,
            "jd_digest": saved_job_digest(saved_job.jd_text),
        }
    return snapshot


async def live_evidence_ids(
    session: AsyncSession, user_id: str, ids: set[str] | None = None,
    *, limit: int = 5000,
) -> set[str]:
    """Existing Evidence ids for one user, optionally narrowed to `ids`."""
    query = select(Evidence.id).where(Evidence.user_id == user_id)
    if ids is not None:
        if not ids:
            return set()
        query = query.where(Evidence.id.in_(ids))
    return set(await session.scalars(query.limit(limit)))


async def job_inputs(
    session: AsyncSession, user_id: str, *, require_profile: bool = True,
) -> tuple[list[ProfileItem], set[str]]:
    profile = await read_profile(session, user_id)
    if require_profile and not profile:
        raise ValueError("Build the user profile before analyzing a job")
    referenced_ids = {evidence_id for item in profile for evidence_id in item.evidence_ids}
    valid_ids = (
        set(
            await session.scalars(
                select(Evidence.id).where(
                    Evidence.user_id == user_id, Evidence.id.in_(referenced_ids)
                )
            )
        )
        if referenced_ids
        else set()
    )
    return profile, valid_ids


def _confirmed_names(assessment: JobSelfAssessment) -> frozenset[str]:
    return frozenset(normalize_skill(name).casefold() for name in assessment.confirmed_gaps)


_DEGREE_LEVELS = ("associate", "bachelor", "master", "doctorate")
_DEGREES = (
    r"大专|专科|\bassociate\b", r"本科|\bbachelor\b",
    r"硕士|\bmaster\b", r"博士|\b(?:doctorate|phd)\b",
)


def _qualification(row: dict, education: str | None) -> dict:
    quote = row.get("raw_quote", row["name"])
    status = "unknown"
    thresholds = [
        index for index, pattern in enumerate(_DEGREES) if re.search(pattern, quote, re.I)
    ]
    # A degree alone can only settle a simple education requirement. Mixed
    # clauses, specific fields, certifications and years require human review.
    if education and len(thresholds) == 1 and re.search(
        r"以上|及以上|最低|至少|\bat least\b|\bminimum\b", quote, re.I,
    ) and not re.search(
        r"专业|经验|证书|资质|仅|应届|在读|以下|全日制|统招|或(?!以上)|并且?|以及|"
        r"\b(?:experience|field|only|graduate|undergraduate|and|or)\b", quote, re.I,
    ):
        status = "met" if _DEGREE_LEVELS.index(education) >= thresholds[0] else "not_met"
    return {
        "requirement_id": row["id"], "name": row["name"], "quote": quote,
        "status": status, "priority": row["priority"],
        "source": "user_reported" if status != "unknown" else "manual_review",
    }


def prepare_analysis(
    profile: list[ProfileItem], valid_ids: set[str], title: str, jd_text: str, weekly_hours: int,
    requirements: list[dict], extraction: dict,
    self_assessment: dict | None = None, *, snapshot: dict | None = None,
) -> dict:
    assessment = JobSelfAssessment.model_validate(self_assessment or {})
    matches, score = match_requirements(
        requirements, profile, valid_ids, _confirmed_names(assessment),
    )
    qualifications = [
        _qualification(row, assessment.education)
        for row in requirements if row.get("category") == "qualification"
    ]
    incomplete = bool(extraction.get("unresolved_required"))
    if not matches and not qualifications and not incomplete:
        raise ValueError("No scorable skills were identified in this JD; check extraction coverage")
    profile_dependency = bool(matches or incomplete)
    groups = aggregate_groups(matches)
    scorable = [group for group in groups if group["scorable"]]
    score_applicable = bool(scorable)
    effective_matches = [group["representative"] for group in groups]
    gaps = [item for item in effective_matches if item["status"] == "gap"]
    unknown = [item for item in effective_matches if item["status"] == "unknown"]
    required_gaps = [item for item in gaps if item["priority"] == "required"]
    required_unknown = [item for item in unknown if item["priority"] == "required"]
    learning_path = build_learning_path(effective_matches, title=title, weekly_hours=weekly_hours)
    planned = {step["skill"] for step in learning_path}
    unplanned = list(dict.fromkeys(
        row["name"] for row in effective_matches
        if row["status"] in {"gap", "partial"} and row["name"] not in planned
    ))
    strengths = [item for item in matches if item["status"] in {"strong", "partial"}]
    required_qualifications = [row for row in qualifications if row["priority"] == "required"]
    assessed = sum(group["status"] in {"strong", "partial"} for group in scorable)
    if any(row["status"] == "not_met" for row in required_qualifications):
        recommendation = "已有自陈信息与至少一条必需资格不符，先核对招聘方是否接受等效条件"
    elif any(row["status"] == "unknown" for row in required_qualifications):
        recommendation = "先核对必需资格，再结合能力证据判断是否投递"
    elif incomplete:
        recommendation = "有必需条件尚未完整解析，请先对照原文核实"
    elif required_gaps:
        recommendation = f"先补齐 {len(required_gaps)} 项必需能力缺口，再判断是否重点投递"
    elif required_unknown:
        recommendation = f"先核实 {len(required_unknown)} 项必需能力，补充经历或确认缺口"
    elif not score_applicable:
        recommendation = "已提取资格条件，请核对职责和岗位要求"
    elif score >= 70:
        recommendation = "建议重点投递并针对缺口准备"
    else:
        recommendation = "建议先加强已有能力的证据，再重点投递"
    if score_applicable:
        qualifier = "已解析部分的" if incomplete else ""
        summary = f"与 {title} 的{qualifier}证据支持匹配分为 {score}%。"
    elif incomplete:
        summary = f"{title} 存在需人工核实的条件，当前没有可计分的技能组。"
    else:
        summary = f"{title} 此次仅分析招聘资格，技能匹配分不适用。"
    report = {
        "summary": summary,
        "strengths": strengths,
        "gaps": gaps,
        "recommendation": recommendation,
        "claim_policy": "匹配分反映材料能够支持的能力。无证据项待核实，明确缺口来自用户确认。",
        "requirement_extraction": extraction,
        "match_method": MATCH_METHOD,
        "analysis_schema_version": ANALYSIS_SCHEMA_VERSION,
        "profile_dependency": profile_dependency,
        "score_applicable": score_applicable,
        "skill_match_score": score if score_applicable else None,
        "unresolved_required": incomplete,
        "group_results": groups,
        "match_coverage": MatchCoverage(
            assessed_groups=assessed, total_skill_groups=len(scorable),
            coverage=round(assessed / len(scorable), 4) if scorable else None,
            qualification_checks=qualifications,
        ).model_dump(),
        "required_gap_count": len(required_gaps),
        "required_unknown_count": len(required_unknown),
        "verification_items": unknown,
        "self_assessment": assessment.model_dump(),
        "weekly_hours": weekly_hours,
        "unplanned_gaps": unplanned,
        "unplanned_count": len(unplanned),
        "learning_path_method": "prerequisite_practice_v3",
        "referenced_evidence_ids": referenced_evidence_ids(matches),
        "requirement_reviews": [],
        "review_diagnostics": {
            "status": "not_checked", "reason": "not_run",
            "policy_version": REVIEW_POLICY_VERSION,
        },
    }
    if snapshot is not None:
        report["input_snapshot"] = snapshot
    return {
        "title": title, "jd_text": jd_text, "score": score, "requirements": requirements,
        "matches": matches, "gaps": gaps, "learning_path": learning_path, "report": report,
    }


async def persist_analysis(session: AsyncSession, user_id: str, values: dict) -> JobAnalysis:
    analysis = JobAnalysis(user_id=user_id, **values)
    session.add(analysis)
    await session.flush()
    return analysis
