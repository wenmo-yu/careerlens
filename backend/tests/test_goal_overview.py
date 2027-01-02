"""goal-level read-only aggregation across linked saved jobs (ADR 0035)."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.api.routes.career_tracking import get_goal_overview
from app.models.career_tracking import CareerGoal, JobApplication
from app.models.evidence import Evidence
from app.models.learning import LearningProgress, LearningScheduleVersion, SavedJob
from app.models.profile import ProfileBuildState, ProfileItem
from app.services import jobs as jobs_service
from app.services.goal_overview import build_goal_overview
from app.services.jobs import saved_job_digest

USER = "goal-user"
OTHER = "goal-other"
BASE = datetime(2026, 1, 1, tzinfo=UTC)
EXTRACTION = {"method": "test", "unresolved_required": False}


async def _seed(session_factory):
    async with session_factory() as session:
        session.add_all([
            Evidence(
                id="e-python", user_id=USER, source_type="note", source_name="项目复盘",
                content="使用 Python 完成课程项目。",
            ),
            ProfileItem(
                id="p-python", user_id=USER, category="skill", name="Python",
                level=4, confidence=0.9, evidence_ids=["e-python"], details={},
            ),
            ProfileBuildState(
                user_id=USER, evidence_revision=1, profile_revision=1,
                built_from_evidence_revision=1,
            ),
        ])
        await session.commit()


def _req(rid, name, priority="required", category="skill", alternative_group=None):
    row = {
        "id": rid, "name": name, "category": category, "priority": priority,
        "raw_quote": name, "span_start": 0, "span_end": len(name),
    }
    if alternative_group is not None:
        row["alternative_group"] = alternative_group
    return row


def _job(session, job_id, title, jd_text, *, user=USER, created_at=None):
    row = SavedJob(
        id=job_id, user_id=user, title=title, jd_text=jd_text,
        source_type="pasted", source_hash=f"hash-{job_id}",
    )
    if created_at is not None:
        row.created_at = created_at
    session.add(row)
    return row


def _goal(session, user, title, job_ids, *, goal_id=None):
    row = CareerGoal(
        user_id=user, title=title, target_role="后端", weekly_hours=6,
        status="active", saved_job_ids=job_ids, revision=1,
    )
    if goal_id is not None:
        row.id = goal_id
    session.add(row)
    return row


async def _analyze(
    session, title, jd_text, *, requirements, saved_job_id=None,
    user=USER, created_at=None, self_assessment=None,
):
    values = await jobs_service.prepare_job_analysis(
        session, user, title=title, jd_text=jd_text, weekly_hours=6,
        requirements=requirements, extraction=EXTRACTION, saved_job_id=saved_job_id,
        self_assessment=self_assessment,
    )
    if created_at is not None:
        values["created_at"] = created_at
    return await jobs_service.persist_analysis(session, user, values)


async def test_linked_job_beyond_first_page_is_included(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        for index in range(51):
            _job(
                session, f"job-{index:02d}", f"岗位 {index}",
                f"岗位 {index} 的 JD 要求 Python。", created_at=BASE + timedelta(minutes=index),
            )
        goal = _goal(session, USER, "目标", ["job-00"])
        analysis = await _analyze(
            session, "岗位 0", "岗位 0 的 JD 要求 Python。",
            requirements=[_req("r1", "Python")], saved_job_id="job-00",
        )
        await session.commit()

        # The old workspace-home window really misses the linked job.
        page = set(await session.scalars(
            select(SavedJob.id).where(SavedJob.user_id == USER)
            .order_by(SavedJob.created_at.desc(), SavedJob.id.desc()).limit(50)
        ))
        assert "job-00" not in page
        before = len(list(await session.scalars(select(SavedJob.id))))
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        after = len(list(await session.scalars(select(SavedJob.id))))

    assert overview["schema"] == "goal_overview_v1"
    assert overview["counts"] == {
        "linked_jobs": 1, "jobs_present": 1, "jobs_deleted": 0,
        "analyzed_current": 1, "analyzed_stale": 0, "not_analyzed": 0,
        "missing": 0, "candidates": 0,
    }
    assert overview["complete"] is True
    assert overview["focus"]["saved_job_id"] == "job-00"
    assert overview["focus"]["analysis_id"] == analysis.id
    assert overview["jobs"] == [{
        "saved_job_id": "job-00", "title": "岗位 0", "state": "current",
        "analysis_id": analysis.id, "candidate": None, "reasons": [],
        "analyzed_at": analysis.created_at.isoformat(),
    }]
    python = overview["requirements"][0]
    assert python["name"] == "Python" and python["status"] == "covered"
    assert python["job_count"] == 1 and python["covered_jobs"] == 1
    assert python["sources"] == [{"analysis_id": analysis.id, "requirement_ids": ["r1"]}]
    assert overview["actions"] == []
    # Read-only: no records created and the goal revision is untouched.
    assert after == before
    assert overview["goal"]["revision"] == 1


async def test_legacy_zero_weekly_hours_goal_does_not_divide_by_zero(session_factory):
    """旧校验允许 weekly_hours=0 的存量目标：预算预览按 1 周处理，不再除零 500（P0-1）。"""
    await _seed(session_factory)
    jd = "必须精通 Docker 部署。"
    async with session_factory() as session:
        _job(session, "job-zero", "岗位 Zero", jd)
        goal = CareerGoal(
            user_id=USER, title="零工时目标", target_role="后端", weekly_hours=0,
            status="active", saved_job_ids=["job-zero"], revision=1,
        )
        session.add(goal)
        await _analyze(
            session, "岗位 Zero", jd, requirements=[_req("r1", "Docker")],
            saved_job_id="job-zero", self_assessment={"confirmed_gaps": ["Docker"]},
        )
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    stages = overview["budget_preview"]["stages"]
    assert stages, "确认缺口应产生可排的学习任务"
    # weekly_hours=0 视为 1 周处理：每周工时不少于估算，不再抛 ZeroDivisionError。
    assert overview["budget_preview"]["weekly_hours"] == 0
    assert overview["budget_preview"]["total_hours"] > 0
    assert overview["budget_preview"]["total_weeks"] >= sum(
        row["estimated_hours"] for row in stages
    )


async def test_identical_jd_jobs_are_not_cross_attributed(session_factory):
    await _seed(session_factory)
    jd = "必须精通 Python，负责服务开发。"
    async with session_factory() as session:
        _job(session, "job-a", "A 公司", jd)
        _job(session, "job-b", "B 公司", jd)
        goal_a = _goal(session, USER, "目标 A", ["job-a"])
        goal_b = _goal(session, USER, "目标 B", ["job-b"])
        await _analyze(
            session, "A 公司", jd, requirements=[_req("r1", "Python")], saved_job_id="job-a",
        )
        await session.commit()
        a = await build_goal_overview(session, user_id=USER, goal_id=goal_a.id)
        b = await build_goal_overview(session, user_id=USER, goal_id=goal_b.id)

    assert a["counts"]["analyzed_current"] == 1 and a["focus"]["title"] == "A 公司"
    assert b["counts"]["analyzed_current"] == 0
    assert b["jobs"][0]["state"] == "missing"
    assert b["requirements"] == [] and b["focus"] is None
    assert {row["code"] for row in b["warnings"]} == {"job_not_analyzed"}


async def test_editing_saved_job_makes_linked_analysis_stale(session_factory):
    await _seed(session_factory)
    jd = "必须精通 Python。"
    async with session_factory() as session:
        job = _job(session, "job-1", "岗位", jd)
        goal = _goal(session, USER, "目标", ["job-1"])
        await _analyze(
            session, "岗位", jd, requirements=[_req("r1", "Python")], saved_job_id="job-1",
            created_at=BASE,
        )
        await session.commit()
        assert (await build_goal_overview(session, user_id=USER, goal_id=goal.id))["complete"]

        changed = "必须精通 Python 与 Kubernetes。"
        job.jd_text = changed
        await session.commit()
        stale = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        assert stale["counts"]["analyzed_current"] == 0
        assert stale["counts"]["analyzed_stale"] == 1
        assert stale["jobs"][0]["state"] == "stale"
        assert stale["jobs"][0]["reasons"] == ["saved_job_edited"]
        assert stale["requirements"] == [] and stale["focus"] is None
        assert stale["complete"] is False
        assert {row["code"] for row in stale["warnings"]} == {"analysis_stale"}

        await _analyze(
            session, "岗位", changed,
            requirements=[_req("r1", "Python"), _req("r2", "Kubernetes")],
            saved_job_id="job-1", created_at=BASE + timedelta(hours=2),
        )
        await session.commit()
        fresh = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        assert fresh["complete"] is True
        assert fresh["counts"]["analyzed_current"] == 1
        assert {row["name"] for row in fresh["requirements"]} == {"Python", "Kubernetes"}


async def test_deleted_and_unanalyzed_jobs_are_reported_not_counted(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        _job(session, "job-1", "未分析岗位", "必须精通 Python。")
        goal = _goal(session, USER, "目标", ["job-1", "missing-id"])
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    assert overview["counts"]["linked_jobs"] == 2
    assert overview["counts"]["jobs_present"] == 1
    assert overview["counts"]["jobs_deleted"] == 1
    assert overview["counts"]["not_analyzed"] == 1
    assert overview["counts"]["missing"] == 1
    assert overview["complete"] is False
    assert overview["focus"] is None and overview["requirements"] == []
    assert [(row["saved_job_id"], row["state"]) for row in overview["jobs"]] == [
        ("job-1", "missing"), ("missing-id", "deleted"),
    ]
    assert {row["code"] for row in overview["warnings"]} == {
        "job_not_analyzed", "saved_job_deleted",
    }


async def test_legacy_unlinked_analysis_is_candidate_only_when_unambiguous(session_factory):
    await _seed(session_factory)
    jd = "必须精通 Python。"
    async with session_factory() as session:
        _job(session, "job-1", "岗位", jd, created_at=BASE)
        goal = _goal(session, USER, "目标", ["job-1"])
        legacy = await _analyze(session, "岗位", jd, requirements=[_req("r1", "Python")])
        await session.commit()
        assert legacy.saved_job_id is None

        candidate = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        assert candidate["jobs"][0]["state"] == "candidate"
        assert candidate["jobs"][0]["analysis_id"] is None
        assert candidate["jobs"][0]["candidate"]["analysis_id"] == legacy.id
        assert candidate["jobs"][0]["candidate"]["requires_confirmation"] is True
        assert candidate["counts"]["candidates"] == 1
        assert candidate["counts"]["analyzed_current"] == 0
        assert candidate["counts"]["not_analyzed"] == 1
        assert candidate["requirements"] == [] and candidate["focus"] is None
        assert candidate["complete"] is False
        assert "analysis_candidate_unconfirmed" in {
            row["code"] for row in candidate["warnings"]
        }

        # A second identical unlinked analysis makes attribution ambiguous.
        await _analyze(session, "岗位（重试）", jd, requirements=[_req("r1", "Python")])
        await session.commit()
        ambiguous = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        assert ambiguous["jobs"][0]["state"] == "missing"
        assert ambiguous["counts"]["candidates"] == 0
        assert ambiguous["jobs"][0]["candidate"] is None


async def test_required_preferred_alternatives_and_synonyms(session_factory):
    await _seed(session_factory)
    jd_one = "岗位一要求 Python、Docker 或 Podman、PostgreSQL。"
    jd_two = "岗位二要求 Python（加分）、Docker 或 Podman、postgres。"
    async with session_factory() as session:
        _job(session, "job-1", "岗位一", jd_one, created_at=BASE)
        _job(session, "job-2", "岗位二", jd_two, created_at=BASE + timedelta(minutes=1))
        goal = _goal(session, USER, "目标", ["job-1", "job-2"])
        first = await _analyze(
            session, "岗位一", jd_one, saved_job_id="job-1", created_at=BASE + timedelta(hours=1),
            requirements=[
                _req("r1", "Python"), _req("r2", "Docker", alternative_group="g1"),
                _req("r3", "Podman", alternative_group="g1"), _req("r4", "PostgreSQL"),
            ],
        )
        second = await _analyze(
            session, "岗位二", jd_two, saved_job_id="job-2",
            created_at=BASE + timedelta(hours=2),
            requirements=[
                _req("r1", "Python", priority="preferred"),
                _req("r2", "Docker", alternative_group="g1"),
                _req("r3", "Podman", alternative_group="g1"),
                _req("r4", "postgres"),
            ],
        )
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    requirements = overview["requirements"]
    alternatives = [row for row in requirements if row["alternative"]]
    assert len(alternatives) == 1
    group = alternatives[0]
    assert group["name"] == "Docker 或 Podman"
    assert group["alternative_names"] == ["Docker", "Podman"]
    assert group["job_count"] == 2 and group["priority"] == "required"
    assert {row["saved_job_id"] for row in group["jobs"]} == {"job-1", "job-2"}

    python_required = [
        row for row in requirements
        if row["name"].casefold() == "python" and row["priority"] == "required"
    ]
    python_preferred = [
        row for row in requirements
        if row["name"].casefold() == "python" and row["priority"] == "preferred"
    ]
    assert len(python_required) == 1 and python_required[0]["job_count"] == 1
    assert len(python_preferred) == 1 and python_preferred[0]["job_count"] == 1
    assert python_required[0]["key"] != python_preferred[0]["key"]
    assert python_required[0]["preferred_jobs"] == 0

    # Synonym canonicalization merges "PostgreSQL" and "postgres".
    postgres = [row for row in requirements if row["name"].casefold() == "postgresql"]
    assert len(postgres) == 1 and postgres[0]["job_count"] == 2

    # Latest current analysis is the focus; only unmet entries become actions.
    assert overview["focus"]["analysis_id"] == second.id
    assert overview["focus"]["saved_job_id"] == "job-2"
    action_names = {row["skill"] for row in overview["actions"]}
    assert action_names == {"Docker 或 Podman", "PostgreSQL"}
    assert all(row["status"] != "covered" for row in overview["actions"])
    assert first.id in overview["actions"][0]["source_analysis_ids"] or first.id in {
        item for row in overview["actions"] for item in row["source_analysis_ids"]
    }


async def test_unknown_requirement_is_not_treated_as_met(session_factory):
    await _seed(session_factory)
    jd = "必须精通 Kubernetes。"
    async with session_factory() as session:
        _job(session, "job-1", "岗位", jd)
        goal = _goal(session, USER, "目标", ["job-1"])
        await _analyze(
            session, "岗位", jd, saved_job_id="job-1",
            requirements=[_req("r1", "Kubernetes")],
        )
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    requirement = overview["requirements"][0]
    assert requirement["name"] == "Kubernetes"
    assert requirement["status"] == "unknown"
    assert requirement["unknown_jobs"] == 1 and requirement["covered_jobs"] == 0
    assert requirement["gap_jobs"] == 0 and requirement["partial_jobs"] == 0
    action = overview["actions"][0]
    assert action["skill"] == "Kubernetes" and action["status"] == "unknown"
    assert action["required_jobs"] == 1 and action["unknown_jobs"] == 1
    assert overview["focus"]["needs_review"] is True
    assert overview["focus"]["required_unknown_count"] == 1
    assert overview["focus"]["required_gap_count"] == 0
    assert overview["focus"]["unresolved_required"] is False


async def test_goal_overview_is_user_scoped_and_route_returns_404(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        _job(session, "other-job", "别人的岗位", "必须精通 Python。", user=OTHER)
        goal = _goal(session, USER, "目标", ["other-job"])
        await session.commit()

        assert await build_goal_overview(session, user_id=OTHER, goal_id=goal.id) is None
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        assert overview["jobs"][0]["state"] == "deleted"
        assert overview["jobs"][0]["title"] is None
        assert overview["requirements"] == []

        with pytest.raises(HTTPException) as missing:
            await get_goal_overview("nope", USER, session, authorization=None)
        assert missing.value.status_code == 404
        with pytest.raises(HTTPException) as foreign:
            await get_goal_overview(goal.id, OTHER, session, authorization=None)
        assert foreign.value.status_code == 404
        routed = await get_goal_overview(goal.id, USER, session, authorization=None)
        assert routed["counts"]["jobs_deleted"] == 1


async def test_saved_job_link_requires_owned_matching_job(session_factory):
    await _seed(session_factory)
    async with session_factory() as session:
        _job(session, "job-1", "岗位", "必须精通 Python。\r\n负责开发。")
        _job(session, "other-job", "别人的岗位", "必须精通 Python。", user=OTHER)
        await session.commit()
        requirements = [_req("r1", "Python")]
        with pytest.raises(ValueError, match="saved_job_not_found"):
            await jobs_service.prepare_job_analysis(
                session, USER, title="岗位", jd_text="必须精通 Python。", weekly_hours=6,
                requirements=requirements, extraction=EXTRACTION, saved_job_id="other-job",
            )
        with pytest.raises(ValueError, match="saved_job_changed"):
            await jobs_service.prepare_job_analysis(
                session, USER, title="岗位", jd_text="必须精通 Python 和 Go。", weekly_hours=6,
                requirements=requirements, extraction=EXTRACTION, saved_job_id="job-1",
            )
        values = await jobs_service.prepare_job_analysis(
            session, USER, title="岗位", jd_text="  必须精通 Python。\n负责开发。  ",
            weekly_hours=6, requirements=requirements, extraction=EXTRACTION,
            saved_job_id="job-1",
        )
        assert values["saved_job_id"] == "job-1"
        snapshot = values["report"]["input_snapshot"]
        assert snapshot["saved_job"]["id"] == "job-1"
        assert snapshot["saved_job"]["jd_digest"] == saved_job_digest(
            "必须精通 Python。\r\n负责开发。"
        )
        # The source link is not a freshness key: existing snapshot keys stay.
        assert "jd_digest" in snapshot and "saved_job_id" not in snapshot

        manual = await jobs_service.prepare_job_analysis(
            session, USER, title="手动岗位", jd_text="必须精通 Python。", weekly_hours=6,
            requirements=requirements, extraction=EXTRACTION,
        )
        assert manual["saved_job_id"] is None
        assert "saved_job" not in manual["report"]["input_snapshot"]


async def test_shared_budget_preview_uses_one_budget_and_no_persistence(session_factory):
    """Default: shared weekly budget preview, no goal-plan table/writes."""
    await _seed(session_factory)
    gaps = {"confirmed_gaps": ["Docker", "Redis"], "education": None}
    async with session_factory() as session:
        _job(session, "budget-a", "岗位 A", "岗位 A 要求 Docker 容器。")
        _job(session, "budget-b", "岗位 B", "岗位 B 要求 Docker 与 Redis。")
        goal = _goal(session, USER, "预算目标", ["budget-a", "budget-b"])
        await _analyze(
            session, "岗位 A", "岗位 A 要求 Docker 容器。",
            requirements=[_req("r-docker-a", "Docker")], saved_job_id="budget-a",
            self_assessment=gaps,
        )
        await _analyze(
            session, "岗位 B", "岗位 B 要求 Docker 与 Redis。",
            requirements=[_req("r-docker-b", "Docker"), _req("r-redis", "Redis")],
            saved_job_id="budget-b", self_assessment=gaps,
        )
        await session.commit()
        before_progress = len(list(await session.scalars(select(LearningProgress.id))))
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        again = await build_goal_overview(session, user_id=USER, goal_id=goal.id)
        after_progress = len(list(await session.scalars(select(LearningProgress.id))))

    preview = overview["budget_preview"]
    assert preview["shared_budget"] is True
    assert preview["weekly_hours"] == 6
    assert preview["algorithm"] == "sequential-weeks-v1"
    assert {row["skill"] for row in preview["stages"]} == {"Docker", "Redis"}
    # Docker appears in two jobs but its hours are counted once.
    assert preview["total_hours"] == 36
    assert preview["total_weeks"] == 6
    docker = next(row for row in preview["stages"] if row["skill"] == "Docker")
    redis = next(row for row in preview["stages"] if row["skill"] == "Redis")
    assert docker["start_week"] == 1 and docker["weeks"] == 3
    assert redis["start_week"] == 4 and redis["weeks"] == 3
    assert len(docker["source_analysis_ids"]) == 2
    assert preview["digest"] == again["budget_preview"]["digest"]
    assert preview["unestimated"] == []
    assert "不保存目标级正式计划" in preview["note"]
    assert before_progress == after_progress == 0
    assert overview["goal"]["revision"] == 1


async def test_budget_preview_separates_verification_from_learning(session_factory):
    await _seed(session_factory)
    jd = "岗位必需条件：先核实 Kubernetes 的具体要求。"
    async with session_factory() as session:
        _job(session, "verify-job", "岗位", jd)
        goal = _goal(session, USER, "核实目标", ["verify-job"])
        await _analyze(
            session, "岗位", jd, requirements=[_req("r-k8s", "Kubernetes")],
            saved_job_id="verify-job",
        )
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    action = next(row for row in overview["actions"] if row["skill"] == "Kubernetes")
    assert action["action_type"] == "verify_requirement"
    assert all(row["skill"] != "Kubernetes" for row in overview["budget_preview"]["stages"])
    attention = overview["budget_preview"]["needs_attention"]
    assert any(row["skill"] == "Kubernetes" and row["action_type"] == "verify_requirement"
               for row in attention)


async def test_budget_preview_prefers_effective_schedule_and_stricter_estimate(session_factory):
    await _seed(session_factory)
    jd = "岗位必需条件：能使用 Docker 容器。"
    gaps = {"confirmed_gaps": ["Docker"], "education": None}
    async with session_factory() as session:
        _job(session, "schedule-job", "岗位", jd)
        goal = _goal(session, USER, "排期目标", ["schedule-job"])
        analysis = await _analyze(
            session, "岗位", jd, requirements=[_req("r-docker", "Docker")],
            saved_job_id="schedule-job", self_assessment=gaps,
        )
        step = analysis.learning_path[0]
        session.add(LearningScheduleVersion(
            user_id=USER, plan_id=analysis.id, version=1, weekly_hours=6,
            algorithm="sequential-weeks-v1", request_key="schedule-key",
            fingerprint="0" * 64,
            stages=[{
                "stage": step["stage"], "skill": step["skill"],
                "estimated_hours": 30, "start_week": 1, "weeks": 5,
            }],
        ))
        await session.commit()
        preview = (await build_goal_overview(
            session, user_id=USER, goal_id=goal.id,
        ))["budget_preview"]

    stage = next(row for row in preview["stages"] if row["skill"] == "Docker")
    assert stage["estimated_hours"] == 30
    assert stage["estimate_basis"] == "effective_schedule"
    assert preview["total_hours"] == 30 and preview["total_weeks"] == 5


async def test_decision_never_loops_back_to_the_latest_analyzed_job(session_factory):
    await _seed(session_factory)
    base = "岗位必需条件：能使用 Python 开发。"
    async with session_factory() as session:
        _job(session, "job-a", "A", base)
        _job(session, "job-b", "B", base)
        _job(session, "job-c", "C", "岗位必需条件：能使用 Python 与 FastAPI 开发。")
        goal = _goal(session, USER, "三岗位目标", ["job-a", "job-b", "job-c"])
        await _analyze(
            session, "A", base, requirements=[_req("r-a", "Python")],
            saved_job_id="job-a", self_assessment={"confirmed_gaps": [], "education": None},
        )
        stale = await _analyze(
            session, "C", "岗位必需条件：能使用 Python 与 FastAPI 开发。",
            requirements=[_req("r-c", "Python")], saved_job_id="job-c",
            self_assessment={"confirmed_gaps": [], "education": None},
        )
        stale.report["input_snapshot"]["profile_revision"] = -1
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    decision = overview["decision"]
    assert decision["primary"]["code"] == "job_missing"
    assert decision["primary"]["target"]["detail"]["savedJob"] == "job-b"
    assert any(
        row["code"] == "job_stale"
        and row["target"]["detail"]["savedJob"] == "job-c"
        for row in decision["candidates"]
    )
    assert "job-a" not in {
        row["target"]["detail"].get("savedJob") for row in decision["candidates"]
    }
    assert overview["focus"]["saved_job_id"] == "job-a"  # browsing focus is separate


async def test_due_followup_is_labelled_goal_or_global(session_factory):

    await _seed(session_factory)
    async with session_factory() as session:
        _job(session, "app-job", "岗位", "岗位必需条件：能使用 Python 开发。")
        goal = _goal(session, USER, "跟进目标", ["app-job"])
        session.add_all([
            JobApplication(
                user_id=USER, company="目标公司", role_title="目标岗位",
                stage="面试", applied_at="2026-12-01",
                next_follow_up_at="2000-01-01", saved_job_id="app-job",
            ),
            JobApplication(
                user_id=USER, company="其他公司", role_title="其他岗位",
                stage="面试", applied_at="2026-12-01",
                next_follow_up_at="2000-01-01",
            ),
        ])
        await session.commit()
        decision = (await build_goal_overview(
            session, user_id=USER, goal_id=goal.id,
        ))["decision"]

    assert decision["primary"]["code"] == "followup_due"
    assert decision["primary"]["target"]["scope"] == "goal"
    assert any(row["target"]["scope"] == "global" for row in decision["candidates"])


def test_action_merge_does_not_mutate_requirements():
    from copy import deepcopy

    from app.services.goal_overview import _merge_action_rows

    rows = [
        {"key": "skill:required:docker:", "name": "Docker", "category": "skill",
         "priority": "required", "minimum_level": 4, "status": "gap",
         "jobs": [{"saved_job_id": "a", "status": "gap"}],
         "sources": [{"analysis_id": "ra", "requirement_ids": ["r1"]}],
         "job_count": 1, "required_jobs": 1, "preferred_jobs": 0,
         "covered_jobs": 0, "partial_jobs": 0, "unknown_jobs": 0, "gap_jobs": 1},
        {"key": "skill:preferred:docker:", "name": "Docker", "category": "skill",
         "priority": "preferred", "minimum_level": 2, "status": "gap",
         "jobs": [{"saved_job_id": "b", "status": "gap"}],
         "sources": [{"analysis_id": "rb", "requirement_ids": ["r2"]}],
         "job_count": 1, "required_jobs": 0, "preferred_jobs": 1,
         "covered_jobs": 0, "partial_jobs": 0, "unknown_jobs": 0, "gap_jobs": 1},
    ]
    original = deepcopy(rows)
    actions = _merge_action_rows(rows)
    assert rows == original
    assert len(actions) == 1
    assert actions[0]["minimum_level"] == 4
    assert actions[0]["priority"] == "required"
    assert actions[0]["required_jobs"] == 1 and actions[0]["preferred_jobs"] == 1


async def test_verified_progress_is_not_recommended_again(session_factory):
    await _seed(session_factory)
    jd = "岗位必需条件：能使用 Docker 容器。"
    async with session_factory() as session:
        _job(session, "progress-job", "岗位", jd)
        goal = _goal(session, USER, "进度目标", ["progress-job"])
        analysis = await _analyze(
            session, "岗位", jd,
            requirements=[_req("r-docker", "Docker")], saved_job_id="progress-job",
            self_assessment={"confirmed_gaps": ["Docker"], "education": None},
        )
        step = analysis.learning_path[0]
        session.add(LearningProgress(
            user_id=USER, plan_id=analysis.id, skill=step["skill"], stage=step["stage"],
            status="已核对", evidence_ids=["e-python"], revision=2,
        ))
        await session.commit()
        overview = await build_goal_overview(session, user_id=USER, goal_id=goal.id)

    assert all(row["skill"] != "Docker" for row in overview["budget_preview"]["stages"])
    assert any(row["skill"] == "Docker" and row["action_type"] == "verified"
               for row in overview["budget_preview"]["needs_attention"])


async def test_pending_hours_override_is_not_mistaken_for_effective_schedule(session_factory):
    await _seed(session_factory)
    jd = "岗位必需条件：能使用 Docker 容器。"
    async with session_factory() as session:
        _job(session, "override-job", "岗位", jd)
        goal = _goal(session, USER, "覆盖目标", ["override-job"])
        analysis = await _analyze(
            session, "岗位", jd,
            requirements=[_req("r-docker", "Docker")], saved_job_id="override-job",
            self_assessment={"confirmed_gaps": ["Docker"], "education": None},
        )
        step = analysis.learning_path[0]
        session.add(LearningScheduleVersion(
            user_id=USER, plan_id=analysis.id, version=1, weekly_hours=6,
            algorithm="sequential-weeks-v1", request_key="override-schedule",
            fingerprint="0" * 64,
            stages=[{"stage": step["stage"], "skill": step["skill"],
                     "estimated_hours": 30, "start_week": 1, "weeks": 5}],
        ))
        session.add(LearningProgress(
            user_id=USER, plan_id=analysis.id, skill=step["skill"], stage=step["stage"],
            status="待开始", estimated_hours_override=40,
        ))
        await session.commit()
        stage = (await build_goal_overview(
            session, user_id=USER, goal_id=goal.id,
        ))["budget_preview"]["stages"][0]

    assert stage["estimated_hours"] == 30
    assert stage["estimate_basis"] == "effective_schedule"
    assert stage["pending_override_hours"] == 40
