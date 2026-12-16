"""W0/A1 counterexamples: saved-job identity must not come from JD text."""

from test_goal_overview import USER, _analyze, _job, _req, _seed

from app.api.routes.learning import compare_saved_jobs


async def test_identical_jd_only_linked_job_is_current(session_factory):
    """A and B share JD text; only A has an analysis linked by saved_job_id."""
    await _seed(session_factory)
    jd = "岗位必需条件：能使用 Python 独立完成开发。"
    async with session_factory() as session:
        _job(session, "link-a", "岗位 A", jd)
        _job(session, "link-b", "岗位 B", jd)
        await _analyze(
            session, "岗位 A", jd,
            requirements=[_req("r-python", "Python")], saved_job_id="link-a",
        )
        await session.commit()
        result = await compare_saved_jobs(
            user_id=USER, session=session, authorization=None, ids=["link-a", "link-b"],
        )

    by_id = {row["id"]: row["analysis"] for row in result["jobs"]}
    assert by_id["link-a"] != {"freshness": "missing"}
    # Current code partitions by jd_text, so B is incorrectly treated as analyzed.
    assert by_id["link-b"] == {"freshness": "missing"}
