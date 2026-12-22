"""课程产物 → 最小 Agent 的衔接与中文检索回归。

覆盖四类此前没有验收的承诺：
- 06/07/08 课的 state 产物能被最小 Agent 正确读取，读不到时明确报错；
- 中英混排、口语化提问与不存在技能都能得到正确结果；
- Mock 回答区分命中、无命中与工具失败，不把 0 条说成「综合检索结果」；
- CLI 带上 --state-dir 后真的用学习者的证据回答。
"""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AGENT_DIR))

import main as cli  # noqa: E402
from agent import Agent  # noqa: E402
from model import EchoModel  # noqa: E402
from retrieval import (  # noqa: E402
    DEFAULT_EVIDENCE,
    EvidenceLoadError,
    load_evidence,
    load_evidence_source,
    search,
)

from tools import build_registry, definitions  # noqa: E402

LESSON06 = {
    "user_id": "course-06",
    "evidence_id": "mine",
    "content": "我用 Rust 写过一个课程项目，只在本机演示。",
    "source_type": "self_statement",
    "count": 1,
}
LESSON07 = {
    "user_a_first": "a1",
    "user_a_second": "a1",
    "user_b": "b1",
    "dedup_key": ["user_id", "content_hash"],
    "verified": True,
}
LESSON08 = {
    "source_file": "demo-a.docx",
    "user_id": "course-08",
    "count": 2,
    "blocks": [
        {
            "evidence_id": "blk-0",
            "chunk_index": 0,
            "source_name": "demo-a.docx",
            "content_preview": "演示 A",
        },
        {
            "evidence_id": "blk-1",
            "chunk_index": 1,
            "source_name": "demo-a.docx",
            "content_preview": "我用 Python 做过一个课程项目，只在本机演示。",
        },
    ],
}


def write_state(directory: Path, files: dict[str, object]) -> Path:
    for name, payload in files.items():
        (directory / name).write_text(
            json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    return directory


class StateIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_lesson06_single_evidence_object_is_loaded(self) -> None:
        write_state(self.dir, {"evidence.json": LESSON06})
        source = load_evidence_source(self.dir)
        self.assertEqual(len(source.items), 1)
        self.assertEqual(source.items[0]["evidence_id"], "mine")
        self.assertIn("Rust", source.items[0]["content"])
        self.assertIn("第 06 课证据", source.label)
        self.assertEqual(source.path, self.dir / "evidence.json")

    def test_lesson07_dedup_metadata_is_skipped_with_reason(self) -> None:
        write_state(
            self.dir,
            {"evidence_dedup.json": LESSON07, "evidence.json": LESSON06},
        )
        source = load_evidence_source(self.dir)
        self.assertEqual([item["evidence_id"] for item in source.items], ["mine"])
        self.assertIn("第 06 课证据", source.label)
        self.assertTrue(
            any("evidence_dedup.json" in note and "去重验证结果" in note for note in source.notes),
            source.notes,
        )

    def test_dedup_only_directory_errors_instead_of_falling_back(self) -> None:
        write_state(self.dir, {"evidence_dedup.json": LESSON07})
        with self.assertRaises(EvidenceLoadError) as raised:
            load_evidence(self.dir)
        self.assertIn("去重验证结果", str(raised.exception))
        self.assertIn("没找到可用证据", str(raised.exception))

    def test_missing_directory_errors(self) -> None:
        with self.assertRaises(EvidenceLoadError) as raised:
            load_evidence(self.dir / "does-not-exist")
        self.assertIn("不存在", str(raised.exception))

    def test_empty_directory_errors_instead_of_default_fixture(self) -> None:
        with self.assertRaises(EvidenceLoadError) as raised:
            load_evidence(self.dir)
        self.assertIn("没找到可用证据", str(raised.exception))

    def test_lesson08_block_previews_are_searchable(self) -> None:
        write_state(self.dir, {"blocks.json": LESSON08})
        source = load_evidence_source(self.dir)
        self.assertEqual(len(source.items), 2)
        self.assertIn("第 08 课文档证据块", source.label)
        hits = search("查一下 Python 证据", source.items)
        self.assertEqual(hits[0]["evidence_id"], "blk-1")

    def test_plain_list_and_items_wrapper_formats_still_work(self) -> None:
        write_state(
            self.dir,
            {
                "evidence.json": [
                    {"evidence_id": "raw-1", "content": "我用 Kubernetes 部署过服务。"}
                ]
            },
        )
        self.assertEqual(load_evidence(self.dir)[0]["evidence_id"], "raw-1")
        write_state(
            self.dir,
            {
                "evidence.json": {
                    "items": [
                        {"id": "wrapped-1", "content": "我用 Docker 打包过应用。"}
                    ]
                }
            },
        )
        self.assertEqual(load_evidence(self.dir)[0]["evidence_id"], "wrapped-1")


class RetrievalQueryTests(unittest.TestCase):
    def test_mixed_chinese_english_without_spaces(self) -> None:
        hits = search("查一下Python证据", DEFAULT_EVIDENCE)
        self.assertEqual(hits[0]["evidence_id"], "ev-py-001")

    def test_chinese_bigram_query(self) -> None:
        hits = search("查一下状态管理", DEFAULT_EVIDENCE)
        self.assertEqual(hits[0]["evidence_id"], "ev-py-001")

    def test_colloquial_mixed_query(self) -> None:
        hits = search("我做过哪些Docker项目", DEFAULT_EVIDENCE)
        self.assertEqual(hits[0]["evidence_id"], "ev-doc-002")

    def test_unknown_skill_returns_empty(self) -> None:
        self.assertEqual(search("查一下 Rust 证据", DEFAULT_EVIDENCE), [])

    def test_common_technology_alias_is_normalized(self) -> None:
        hits = search("python3 经验", DEFAULT_EVIDENCE)
        self.assertEqual(hits[0]["evidence_id"], "ev-py-001")

    def test_unrelated_question_returns_empty(self) -> None:
        self.assertEqual(search("今天天气怎么样", DEFAULT_EVIDENCE), [])


class MockAnswerTests(unittest.TestCase):
    def test_hit_answer_cites_evidence_not_echo(self) -> None:
        result = Agent(EchoModel(), build_registry(DEFAULT_EVIDENCE)).ask(
            "查一下 Python 证据"
        )
        self.assertIn("共找到 1 条", result.answer)
        self.assertIn("[ev-py-001]", result.answer)
        self.assertIn("我熟悉 Python", result.answer)
        self.assertEqual(result.turns, 2)

    def test_no_hit_answer_says_cannot_judge(self) -> None:
        result = Agent(EchoModel(), build_registry(DEFAULT_EVIDENCE)).ask(
            "查一下 Rust 证据"
        )
        self.assertIn("共找到 0 条", result.answer)
        self.assertIn("无法判断", result.answer)
        self.assertIn("Rust", result.answer)
        self.assertNotIn("综合检索结果", result.answer)

    def test_custom_state_evidence_is_cited(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            directory = write_state(Path(name), {"evidence.json": LESSON06})
            source = load_evidence_source(directory)
        result = Agent(EchoModel(), build_registry(source.items)).ask("查一下 Rust 证据")
        self.assertIn("[mine]", result.answer)
        self.assertIn("Rust", result.answer)

    def test_tool_error_is_reported_not_hidden(self) -> None:
        messages = [
            {"role": "user", "content": "查一下 Python 证据"},
            {
                "role": "tool",
                "name": "search_evidence",
                "content": {"error": "检索服务不可达"},
            },
        ]
        tools = definitions(build_registry(DEFAULT_EVIDENCE))
        reply = EchoModel().complete(messages, tools)
        self.assertIn("执行失败", reply["content"])
        self.assertIn("检索服务不可达", reply["content"])
        self.assertNotIn("综合检索结果", reply["content"])


class CliStateTests(unittest.TestCase):
    def test_cli_reads_lesson06_state_and_cites_custom_id(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            directory = write_state(Path(name), {"evidence.json": LESSON06})
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = cli.main(
                    ["--mock", "--question", "查一下 Rust 证据", "--state-dir", str(directory)]
                )
        text = out.getvalue()
        self.assertEqual(code, 0)
        self.assertIn("来源：第 06 课证据（evidence.json）", text)
        self.assertIn("证据文件：", text)
        self.assertIn("加载证据 1 条", text)
        self.assertIn("[mine]", text)
        self.assertIn("共找到 1 条", text)

    def test_cli_missing_state_dir_exits_with_clear_error(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            missing = Path(name) / "nope"
            err = io.StringIO()
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = cli.main(
                    ["--mock", "--question", "查一下 Python 证据", "--state-dir", str(missing)]
                )
        self.assertEqual(code, 2)
        self.assertIn("证据加载失败", err.getvalue())
        self.assertIn("不存在", err.getvalue())


if __name__ == "__main__":
    unittest.main()
