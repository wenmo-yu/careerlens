"""Compare two CareerLens evaluation runs and render a Markdown report.

This script does not run evaluations and does not invent numbers. Feed it the
JSON files produced by `backend/app/evaluation/cli.py` (one for the upstream
baseline, one for your modified implementation). It checks that both runs used
the same dataset and then renders the metric deltas for your report.

Usage (PowerShell, from repository root):
    python eval/compare_runs.py \
      --baseline eval/results/baseline.json \
      --improved eval/results/improved.json \
      --output eval/results/comparison.md

Each input JSON must contain at least: dataset, metrics, and a top-level
`environment` object (git SHA, dataset version, model config, dependency
versions). Missing environment fields are reported as warnings, not filled in.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


def _load(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise SystemExit(f"missing result file: {path}") from exc
    except json.JSONDecodeError as exc:
        raise SystemExit(f"invalid JSON in {path}: {exc}") from exc
    if not isinstance(data, dict):
        raise SystemExit(f"expected a JSON object in {path}")
    return data


def _metric_rows(
    baseline: dict[str, float], improved: dict[str, float]
) -> tuple[list[str], list[str]]:
    """Return markdown rows and warnings for numeric metrics present in both."""
    rows: list[str] = []
    warnings: list[str] = []
    keys = sorted(set(baseline) | set(improved))
    for key in keys:
        before, after = baseline.get(key), improved.get(key)
        if before is None or after is None:
            warnings.append(f"metric {key!r} missing in one run; skipped")
            continue
        if not isinstance(before, (int, float)) or not isinstance(after, (int, float)):
            warnings.append(f"metric {key!r} is not numeric; skipped")
            continue
        delta = after - before
        sign = "+" if delta > 0 else ""
        rows.append(f"| {key} | {before:.4f} | {after:.4f} | {sign}{delta:.4f} |")
    if not rows:
        warnings.append("no comparable numeric metrics found")
    return rows, warnings


def build_report(
    baseline: dict[str, Any], improved: dict[str, Any]
) -> tuple[str, list[str]]:
    warnings: list[str] = []
    b_name = baseline.get("dataset")
    i_name = improved.get("dataset")
    if b_name != i_name:
        warnings.append(
            f"dataset mismatch: baseline={b_name!r}, improved={i_name!r}; "
            "comparison is not valid"
        )

    b_metrics = baseline.get("metrics")
    i_metrics = improved.get("metrics")
    if not isinstance(b_metrics, dict) or not isinstance(i_metrics, dict):
        raise SystemExit("both inputs must contain a 'metrics' object")

    rows, metric_warnings = _metric_rows(b_metrics, i_metrics)
    warnings.extend(metric_warnings)

    b_env = baseline.get("environment") or {}
    i_env = improved.get("environment") or {}
    if not b_env or not i_env:
        warnings.append(
            "environment block missing in one or both runs; "
            "add git SHA / dataset version / model config / dependency versions"
        )

    lines = [
        "## 实验：<你的改造点>",
        "",
        f"- 基线版本：{b_env.get('git_sha', '<填写>')}，数据集：{b_name or '<填写>'}",
        f"- 改造版本：{i_env.get('git_sha', '<填写>')}，数据集：{i_name or '<填写>'}",
        f"- 环境（基线）：{json.dumps(b_env, ensure_ascii=False) if b_env else '<填写>'}",
        f"- 环境（改造）：{json.dumps(i_env, ensure_ascii=False) if i_env else '<填写>'}",
        "",
        "| 指标 | 基线 | 改造后 | 变化 |",
        "| --- | --- | --- | --- |",
        *rows,
        "",
        "### 解读（由你填写）",
        "",
        "- 哪个指标提升？是否达到预期？",
        "- 有没有下降的指标？为什么可以接受，或如何修复？",
        "- 失败案例：列出至少一个基线对、改造错的样例。",
        "",
        "> 本表由 `eval/compare_runs.py` 根据两份真实运行输出生成。"
        "不要手工填入未实际测得的数据；合成集指标不等于真实业务准确率。",
        "",
    ]
    return "\n".join(lines), warnings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--improved", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args(argv)

    baseline = _load(args.baseline)
    improved = _load(args.improved)
    report, warnings = build_report(baseline, improved)

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(report, encoding="utf-8")
        print(f"report written to {args.output}")
    else:
        print(report)

    for warning in warnings:
        print(f"WARNING: {warning}", file=sys.stderr)
    return 1 if any("not valid" in w for w in warnings) else 0


if __name__ == "__main__":
    sys.exit(main())
