"""贯穿练习 23：真实算出四档匹配结果与分数，产出写入 state/match.json。

对应课程：tutorials/23-匹配分与缺口.md
运行：python3 examples/tutorials/course/step23_match.py
前置：state/jd.json（第 22 课）与 state/profile.json（第 18 课）。若缺夹具，脚本用内置固定输入。
只用 Python 标准库，不导入 backend/app；规则与 jobs.py::classify_match / aggregate_groups 对齐。
"""
from __future__ import annotations

import sys
from pathlib import Path

_TUTORIALS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(_TUTORIALS))
import course.state as state  # noqa: E402

# 固定夹具：与第 23 课文「自己算一遍开头的例子」一致，保证可独立重跑、结果确定。
REQUIREMENTS = [
    {"name": "Python", "priority": "required", "minimum_level": 3, "id": "r-py"},
    {"name": "Docker", "priority": "required", "minimum_level": 3,
     "id": "r-docker", "alternative_group": "deploy"},
    {"name": "Podman", "priority": "required", "minimum_level": 3,
     "id": "r-podman", "alternative_group": "deploy"},
    {"name": "MCP", "priority": "preferred", "minimum_level": 3, "id": "r-mcp"},
    {"name": "Kubernetes", "priority": "preferred", "minimum_level": 3, "id": "r-k8s"},
]
SKILLS = {
    "python": {"level": 4, "evidence_ids": ["ev-py-1", "ev-py-2"]},
    "docker": {"level": 2, "evidence_ids": ["ev-docker-1"]},
}
CONFIRMED_GAPS = {"kubernetes"}
STATUS_ORDER = {"gap": 0, "unknown": 1, "partial": 2, "strong": 3}
WEIGHT = {"required": 1.0, "preferred": 0.5}
SUPPORT = {"strong": 1.0, "partial": 0.65, "gap": 0.0, "unknown": 0.0}


def classify(level: int, evidence_ids: list[str], minimum_level: int) -> str:
    """与 jobs.py::classify_match 对齐：无合法证据→unknown，刚达标算 strong。"""
    if not evidence_ids:
        return "unknown"
    return "strong" if level >= minimum_level else "partial"


def judge(row: dict, skills: dict, gaps: set[str]) -> dict:
    key = row["name"].strip().casefold()
    skill = skills.get(key)
    ids = skill["evidence_ids"] if skill else []
    level = skill["level"] if skill else 0
    if key in gaps:
        status, ids, level = "gap", [], 0
    else:
        status = classify(level, ids, row["minimum_level"])
    return {**row, "status": status, "level": level, "evidence_ids": ids}


def aggregate(matches: list[dict]) -> tuple[float, dict]:
    """同组取最强（max），组权重只算一次；与 jobs.py::aggregate_groups 对齐。"""
    by_group: dict[str, list[dict]] = {}
    for row in matches:
        key = row.get("alternative_group") or row["id"] or row["name"].casefold()
        by_group.setdefault(key, []).append(row)
    earned = denominator = 0.0
    for members in by_group.values():
        required = any(item["priority"] == "required" for item in members)
        strongest = max(members, key=lambda item: STATUS_ORDER[item["status"]])
        weight = WEIGHT["required"] if required else WEIGHT["preferred"]
        earned += weight * SUPPORT[strongest["status"]]
        denominator += weight
    score = round(100 * earned / denominator, 1) if denominator else 0.0
    return score, {"earned": earned, "denominator": denominator, "groups": len(by_group)}


def load_inputs() -> tuple[list[dict], dict, set[str]]:
    """优先读前课产出；缺失时用内置夹具，保证本课可独立运行。"""
    try:
        jd = state.read("jd")
        requirements = (jd["requirements"] if isinstance(jd, dict)
                        and "requirements" in jd else REQUIREMENTS)
    except FileNotFoundError:
        requirements = REQUIREMENTS
    skills, gaps = dict(SKILLS), set(CONFIRMED_GAPS)
    try:
        profile = state.read("profile")
        if isinstance(profile, dict):
            read_skills = {
                item["name"].strip().casefold(): item
                for item in profile.get("items", []) if "level" in item
            }
            if read_skills:
                skills = read_skills
            if profile.get("confirmed_gaps"):
                gaps = set(profile["confirmed_gaps"])
    except FileNotFoundError:
        pass
    return requirements, skills, gaps


def main() -> None:
    requirements, skills, gaps = load_inputs()
    matches = [judge(row, skills, gaps) for row in requirements]
    score, breakdown = aggregate(matches)
    # 真实计算结果落盘：下一课直接读 matches 生成计划。
    state.write("match", {
        "score": score,
        "matches": matches,
        "breakdown": breakdown,
        "score_meaning": "evidence coverage for THIS jd, not ability or hire probability",
    })
    print(f"写入 {state.path('match')}：分数 {score}%，{len(matches)} 项四档结果")
    for row in matches:
        print(f"  {row['name']:<12} {row['status']:<8} level={row['level']}")
    print("OK：这是真实算出的结果，第 24 课将读取 matches 生成计划。")


if __name__ == "__main__":
    main()
