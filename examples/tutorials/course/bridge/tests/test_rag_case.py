"""W08/RAG 案例：固定数据集可复跑、单变量对照与真实失败例。"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BRIDGE = Path(__file__).resolve().parents[1]
ROOT = BRIDGE.parents[3]
CASES = BRIDGE / "cases"
for path in (BRIDGE, CASES):
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from rag_query_rewrite import ALIASES, DATASET, MINIMUMS, evaluate  # noqa: E402

RESULTS = BRIDGE / "cases" / "rag_query_rewrite" / "results"


def _load(name: str) -> dict:
    return json.loads((RESULTS / name).read_text(encoding="utf-8"))


class RagRewriteCaseTests(unittest.TestCase):
    def test_dataset_and_minimums_are_fixed(self) -> None:
        saved = _load("baseline.json")
        self.assertEqual(
            hashlib.sha256(DATASET.read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
            saved["dataset_sha256"],
        )
        self.assertEqual(saved["dataset"], "bridge-rewrite-v1")
        self.assertEqual(saved["evaluation_params"]["recall_k"], 1)
        self.assertEqual(saved["evaluation_params"]["case_count"], 5)
        self.assertEqual(
            saved["evaluation_params"]["minimums"],
            json.loads(MINIMUMS.read_text(encoding="utf-8")),
        )

    def test_saved_results_are_reproducible(self) -> None:
        for mode in ("baseline", "improved"):
            with self.subTest(mode=mode):
                fresh = evaluate(mode)
                saved = _load(mode + ".json")
                self.assertEqual(fresh["metrics"], saved["metrics"])
                self.assertEqual(fresh["per_query"], saved["per_query"])
                self.assertEqual(fresh["dataset_sha256"], saved["dataset_sha256"])

    def test_only_query_text_changed_and_failure_example_is_kept(self) -> None:
        baseline, improved = _load("baseline.json"), _load("improved.json")
        for key in ("recall_k", "case_count", "minimums", "baseline_file"):
            self.assertEqual(
                baseline["evaluation_params"][key], improved["evaluation_params"][key]
            )
        self.assertNotEqual(
            baseline["environment"]["strategy"], improved["environment"]["strategy"]
        )
        self.assertEqual(
            baseline["environment"]["rewrite_rules_sha256"],
            improved["environment"]["rewrite_rules_sha256"],
        )
        self.assertIn("服务", ALIASES)  # the deliberately over-broad rule
        before = {row["id"]: row for row in baseline["per_query"]}
        after = {row["id"]: row for row in improved["per_query"]}
        self.assertTrue(before["q5"]["hit"], "baseline must answer q5 correctly")
        self.assertFalse(after["q5"]["hit"], "q5 is the author's real regression example")
        self.assertEqual(after["q3"]["retrieved"], ["ev-deploy"])
        self.assertEqual(baseline["metrics"]["evidence_recall_at_k"], 0.8)
        self.assertEqual(improved["metrics"]["evidence_recall_at_k"], 0.8)
        self.assertEqual(improved["metrics"]["failure_count"], 1)

    @unittest.skipUnless(
        (ROOT / "eval" / "compare_runs.py").is_file(),
        "production eval/compare_runs.py is not part of the standalone bridge",
    )
    def test_compare_runs_accepts_the_fixed_experiment(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "comparison.md"
            result = subprocess.run(
                [
                    sys.executable, "eval/compare_runs.py",
                    "--baseline", str(RESULTS / "baseline.json"),
                    "--improved", str(RESULTS / "improved.json"),
                    "--output", str(output),
                ],
                cwd=ROOT, capture_output=True, text=True, timeout=60, check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            report = output.read_text(encoding="utf-8")
            self.assertIn("0.8000", report)
            self.assertIn("0.0000", report)


if __name__ == "__main__":
    unittest.main()
