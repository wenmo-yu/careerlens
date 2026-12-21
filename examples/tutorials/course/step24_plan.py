"""贯穿练习 24：读第 23 课真实匹配结果，生成学习排期，写入 state/plan.json。

对应课程：tutorials/24-学习排期改一个变量看计划怎么变.md
运行：python3 examples/tutorials/course/step24_plan.py [每周小时数，默认 6]
前置：state/match.json（第 23 课）。
只用标准库；规则与 learning_path.py::build_learning_path 对齐（候选/排序/最多4项/工时/串行）。
"""
from __future__ import annotations

import sys
from math import ceil
from pathlib import Path

_TUTORIALS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_TUTORIALS))
import course.state as state  # noqa: E402

PRACTICE_TASKS = {
    "MCP": ("实现一个带权限校验的 MCP Tool", "工具调用记录与鉴权测试"),
    "Kubernetes": ("把现有服务部署到本地 Kubernetes 集群", "部署清单与健康检查截图"),
    "Docker": ("把项目打包成可复现的容器服务", "Dockerfile 与启动记录"),
    "PostgreSQL": ("为项目设计表结构、迁移与查询", "迁移文件与查询计划"),
}
PREREQUISITES = {"Kubernetes": ("Docker",)}
SHARED_PROJECT = {"Python", "FastAPI", "RAG", "Docker", "PostgreSQL"}


def build_plan(matches: list[dict], *, title: str, weekly_hours: int) -> list[dict]:
    if not 1 <= weekly_hours <= 80:
        raise ValueError("weekly_hours must be between 1 and 80")
    candidates = [item for item in matches if item["status"] in {"gap", "partial"}]
    candidates.sort(key=lambda item: (
        item["priority"] != "required", item["status"] != "gap",
        item.get("level", 0), item["name"],
    ))
    by_name: dict[str, dict] = {}
    for item in candidates:
        prev = by_name.get(item["name"])
        if prev is None or item.get("minimum_level", 3) > prev.get("minimum_level", 3):
            by_name[item["name"]] = item
    ordered: dict[str, dict] = {}

    def place(item: dict) -> None:
        for prereq in PREREQUISITES.get(item["name"], ()):
            prior = by_name.get(prereq)
            if prior and prior.get("level", 0) < 2:
                place(prior)
        ordered[item["name"]] = item

    for candidate in by_name.values():
        place(candidate)
    planned = list(ordered.values())[:4]
    shared = sum(item["name"] in SHARED_PROJECT for item in planned) >= 2
    path: list[dict] = []
    next_week = 1
    for index, item in enumerate(planned, start=1):
        level, target = item.get("level", 0), item.get("minimum_level", 3)
        hours = ((18 if item["priority"] == "required" else 10) if level == 0
                 else (6 + max(0, target - level) * 3))
        weeks = max(1, ceil(hours / weekly_hours))
        practice, artifact = PRACTICE_TASKS.get(
            item["name"], (f"围绕 {item['name']} 做一个最小实践", "项目说明与结果复盘"))
        if shared and item["name"] in SHARED_PROJECT:
            practice = f"在同一个岗位练习项目中{practice}"
        action = "从基础补齐" if level == 0 else f"从现有 Level {level} 继续加强"
        path.append({
            "stage": index, "skill": item["name"], "priority": item["priority"],
            "current_level": level, "target_level": target,
            "estimated_hours": hours, "start_week": next_week, "weeks": weeks,
            "goal": f"面向 {title}，{action} {item['name']}：{practice}，并形成可核验成果。",
            "deliverables": [artifact, "可引用的项目 Evidence"],
            "source_evidence_ids": item.get("evidence_ids", []),
        })
        next_week += weeks
    return path


def main() -> None:
    weekly_hours = int(sys.argv[1]) if len(sys.argv) > 1 else 6
    match = state.read("match")
    matches = match["matches"]
    plan = build_plan(matches, title="AI Agent 开发实习", weekly_hours=weekly_hours)
    state.write("plan", {
        "weekly_hours": weekly_hours,
        "match_score": match["score"],
        "source_match_score": match["score"],
        "stages": plan,
    })
    print(f"写入 {state.path('plan')}：每周 {weekly_hours}h，{len(plan)} 个阶段"
          f"（读自 match.json 分数 {match['score']}%）")
    for step in plan:
        print(f"  第{step['stage']}周段 {step['skill']:<12} "
              f"{step['weeks']}周 × {step['estimated_hours']}h")
    print("OK：改第 23 课证据 → 重跑 step23 → 再跑本课，计划会随之变化。")


if __name__ == "__main__":
    main()
