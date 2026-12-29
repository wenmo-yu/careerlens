"""最小 Agent 应用 CLI：python3 mini_agent/main.py --question "有 Python 证据吗" --mock

默认 --mock 用确定性模型，无密钥、可离线复跑。去掉 --mock 时读取环境变量
AGENT_MODEL_URL / AGENT_MODEL_KEY / AGENT_MODEL_NAME 调 OpenAI 兼容模型。
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

# 既能 `python3 mini_agent/main.py`，也能 `python3 -m course.mini_agent.main`
sys.path.insert(0, str(Path(__file__).resolve().parent))

from agent import Agent  # noqa: E402
from model import build_model  # noqa: E402
from retrieval import EvidenceLoadError, load_evidence_source  # noqa: E402

from tools import build_registry  # noqa: E402


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="最小可运行 Agent 教学应用")
    parser.add_argument("--question", help="要问的问题；不传则进入交互模式")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--mock",
        dest="mock",
        action="store_true",
        default=True,
        help="用确定性模型（默认，离线）",
    )
    mode.add_argument(
        "--no-mock",
        dest="mock",
        action="store_false",
        help="使用真实模型（需环境变量）；与 --mock 互斥",
    )
    parser.add_argument("--max-turns", type=int, default=5, help="最多工具轮数，默认 5")
    parser.add_argument(
        "--state-dir",
        type=Path,
        default=None,
        help=(
            "可选：读课程 state/ 目录里的 evidence.json / evidence_dedup.json / blocks.json；"
            "不传则用内置示例证据，显式传入但读不到会报错"
        ),
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    use_mock = args.mock
    try:
        model = build_model(use_mock)
    except ValueError as exc:
        print(f"模型配置错误：{exc}", file=sys.stderr)
        return 2
    if args.max_turns < 1:
        print("--max-turns 必须 >= 1", file=sys.stderr)
        return 2

    try:
        source = load_evidence_source(args.state_dir)
    except EvidenceLoadError as exc:
        print(f"证据加载失败：{exc}", file=sys.stderr)
        return 2
    registry = build_registry(source.items)
    agent = Agent(model, registry, max_turns=args.max_turns)

    model_label = "mock" if use_mock else "真实"
    print(
        f"加载证据 {len(source.items)} 条 | 来源：{source.label} "
        f"| 模型：{model_label} | 工具：{', '.join(registry)}"
    )
    if source.path is not None:
        print(f"证据文件：{source.path}")
    for note in source.notes:
        print(f"已跳过：{note}")
    if args.question:
        questions = [args.question]
    else:
        print("输入问题（空行或 Ctrl+C 退出）。")
        questions = iter(lambda: input("> "), "")  # type: ignore[assignment]

    try:
        for question in questions:
            if not question.strip():
                break
            result = agent.ask(question)
            print(f"\n答复：{result.answer}")
            print(
                f"[turns={result.turns} tool_calls={','.join(result.tool_calls) or '-'} "
                f"stopped_by={result.stopped_by}]"
            )
            if args.question:
                break
    except KeyboardInterrupt:
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
