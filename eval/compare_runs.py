"""Compare two CareerLens evaluation runs and render a Markdown report.

This script does not run evaluations and does not invent numbers. Feed it the
JSON files produced by `backend/app/evaluation/cli.py` (one for the upstream
baseline, one for your modified implementation). It verifies that both runs
used the *same dataset content* (by SHA256), then renders the metric deltas.

Two categories of metadata are treated differently:

- Controlled variables (must be identical): dataset SHA256, recall_k, case
  count, evaluation thresholds. If these differ, the comparison is invalid.
- Experiment variables (expected to differ, only recorded): git SHA and model
  config. The baseline and the modified run naturally come from different code.

Usage (PowerShell, from repository root):
    python eval/compare_runs.py \
      --baseline eval/results/baseline.json \
      --improved eval/results/improved.json \
      --output eval/results/comparison.md

Each input should contain dataset, dataset_sha256, evaluation_params, metrics,
and an optional `environment` object. Missing fields are reported as warnings,
never filled in.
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


def _controlled_checks(
    baseline: dict[str, Any], improved: dict[str, Any]
) -> tuple[list[str], list[str], bool]:
    """Check variables that must be identical for a valid comparison.

    Returns (summary lines, warnings, verified). ``verified`` is True only when
    every controlled variable is present and identical. A warning containing
    'not valid' makes the command exit non-zero so an invalid report cannot be
    passed off; missing metadata is also unverified and exits non-zero rather
    than being silently treated as a usable comparison.
    """
    lines: list[str] = []
    warnings: list[str] = []
    verified = True

    b_sha = baseline.get("dataset_sha256")
    i_sha = improved.get("dataset_sha256")
    b_name = baseline.get("dataset")
    i_name = improved.get("dataset")

    if b_name != i_name:
        warnings.append(
            f"dataset name mismatch: baseline={b_name!r}, improved={i_name!r}; "
            "comparison is not valid"
        )
        verified = False
    if not b_sha or not i_sha:
        warnings.append(
            "dataset_sha256 missing in one or both runs; regenerate results "
            "with the updated evaluation CLI — comparison is not verified "
            "(historical data only, not a valid experiment conclusion)"
        )
        verified = False
    elif b_sha != i_sha:
        warnings.append(
            f"dataset_sha256 mismatch ({str(b_sha)[:12]} vs {str(i_sha)[:12]}); "
            "same dataset name but different contents: comparison is not valid"
        )
        verified = False
    else:
        lines.append(f"- 数据集指纹（SHA256，须一致）：`{b_sha}`")

    for key in ("recall_k", "case_count", "minimums", "baseline_file"):
        b_params = baseline.get("evaluation_params") or {}
        i_params = improved.get("evaluation_params") or {}
        bv, iv = b_params.get(key), i_params.get(key)
        if bv is None or iv is None:
            warnings.append(
                f"evaluation_params.{key} missing in one or both runs; "
                "comparison is not verified (historical data only)"
            )
            verified = False
        elif bv != iv:
            warnings.append(
                f"controlled variable evaluation_params.{key} differs "
                f"({bv!r} vs {iv!r}); comparison is not valid"
            )
            verified = False
        else:
            lines.append(f"- 控制变量 {key}（须一致）：{bv}")
    return lines, warnings, verified


def build_report(
    baseline: dict[str, Any], improved: dict[str, Any]
) -> tuple[str, list[str], bool]:
    warnings: list[str] = []
    control_lines, control_warnings, verified = _controlled_checks(baseline, improved)
    warnings.extend(control_warnings)

    b_metrics = baseline.get("metrics")
    i_metrics = improved.get("metrics")
    if not isinstance(b_metrics, dict) or not isinstance(i_metrics, dict):
        raise SystemExit("both inputs must contain a 'metrics' object")

    rows, metric_warnings = _metric_rows(b_metrics, i_metrics)
    warnings.extend(metric_warnings)

    b_env = baseline.get("environment") or {}
    i_env = improved.get("environment") or {}
    # Code SHA / model config are experiment variables: they SHOULD differ.
    # We never require them to match, only record them for the report.
    b_sha_code = b_env.get("git_sha", "<填写>")
    i_sha_code = i_env.get("git_sha", "<填写>")
    if b_sha_code == i_sha_code and b_sha_code != "<填写>":
        warnings.append(
            "baseline and improved git_sha are identical; if a code change was "
            "made, confirm the recorded commit is correct"
        )

    lines = [
        "## 实验：<你的改造点 / 受控变量是什么>",
        "",
        "**对照状态：**"
        + (
            "✅ 有效对照 — 受控变量一致，可作为实验结论依据。"
            if verified
            else "⚠️ 指纹缺失对照 — 数据集指纹或受控参数缺失/不一致，"
            "仅供查看历史数据，不能作为有效实验结论。"
        ),
        "",
        "### 受控变量（基线与改造须一致）",
        "",
        *control_lines,
        "",
        "### 实验变量（预期不同，如实记录）",
        "",
        f"- 基线代码 SHA：{b_sha_code}",
        f"- 改造代码 SHA：{i_sha_code}",
        f"- 基线模型/环境：{json.dumps(b_env, ensure_ascii=False) if b_env else '<填写>'}",
        f"- 改造模型/环境：{json.dumps(i_env, ensure_ascii=False) if i_env else '<填写>'}",
        "- 本次只改变的因素：<填写，例如分块长度 800 → 1200，其余不变>",
        "",
        "### 指标对照（由真实运行输出生成，不要手填）",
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
        "数据集指纹或评测参数不一致时命令返回非零退出码；"
        "合成集指标不等于真实业务准确率。",
        "",
    ]
    return "\n".join(lines), warnings, verified


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--improved", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args(argv)

    baseline = _load(args.baseline)
    improved = _load(args.improved)
    report, warnings, verified = build_report(baseline, improved)

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(report, encoding="utf-8")
        print(f"report written to {args.output}")
    else:
        print(report)

    for warning in warnings:
        print(f"WARNING: {warning}", file=sys.stderr)
    # Both an invalid and an unverified comparison must exit non-zero so a
    # report without a verified dataset fingerprint cannot be cited as a result.
    return 0 if verified else 1


if __name__ == "__main__":
    sys.exit(main())
