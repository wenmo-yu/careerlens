"""练习 23 起点：在这里自己实现四档匹配判定与分组聚合。

对应课程：tutorials/23-匹配分与缺口.md
目标：把下面三个函数填完，让 tests/test_match.py 全绿。
提示：完整规则见课文第二层（judge）与第三层（aggregate_groups），或对照 solution/。
"""
from __future__ import annotations

STATUS_ORDER = {"gap": 0, "unknown": 1, "partial": 2, "strong": 3}
WEIGHT = {"required": 1.0, "preferred": 0.5}
SUPPORT = {"strong": 1.0, "partial": 0.65, "gap": 0.0, "unknown": 0.0}


def classify(level: int, evidence_ids: list[str], minimum_level: int = 3) -> str:
    """无合法证据时返回什么？有证据但等级不够呢？刚达标算 strong 还是 partial？"""
    raise NotImplementedError("TODO：对照 jobs.py::classify_match 实现")


def match_requirements(requirements: list[dict], skills: dict, gaps: set[str]) -> list[dict]:
    """逐条要求判四档。本人确认缺口要排第一；结果要带 evidence_ids 给下一课。"""
    raise NotImplementedError("TODO：对照课文第二层的 judge() 实现")


def aggregate_groups(matches: list[dict]) -> float:
    """把结果按组聚合算分。同组取最强还是累加？权重必需/加分各是多少？"""
    raise NotImplementedError("TODO：对照 jobs.py::aggregate_groups 实现")
