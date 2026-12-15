"""W07 最小案例的可运行入口：一条命令走完复盘→确认→学习→成果链。

示例：
    python review_cli.py demo --owner demo-user
    python review_cli.py create --owner demo-user --request-key interview-a \
        --question "面试问：Python 和 Docker 怎么用在服务部署？" \
        --answer "我自述用 Python 写过服务，Docker 跑过容器。"
    python review_cli.py show --owner demo-user --case <case_id>

这是教学实现：只写 bridge/.data/bridge.db，不接触 CareerLens 生产库与画像。
"""
from __future__ import annotations

import argparse
import json
import sys
from typing import Any

from review import (
    ReviewError,
    brief,
    complete_task,
    create_review,
    decide_draft,
    load_review_case,
)
from store import Store


def _print(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def _create(store: Store, args: argparse.Namespace) -> dict[str, Any]:
    return create_review(
        store,
        owner_id=args.owner,
        question=args.question,
        own_answer=args.answer,
        request_key=args.request_key,
        job_id=args.job_id,
        goal_id=args.goal_id,
    )


def _require_case(args: argparse.Namespace, store: Store) -> dict[str, Any]:
    return load_review_case(store, args.owner, args.case)


def _demo(store: Store, args: argparse.Namespace) -> dict[str, Any]:
    case = _create(store, argparse.Namespace(
        owner=args.owner,
        question="面试问：Python 与 Docker 在服务部署里各负责什么？",
        answer="我自述用 Python 写过服务，Docker 跑过容器；Kubernetes 还没做过。",
        request_key=args.request_key,
        job_id=None,
        goal_id=None,
    ))
    steps = [{"step": "create", **brief(case)}]
    pending = [row for row in case["drafts"] if row["status"] == "pending"]
    if not pending:
        steps.append({"step": "stop", "reason": "没有可确认的任务草稿"})
        return {"steps": steps, "note": "未进入生产功能；提案只保留为草稿。"}

    confirmed = decide_draft(
        store, args.owner, case["id"], pending[0]["id"], "confirm",
        expected_revision=case["revision"],
    )
    steps.append({"step": "confirm", **brief(confirmed)})
    task = confirmed["tasks"][0]
    done = complete_task(
        store, args.owner, case["id"], task["id"],
        expected_revision=confirmed["revision"],
        artifact="本地练习：用 Python 写健康检查接口，Docker 打包并运行。",
        evidence_ids=["ev-py-001", "ev-doc-002"],
        confirmed_by_user=True,
    )
    steps.append({"step": "complete", **brief(done)})
    return {
        "steps": steps,
        "note": "画像更新提案仍是 pending/applied=false；未写生产库、未自动写入能力事实。",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="教学面试复盘闭环（不写生产库）")
    sub = parser.add_subparsers(dest="command", required=True)

    def owner_flag(command: argparse.ArgumentParser) -> None:
        command.add_argument("--owner", required=True)

    demo = sub.add_parser("demo", help="用固定虚构面试记录走完整链条")
    owner_flag(demo)
    demo.add_argument("--request-key", default="interview-demo")

    create = sub.add_parser("create", help="新建复盘（相同 request key 会去重）")
    owner_flag(create)
    create.add_argument("--request-key", required=True)
    create.add_argument("--question", required=True)
    create.add_argument("--answer", required=True)
    create.add_argument("--job-id", default=None)
    create.add_argument("--goal-id", default=None)

    show = sub.add_parser("show", help="读取一份复盘")
    owner_flag(show)
    show.add_argument("--case", required=True)

    decide = sub.add_parser("decide", help="确认 / 编辑 / 拒绝 / 删除草稿")
    owner_flag(decide)
    decide.add_argument("--case", required=True)
    decide.add_argument("--draft", required=True)
    decide.add_argument("--action", required=True, choices=["confirm", "edit", "reject", "delete"])
    decide.add_argument("--expected-revision", required=True, type=int)
    decide.add_argument("--title", default=None)
    decide.add_argument("--goal", default=None)
    decide.add_argument("--verification", default=None)

    finish = sub.add_parser("complete", help="用已有证据确认成果")
    owner_flag(finish)
    finish.add_argument("--case", required=True)
    finish.add_argument("--task", required=True)
    finish.add_argument("--expected-revision", required=True, type=int)
    finish.add_argument("--artifact", required=True)
    finish.add_argument("--evidence", nargs="+", required=True)

    args = parser.parse_args()
    store = Store()
    try:
        if args.command == "demo":
            result = _demo(store, args)
        elif args.command == "create":
            result = _create(store, args)
        elif args.command == "show":
            result = _require_case(args, store)
        elif args.command == "decide":
            edits = {
                key: getattr(args, key)
                for key in ("title", "goal", "verification")
                if getattr(args, key) is not None
            }
            result = decide_draft(
                store, args.owner, args.case, args.draft, args.action,
                expected_revision=args.expected_revision, edits=edits,
            )
        else:
            result = complete_task(
                store, args.owner, args.case, args.task,
                expected_revision=args.expected_revision,
                artifact=args.artifact, evidence_ids=args.evidence,
                confirmed_by_user=True,
            )
    except ReviewError as exc:
        _print({"error": str(exc)})
        return 2
    _print(result)
    return 0


if __name__ == "__main__":
    sys.exit(main())
