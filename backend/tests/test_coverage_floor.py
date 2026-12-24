"""Coverage-floor checker: aggregation, failure detection and CLI exit codes."""

import importlib.util
import json
from pathlib import Path

_SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "check_coverage_floor.py"
_spec = importlib.util.spec_from_file_location("check_coverage_floor", _SCRIPT)
assert _spec and _spec.loader
check = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(check)


def _files(entries):
    return {
        path: {"summary": {"covered_lines": covered, "num_statements": total}}
        for path, covered, total in entries
    }


def test_aggregate_groups_subpaths_by_configured_prefix():
    files = _files(
        [
            ("app\\runtime\\agent\\store.py", 90, 100),
            ("app/runtime/agent/scheduler.py", 80, 100),
            ("app/services/jobs.py", 50, 50),
            ("app/api/routes/chat.py", 0, 100),
        ]
    )
    totals = check.aggregate(files)
    assert totals["app/runtime/agent"] == (170, 200)
    assert totals["app/services"] == (50, 50)
    assert totals["app/core"] == (0, 0)


def test_failures_report_below_floor_and_passed_floor():
    floors = {"app/services": 84.0, "app/runtime/agent": 80.0}
    files = _files(
        [
            ("app/services/jobs.py", 83, 100),
            ("app/runtime/agent/store.py", 80, 100),
        ]
    )
    problems = check.failures(files, floors)
    assert len(problems) == 1
    assert problems[0].startswith("app/services: 83.0%")
    assert check.failures(files, {"app/runtime/agent": 80.0}) == []


def test_missing_or_empty_package_is_a_failure_not_a_silent_pass():
    floors = {"app/core": 84.0}
    assert check.failures({}, floors) == [
        "app/core: no statements measured (floor 84.0%)"
    ]
    empty = _files([("app/core/auth.py", 0, 0)])
    assert check.failures(empty, floors) == [
        "app/core: no statements measured (floor 84.0%)"
    ]


def test_cli_returns_zero_and_one(tmp_path, capsys):
    passing = tmp_path / "pass.json"
    passing.write_text(
        json.dumps({"files": {"app/evaluation/cli.py": {"summary": {
            "covered_lines": 9, "num_statements": 10,
        }}}}),
        encoding="utf-8",
    )
    original_floors = check.PACKAGE_FLOORS.copy()
    try:
        check.PACKAGE_FLOORS = {"app/evaluation": 85.0}
        assert check.main([str(passing)]) == 0
        out = capsys.readouterr().out
        assert "app/evaluation" in out

        failing = tmp_path / "fail.json"
        failing.write_text(
            json.dumps({"files": {"app/evaluation/cli.py": {"summary": {
                "covered_lines": 2, "num_statements": 10,
            }}}}),
            encoding="utf-8",
        )
        assert check.main([str(failing)]) == 1
        captured = capsys.readouterr()
        assert "FAIL app/evaluation" in captured.err
    finally:
        check.PACKAGE_FLOORS = original_floors
