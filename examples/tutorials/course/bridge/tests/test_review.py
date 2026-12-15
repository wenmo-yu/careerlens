"""W07 教学案例：复盘→确认→成果→提案草稿的最小闭环（不写生产库）。"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

BRIDGE = Path(__file__).resolve().parents[1]
if str(BRIDGE) not in sys.path:
    sys.path.insert(0, str(BRIDGE))

from review import (  # noqa: E402
    ReviewError,
    complete_task,
    create_review,
    decide_draft,
    extract_topics,
    load_review_case,
)
from store import Store  # noqa: E402

QUESTION = "面试问：Python 与 Docker 在服务部署里各负责什么？"
ANSWER = "我自述用 Python 写过服务，Docker 跑过容器；Kubernetes 还没做过。"


class ReviewTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.store = Store(Path(self.tmp.name) / "bridge.db")

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def _create(self, owner: str = "owner-a", key: str = "interview-a", **extra):
        return create_review(
            self.store, owner_id=owner, question=QUESTION, own_answer=ANSWER,
            request_key=key, **extra,
        )

    def test_topics_keep_original_quotes_and_sources(self) -> None:
        topics = extract_topics(QUESTION, ANSWER)
        names = {row["name"] for row in topics}
        self.assertIn("Python", names)
        self.assertIn("Docker", names)
        self.assertIn("Kubernetes", names)
        for row in topics:
            source = QUESTION if row["source"] == "interview_question" else ANSWER
            self.assertIn(row["quote"], source)
            self.assertIn(row["source_kind"], {"interview_prompt", "user_self_report"})
            self.assertFalse(row["needs_human"])

    def test_create_links_evidence_without_claiming_capability(self) -> None:
        case = self._create()
        self.assertIsNone(case["event"]["job_context"])
        by_topic = {row["topic"]["name"]: row for row in case["drafts"]}
        for name in ("Python", "Docker"):
            draft = by_topic[name]
            self.assertEqual(draft["status"], "pending")
            task = draft["task_draft"]
            self.assertEqual(task["confirmation"], "unconfirmed")
            self.assertEqual(task["capability_claim"], "none")
            self.assertTrue(task["evidence_ids"])
            for ref in draft["evidence_refs"]:
                self.assertIn(ref["reference_check"], {"exact_quote", "reference_only"})
                self.assertIn(ref["evidence_id"], {"ev-py-001", "ev-doc-002"})
        # Kubernetes is mentioned in the answer but has no evidence in the fixture.
        self.assertEqual(by_topic["Kubernetes"]["status"], "rejected_no_evidence")
        self.assertEqual(case["tasks"], [])

    def test_duplicate_request_key_dedups_but_rejects_changed_payload(self) -> None:
        first = self._create()
        again = self._create()
        self.assertTrue(again["dedup"])
        self.assertEqual(first["id"], again["id"])
        with self.assertRaisesRegex(ReviewError, "request_key_conflict"):
            create_review(
                self.store, owner_id="owner-a", question=QUESTION,
                own_answer="不同的自述内容", request_key="interview-a",
            )
        self.assertEqual(len(self.store.review_cases("owner-a")), 1)

    def test_unparsed_and_no_evidence_topics_never_produce_tasks(self) -> None:
        unparsed = create_review(
            self.store, owner_id="owner-a", question="请谈谈你的项目经历",
            own_answer="说了很多但没有可定位的技能名", request_key="unparsed",
        )
        self.assertEqual(unparsed["drafts"][0]["status"], "needs_human")
        self.assertIsNone(unparsed["drafts"][0]["task_draft"])
        with self.assertRaisesRegex(ReviewError, "no_task_draft"):
            decide_draft(
                self.store, "owner-a", unparsed["id"], "d1", "confirm",
                expected_revision=unparsed["revision"],
            )

        no_hit = create_review(
            self.store, owner_id="owner-a", question=QUESTION, own_answer=ANSWER,
            request_key="no-hit", retriever=lambda _query, _items: [],
        )
        for draft in no_hit["drafts"]:
            self.assertEqual(draft["status"], "rejected_no_evidence")
            self.assertIsNone(draft["task_draft"])
        self.assertEqual(no_hit["tasks"], [])

    def test_confirm_with_edits_creates_one_task_and_repeat_is_idempotent(self) -> None:
        case = self._create()
        draft = case["drafts"][0]
        confirmed = decide_draft(
            self.store, "owner-a", case["id"], draft["id"], "confirm",
            expected_revision=case["revision"], edits={"title": "自定义练习标题"},
        )
        task = confirmed["tasks"][0]
        self.assertEqual(task["title"], "自定义练习标题")
        self.assertEqual(task["status"], "待开始")
        self.assertEqual(task["confirmation"], "confirmed_by_user")
        self.assertEqual(task["capability_claim"], "none")
        self.assertEqual(confirmed["drafts"][0]["status"], "confirmed")
        repeat = decide_draft(
            self.store, "owner-a", case["id"], draft["id"], "confirm",
            expected_revision=confirmed["revision"],
        )
        self.assertTrue(repeat["dedup"])
        self.assertEqual(len(repeat["tasks"]), 1)

    def test_reject_and_delete_do_not_create_or_keep_pending_tasks(self) -> None:
        case = self._create()
        rejected = decide_draft(
            self.store, "owner-a", case["id"], "d2", "reject",
            expected_revision=case["revision"],
        )
        self.assertEqual(rejected["drafts"][1]["status"], "rejected")
        self.assertEqual(rejected["tasks"], [])
        deleted = decide_draft(
            self.store, "owner-a", case["id"], "d1", "delete",
            expected_revision=rejected["revision"],
        )
        self.assertEqual(deleted["drafts"][0]["status"], "deleted")
        self.assertEqual(deleted["tasks"], [])
        with self.assertRaisesRegex(ReviewError, "draft_not_found"):
            decide_draft(
                self.store, "owner-a", case["id"], "d1", "confirm",
                expected_revision=deleted["revision"],
            )

    def test_duplicate_skill_across_cases_only_suggests_link(self) -> None:
        first = self._create(key="case-one")
        confirmed = decide_draft(
            self.store, "owner-a", first["id"], "d1", "confirm",
            expected_revision=first["revision"],
        )
        second = self._create(key="case-two")
        blocked = decide_draft(
            self.store, "owner-a", second["id"], "d1", "confirm",
            expected_revision=second["revision"],
        )
        self.assertEqual(blocked["drafts"][0]["status"], "needs_link_decision")
        self.assertEqual(blocked["tasks"], [])
        self.assertIsNotNone(blocked["drafts"][0]["duplicate_suggestion"])
        linked = decide_draft(
            self.store, "owner-a", second["id"], "d1", "confirm",
            expected_revision=blocked["revision"], link_to_existing=True,
        )
        self.assertEqual(len(linked["tasks"]), 1)
        self.assertEqual(
            linked["tasks"][0]["linked_suggestion"]["task_id"],
            confirmed["tasks"][0]["id"],
        )
        # The linked case stays untouched.
        self.assertEqual(
            load_review_case(self.store, "owner-a", first["id"])["revision"],
            confirmed["revision"],
        )

    def test_completion_needs_manual_confirmation_and_known_evidence(self) -> None:
        case = self._create()
        confirmed = decide_draft(
            self.store, "owner-a", case["id"], "d1", "confirm",
            expected_revision=case["revision"],
        )
        task_id = confirmed["tasks"][0]["id"]
        with self.assertRaisesRegex(ReviewError, "manual_confirmation_required"):
            complete_task(
                self.store, "owner-a", case["id"], task_id,
                expected_revision=confirmed["revision"], artifact="交付物",
                evidence_ids=["ev-py-001"], confirmed_by_user=False,
            )
        with self.assertRaisesRegex(ReviewError, "unknown_evidence"):
            complete_task(
                self.store, "owner-a", case["id"], task_id,
                expected_revision=confirmed["revision"], artifact="交付物",
                evidence_ids=["ev-not-real"], confirmed_by_user=True,
            )
        done = complete_task(
            self.store, "owner-a", case["id"], task_id,
            expected_revision=confirmed["revision"],
            artifact="本地练习代码与容器运行截图",
            evidence_ids=["ev-py-001", "ev-doc-002"], confirmed_by_user=True,
        )
        self.assertEqual(done["tasks"][0]["status"], "已完成")
        self.assertEqual(done["achievements"][0]["confirmation"], "confirmed_by_user")
        self.assertFalse(done["achievements"][0]["applied_to_profile"])
        self.assertEqual(done["proposals"][0]["status"], "pending")
        self.assertFalse(done["proposals"][0]["applied"])
        repeat = complete_task(
            self.store, "owner-a", case["id"], task_id,
            expected_revision=done["revision"], artifact="重复提交",
            evidence_ids=["ev-py-001"], confirmed_by_user=True,
        )
        self.assertTrue(repeat["dedup"])
        self.assertEqual(len(repeat["proposals"]), 1)

    def test_owner_isolation_and_revision_cas(self) -> None:
        case = self._create(owner="owner-a")
        self.assertIsNone(self.store.review_case("owner-b", case["id"]))
        with self.assertRaisesRegex(ReviewError, "review_not_found"):
            load_review_case(self.store, "owner-b", case["id"])
        with self.assertRaisesRegex(ReviewError, "revision_conflict"):
            decide_draft(
                self.store, "owner-a", case["id"], "d1", "reject",
                expected_revision=case["revision"] + 1,
            )

    def test_cli_demo_writes_only_to_configured_teaching_db(self) -> None:
        env = dict(os.environ, BRIDGE_DB=str(Path(self.tmp.name) / "cli.db"))
        result = subprocess.run(
            [sys.executable, "review_cli.py", "demo", "--owner", "cli-user",
             "--request-key", "cli-interview"],
            cwd=BRIDGE, env=env, capture_output=True, text=True, timeout=60, check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertEqual([step["step"] for step in payload["steps"][:3]], [
            "create", "confirm", "complete",
        ])
        self.assertEqual(payload["steps"][-1]["proposals"][0]["applied"], False)
        self.assertIn("未写生产库", payload["note"])
        self.assertFalse((BRIDGE / ".data").exists())


if __name__ == "__main__":
    unittest.main()
