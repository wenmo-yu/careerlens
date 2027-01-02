"""requirement-level evidence review, snapshots and freshness (ADR 0034)."""

from app.models.evidence import Evidence
from app.models.job_analysis import JobAnalysis
from app.models.profile import ProfileBuildState, ProfileItem
from app.services import jobs as jobs_service
from app.services import privacy
from app.services.evidence_dependencies import artifact_dependencies, depends_on
from app.services.jobs import job_analysis_is_current
from app.services.requirement_review import (
    ReviewBudget,
    excerpt,
    review_requirements,
)

USER = "review-user"
JD = "必须精通 Kubernetes，熟悉 Python。"


def _requirements():
    return [
        {"id": "r1", "name": "Kubernetes", "category": "skill", "priority": "required",
         "raw_quote": "精通 Kubernetes", "span_start": 0, "span_end": 10},
        {"id": "r2", "name": "Python", "category": "skill", "priority": "preferred",
         "raw_quote": "熟悉 Python", "span_start": 11, "span_end": 20},
    ]


def _matches(python_status="strong"):
    return [
        {"id": "r1", "name": "Kubernetes", "category": "skill", "priority": "required",
         "status": "unknown", "evidence_ids": []},
        {"id": "r2", "name": "Python", "category": "skill", "priority": "preferred",
         "status": python_status, "evidence_ids": ["e-python"]},
    ]


def _search_stub(results):
    async def search(**_):
        return results, {"backend": "local", "fallback": None}
    return search


async def _seed(session_factory, *, content="负责 K8s 集群升级与 Python 服务维护。"):
    async with session_factory() as session:
        session.add_all([
            Evidence(
                id="e-python", user_id=USER, source_type="note", source_name="项目复盘",
                content="使用 Python 做课程项目。",
            ),
            Evidence(
                id="e-k8s", user_id=USER, source_type="note", source_name="实习记录",
                content=content,
            ),
            ProfileItem(
                id="p-python", user_id=USER, category="skill", name="Python",
                level=4, confidence=0.9, evidence_ids=["e-python"], details={},
            ),
            ProfileBuildState(
                user_id=USER, evidence_revision=2, profile_revision=1,
                built_from_evidence_revision=2,
            ),
        ])
        await session.commit()


def test_review_returns_lookup_only_candidates():
    results = [{
        "evidence_id": "e-k8s", "source_name": "实习记录",
        "content": "负责 K8s 集群升级与 Python 服务维护。",
    }]
    reviews, diagnostics = _run(
        review_requirements, _requirements(), _matches(),
        search=_search_stub(results),
    )
    assert diagnostics["status"] == "candidates_found"
    review = reviews[0]
    assert review["requirement_name"] == "Kubernetes"
    assert review["baseline_status"] == "unknown"
    candidate = review["candidates"][0]
    # Retrieval only proves the quote exists; support is never claimed here.
    assert candidate["semantic_review"] == "not_reviewed"
    assert candidate["confirmation"] == "unconfirmed"
    assert candidate["reference_check"] == "exact_quote"
    assert candidate["quote"] in results[0]["content"]


def test_review_skips_supported_requirements_and_confirmed_gaps():
    reviews, diagnostics = _run(
        review_requirements, _requirements(), _matches(),
        confirmed_gaps=frozenset({"kubernetes"}), search=_search_stub([]),
    )
    assert reviews == []
    assert diagnostics["reason"] == "no_pending_requirements"


def test_review_degrades_without_touching_the_baseline():
    async def boom(**_):
        raise TimeoutError("retrieval timed out")

    reviews, diagnostics = _run(review_requirements, _requirements(), _matches(), search=boom)
    assert diagnostics["status"] == "degraded"
    assert reviews[0]["review_status"] == "degraded"
    assert reviews[0]["baseline_status"] == "unknown"
    assert reviews[0]["candidates"] == []


def test_review_disabled_reports_not_checked():
    reviews, diagnostics = _run(review_requirements, _requirements(), _matches(), enabled=False)
    assert reviews == []
    assert diagnostics["status"] == "not_checked"


def test_review_ignores_candidates_beyond_the_budget():
    results = [
        {"evidence_id": f"e-{index}", "source_name": "记录", "content": "Kubernetes 实践"}
        for index in range(5)
    ]
    reviews, _ = _run(
        review_requirements, _requirements(), _matches(),
        search=_search_stub(results), budget=ReviewBudget(max_candidates=2, top_k=5),
    )
    assert len(reviews[0]["candidates"]) == 2


async def test_prepare_records_snapshot_and_keeps_the_score(session_factory):
    await _seed(session_factory)
    reviews = [{
        "requirement_id": "r1", "requirement_name": "Kubernetes", "priority": "required",
        "baseline_status": "unknown", "review_status": "candidates_found",
        "candidates": [{
            "evidence_id": "e-k8s", "source_name": "实习记录", "quote": "负责 K8s 集群升级",
            "reference_check": "exact_quote", "semantic_review": "not_reviewed",
            "review_method": "retrieval_candidate_v1", "confirmation": "unconfirmed",
        }],
        "diagnostics": {},
    }]
    async with session_factory() as session:
        original = jobs_service.review_requirements

        async def fake(*args, **kwargs):
            return reviews, {"status": "candidates_found", "policy_version": "x"}

        jobs_service.review_requirements = fake
        try:
            values = await jobs_service.prepare_job_analysis(
                session, USER, title="平台工程师", jd_text=JD, weekly_hours=10,
            )
        finally:
            jobs_service.review_requirements = original

        profile, valid_ids = await jobs_service.job_inputs(session, USER)
        baseline = jobs_service.prepare_analysis(
            profile, valid_ids, "平台工程师", JD, 10,
            values["requirements"], values["report"]["requirement_extraction"],
        )

    report = values["report"]
    assert report["analysis_schema_version"] == 2
    assert report["requirement_reviews"] == reviews
    assert report["input_snapshot"]["jd_digest"]
    assert report["input_snapshot"]["deletion_epoch"] == 0
    assert "api_key" not in str(report["input_snapshot"]).lower()
    # Candidates are shown, never scored.
    assert values["score"] == baseline["score"]
    assert values["matches"] == baseline["matches"]
    assert values["learning_path"] == baseline["learning_path"]
    assert "e-k8s" in report["referenced_evidence_ids"]
    assert "e-k8s" not in {row for item in values["matches"] for row in item["evidence_ids"]}


async def test_current_follows_snapshot_and_live_references(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        values = await jobs_service.prepare_job_analysis(
            session, USER, title="平台工程师", jd_text=JD, weekly_hours=10,
        )
        profile, valid_ids = await jobs_service.job_inputs(session, USER)
        freshness = await jobs_service.read_build_status(session, USER)
        live_ids = await jobs_service.live_evidence_ids(session, USER)

    analysis = JobAnalysis(user_id=USER, **values)
    assert job_analysis_is_current(analysis, profile, valid_ids, freshness, live_ids)

    # A changed JD invalidates the record without re-running retrieval.
    analysis.jd_text = JD + "另需 Go。"
    assert not job_analysis_is_current(analysis, profile, valid_ids, freshness, live_ids)
    analysis.jd_text = JD

    # Losing a referenced Evidence invalidates it as well.
    assert not job_analysis_is_current(
        analysis, profile, valid_ids, freshness, live_ids - {"e-python"},
    )
    # Readers without a live set keep the previous behaviour.
    assert job_analysis_is_current(analysis, profile, valid_ids, freshness)


async def test_report_inputs_keep_candidate_evidence_references_current(session_factory):
    """referenced_evidence_ids 含候选证据引用时仍可生成报告（P1-3 回归）。

    live_ids 只取画像引用会把候选证据（如 e-k8s）判成已删除，报告必然 409。
    """
    from app.services import reports

    reviews = [{
        "requirement_id": "r1", "requirement_name": "Kubernetes", "priority": "required",
        "baseline_status": "unknown", "review_status": "candidates_found",
        "candidates": [{
            "evidence_id": "e-k8s", "source_name": "实习记录", "quote": "负责 K8s 集群升级",
            "reference_check": "exact_quote", "semantic_review": "not_reviewed",
            "review_method": "retrieval_candidate_v1", "confirmation": "unconfirmed",
        }],
        "diagnostics": {},
    }]
    await _seed(session_factory)
    async with session_factory() as session:
        original = jobs_service.review_requirements

        async def fake(*args, **kwargs):
            return reviews, {"status": "candidates_found", "policy_version": "x"}

        jobs_service.review_requirements = fake
        try:
            values = await jobs_service.prepare_job_analysis(
                session, USER, title="平台工程师", jd_text=JD, weekly_hours=10,
            )
        finally:
            jobs_service.review_requirements = original
        analysis = JobAnalysis(user_id=USER, **values)
        session.add(analysis)
        await session.flush()
        assert "e-k8s" in analysis.report["referenced_evidence_ids"]

        context, content, title = await reports.report_inputs(
            session, user_id=USER, job_analysis_id=analysis.id,
        )

    # 候选证据引用在 live 集合里：分析仍有效，报告输入包含两条证据。
    assert set(context["evidence_ids"]) == {"e-python", "e-k8s"}
    assert title == "平台工程师 · 个人职业报告"


def test_deleted_candidate_reference_redacts_the_analysis():
    report = {
        "requirement_reviews": [{
            "requirement_id": "r1",
            "candidates": [{"evidence_id": "e-k8s", "quote": "负责 K8s 集群升级"}],
        }],
    }
    assert privacy._analysis_depends_on(report, "e-k8s")
    assert not privacy._analysis_depends_on(report, "e-other")
    # Unknown shapes stay conservative: redact rather than leak derived text.
    assert privacy._analysis_depends_on({"requirement_reviews": "e-k8s"}, "e-other")


def test_dependency_scanner_is_conservative():
    ids, certain = artifact_dependencies(
        {"matches": [{"evidence_ids": ["a"]}], "report": {"requirement_reviews": [
            {"candidates": [{"evidence_id": "b"}]},
        ]}},
    )
    assert ids == {"a", "b"} and certain
    _, certain = artifact_dependencies({"requirement_reviews": [{"candidates": "b"}]})
    assert certain is False
    assert depends_on({"evidence_refs": [{"evidence_id": "c"}]}, evidence_id="c")


def _run(coro_fn, requirements, matches, *, search=None, **kwargs):
    """Run the async review helper from a sync test via asyncio.run."""
    import asyncio

    return asyncio.run(
        coro_fn(
            None, USER, requirements=requirements, matches=matches,
            enabled=kwargs.pop("enabled", True), search=search or _search_stub([]), **kwargs,
        )
    )


async def test_rest_analysis_exposes_candidates_without_changing_the_score(client, monkeypatch):
    from app.core.config import get_settings

    user = {"user_id": "rest-review"}
    created = await client.post("/api/v1/evidence/text", json={
        **user,
        "content": "实习期间负责 Kubernetes 集群升级，并用 Python 写了发布脚本。",
    })
    assert created.status_code == 201, created.text
    assert (await client.post(f"/api/v1/profiles/{user['user_id']}/rebuild")).status_code == 200

    payload = {
        **user, "title": "平台工程师",
        "jd_text": "必须熟悉 Kubernetes；熟悉 Python 优先。", "weekly_hours": 10,
    }
    monkeypatch.setenv("REQUIREMENT_REVIEW_ENABLED", "false")
    get_settings.cache_clear()
    off = await client.post("/api/v1/jobs/analyze", json=payload)
    assert off.is_success, off.text
    baseline = off.json()

    monkeypatch.setenv("REQUIREMENT_REVIEW_ENABLED", "true")
    get_settings.cache_clear()
    try:
        on = await client.post("/api/v1/jobs/analyze", json=payload)
    finally:
        monkeypatch.delenv("REQUIREMENT_REVIEW_ENABLED", raising=False)
        get_settings.cache_clear()
    assert on.is_success, on.text
    reviewed = on.json()

    assert baseline["review_status"] == "not_checked"
    assert reviewed["review_status"] == "candidates_found", reviewed["report"]["review_diagnostics"]
    k8s = [
        row for row in reviewed["report"]["requirement_reviews"]
        if row["requirement_name"].casefold().startswith("kubernetes")
    ]
    assert k8s and k8s[0]["candidates"]
    assert k8s[0]["candidates"][0]["semantic_review"] == "not_reviewed"
    evidence_ids = {item["id"] for item in created.json()["items"]}
    assert evidence_ids & set(reviewed["report"]["referenced_evidence_ids"])
    assert reviewed["analysis_schema_version"] == 2
    assert reviewed["report"]["requirement_reviews"]
    # Retrieval adds context, never points.
    assert reviewed["score"] == baseline["score"]
    assert reviewed["skill_match_score"] == baseline["skill_match_score"]
    for row, original in zip(reviewed["matches"], baseline["matches"], strict=True):
        assert row["status"] == original["status"]


def test_pending_requirements_are_prioritized_deterministically():
    matches = _matches(python_status="unknown")
    reviews, diagnostics = _run(
        review_requirements, _requirements(), matches,
        search=_search_stub([]),
    )
    assert [row["requirement_name"] for row in reviews] == ["Kubernetes", "Python"]
    assert diagnostics["requirements_pending"] == 2
    assert diagnostics["requirements_checked"] == 2


def test_zero_budget_is_reported_as_not_checked_not_no_candidate():
    _, diagnostics = _run(
        review_requirements, _requirements(), _matches(),
        budget=ReviewBudget(max_requirements=0),
    )
    assert diagnostics["status"] == "not_checked"
    assert diagnostics["reason"] == "budget_exhausted"
    assert diagnostics["requirements_unchecked"] == 1
    assert diagnostics["partial_coverage"] is True


def test_normalized_whitespace_is_never_labelled_verbatim():
    requirement = _requirements()[1]
    quote, check = excerpt("使用  Python\n开发服务。", requirement)
    assert "Python" in quote
    assert check == "normalized_match"


def test_candidate_budget_exhaustion_is_not_reported_as_no_candidate():
    first = [{"evidence_id": f"e-{index}", "content": "Kubernetes 实践"} for index in range(2)]
    second = [{"evidence_id": "e-late", "content": "Python 实践"}]

    async def search(**kwargs):
        if kwargs["query"].startswith("Kubernetes"):
            return first, {"backend": "local"}
        return second, {"backend": "local"}

    reviews, diagnostics = _run(
        review_requirements, _requirements(), _matches(python_status="unknown"),
        search=search, budget=ReviewBudget(max_candidates=2, top_k=3),
    )
    late = next(row for row in reviews if row["requirement_name"] == "Python")
    assert late["review_status"] != "no_candidate"
    assert late["diagnostics"]["reason"] == "candidate_budget_exhausted"
    assert diagnostics["partial_coverage"] is True


def test_global_deadline_stops_later_requirements():
    import asyncio

    async def slow_search(**_):
        await asyncio.sleep(0.02)
        return [], {"backend": "local"}

    _, diagnostics = _run(
        review_requirements, _requirements(), _matches(python_status="unknown"),
        search=slow_search,
        budget=ReviewBudget(total_timeout_seconds=0.001, timeout_seconds=1.0),
    )
    assert diagnostics["status"] in {"not_checked", "degraded"}
    assert diagnostics["requirements_attempted"] <= 1
