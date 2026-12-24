#!/usr/bin/env python3
"""Enforce per-package coverage floors on a coverage.py JSON report.

The aggregate floor (``pytest --cov-fail-under=78``) can stay green while a
critical package regresses and another package grows. This script keeps a
small set of high-risk packages honest without freezing every directory.

Usage:
    python3 scripts/check_coverage_floor.py [coverage.json]

Exit code 1 if any configured package is missing or below its floor.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

# Floors are slightly below the measured baseline so routine refactors have
# room, but a real regression in these packages fails the gate. Raise a floor
# when the baseline moves up; never lower one to make a failing PR pass.
PACKAGE_FLOORS: dict[str, float] = {
    "app/runtime/agent": 80.0,
    "app/services": 84.0,
    "app/core": 84.0,
    "app/retrieval": 77.0,
    "app/evaluation": 85.0,
}


def aggregate(files: Mapping[str, Any]) -> dict[str, tuple[int, int]]:
    """Return covered/total statements per configured package prefix."""
    totals = {prefix: [0, 0] for prefix in PACKAGE_FLOORS}
    for path, payload in files.items():
        rel = str(path).replace("\\", "/")
        summary = payload.get("summary", {})
        for prefix in totals:
            if rel.startswith(f"{prefix}/"):
                totals[prefix][0] += int(summary.get("covered_lines", 0))
                totals[prefix][1] += int(summary.get("num_statements", 0))
                break
    return {prefix: (covered, total) for prefix, (covered, total) in totals.items()}


def failures(
    files: Mapping[str, Any], floors: Mapping[str, float] | None = None
) -> list[str]:
    """Return human-readable failures; empty list means every floor holds."""
    limits = floors if floors is not None else PACKAGE_FLOORS
    totals = aggregate(files)
    problems: list[str] = []
    for prefix, floor in limits.items():
        if prefix not in totals:
            continue
        covered, total = totals[prefix]
        if total == 0:
            problems.append(f"{prefix}: no statements measured (floor {floor:.1f}%)")
            continue
        percent = covered / total * 100
        if percent < floor:
            problems.append(
                f"{prefix}: {percent:.1f}% ({covered}/{total}) < floor {floor:.1f}%"
            )
    return problems


def report_lines(files: Mapping[str, Any], floors: Mapping[str, float] | None = None) -> list[str]:
    limits = floors if floors is not None else PACKAGE_FLOORS
    totals = aggregate(files)
    lines = ["Package coverage floors:"]
    for prefix, floor in limits.items():
        covered, total = totals[prefix]
        percent = covered / total * 100 if total else 0.0
        lines.append(f"  {prefix:<20} {percent:5.1f}% ({covered}/{total}) floor {floor:.1f}%")
    return lines


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "report",
        nargs="?",
        default="coverage.json",
        help="coverage.py JSON report path (default: coverage.json)",
    )
    args = parser.parse_args(argv)
    data = json.loads(Path(args.report).read_text(encoding="utf-8"))
    files = data.get("files", {})
    print("\n".join(report_lines(files)))
    problems = failures(files)
    for problem in problems:
        print(f"FAIL {problem}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
