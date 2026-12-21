"""练习 23 功能验收：从 starter 或 solution 导入 match 实现并跑这些断言。

用法：
  验收参考实现：python3 -m unittest discover -s examples/tutorials/lesson-23-matching/tests -v
  默认是"学生做出来"的验收；实现放在 starter/match.py 时全绿才算过关。
  对照参考实现时改 MATCH_MODULE 指向 solution（或在 README 里用环境变量）。
"""
from __future__ import annotations

import importlib.util
import json
import os
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = json.loads((ROOT / "fixtures" / "case.json").read_text(encoding="utf-8"))

# 学生把实现写在 starter/match.py；想对照答案时设 MATCH_IMPL=solution。
IMPL = os.environ.get("MATCH_IMPL", "starter")
_spec = importlib.util.spec_from_file_location("lesson_match", ROOT / IMPL / "match.py")
match = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(match)


class MatchContract(unittest.TestCase):
    def test_classify_four_states(self):
        self.assertEqual(match.classify(4, [], 3), "unknown")
        self.assertEqual(match.classify(4, ["ev"], 3), "strong")
        self.assertEqual(match.classify(2, ["ev"], 3), "partial")
        self.assertEqual(match.classify(3, ["ev"], 3), "strong")

    def test_baseline_score_and_statuses(self):
        results = match.match_requirements(
            FIXTURE["requirements"], FIXTURE["skills"], set(FIXTURE["confirmed_gaps"]))
        statuses = {row["name"]: row["status"] for row in results}
        self.assertEqual(statuses, FIXTURE["expected"]["statuses"])
        self.assertEqual(match.aggregate_groups(results), FIXTURE["expected"]["score"])

    def test_more_evidence_raises_score(self):
        skills = {**FIXTURE["skills"], **FIXTURE["variants"][0]["patch"]}
        results = match.match_requirements(
            FIXTURE["requirements"], skills, set(FIXTURE["confirmed_gaps"]))
        self.assertEqual(match.aggregate_groups(results), FIXTURE["variants"][0]["expected_score"])
        self.assertEqual(next(r for r in results if r["name"] == "Docker")["status"], "strong")

    def test_same_score_different_action(self):
        results = match.match_requirements(
            FIXTURE["requirements"], FIXTURE["skills"], {"kubernetes", "mcp"})
        self.assertEqual(match.aggregate_groups(results), FIXTURE["variants"][1]["expected_score"])
        mcp = next(r for r in results if r["name"] == "MCP")
        self.assertEqual(mcp["status"], "gap")
        self.assertEqual(mcp["evidence_ids"], [])


if __name__ == "__main__":
    unittest.main()
