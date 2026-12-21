"""练习 23 参考实现：四档匹配判定 + 分组聚合，对齐 jobs.py。

对应课程：tutorials/23-匹配分与缺口.md
只用标准库。学生从 starter/match.py 的同名函数填空起步。
"""
from __future__ import annotations

STATUS_ORDER = {"gap": 0, "unknown": 1, "partial": 2, "strong": 3}
WEIGHT = {"required": 1.0, "preferred": 0.5}
SUPPORT = {"strong": 1.0, "partial": 0.65, "gap": 0.0, "unknown": 0.0}


def classify(level: int, evidence_ids: list[str], minimum_level: int = 3) -> str:
    """无合法证据→unknown；有证据且达标→strong，否则 partial。"""
    if not evidence_ids:
        return "unknown"
    return "strong" if level >= minimum_level else "partial"


def match_requirements(requirements: list[dict], skills: dict, gaps: set[str]) -> list[dict]:
    """逐条判定四档；本人确认缺口优先，保留证据 ID 供下一课计算工时。"""
    results = []
    for row in requirements:
        key = row["name"].strip().casefold()
        skill = skills.get(key)
        ids = skill["evidence_ids"] if skill else []
        level = skill["level"] if skill else 0
        if key in gaps:
            status, ids, level = "gap", [], 0
        else:
            status = classify(level, ids, row["minimum_level"])
        results.append({**row, "status": status, "level": level, "evidence_ids": ids})
    return results


def aggregate_groups(matches: list[dict]) -> float:
    """同组取最强（max），不累加；组权重只算一次。返回百分制分数。"""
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
    return round(100 * earned / denominator, 1) if denominator else 0.0
