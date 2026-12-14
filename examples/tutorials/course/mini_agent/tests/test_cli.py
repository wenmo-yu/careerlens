"""CLI 模式与参数校验：默认离线、--mock/--no-mock 互斥、非法轮数拒绝。"""
from __future__ import annotations

import contextlib
import io
import sys
import unittest
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AGENT_DIR))

import main as cli  # noqa: E402


class CliModeTests(unittest.TestCase):
    def parse(self, argv: list[str]):
        return cli.build_parser().parse_args(argv)

    def test_default_is_mock(self):
        self.assertTrue(self.parse([]).mock)

    def test_explicit_mock(self):
        self.assertTrue(self.parse(["--mock"]).mock)

    def test_no_mock_switches_to_real_model(self):
        self.assertFalse(self.parse(["--no-mock"]).mock)

    def test_conflicting_mode_flags_are_rejected(self):
        with contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit) as raised:
                cli.main(["--mock", "--no-mock", "--question", "x"])
        self.assertEqual(raised.exception.code, 2)

    def test_invalid_max_turns_returns_usage_error(self):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            code = cli.main(["--question", "x", "--max-turns", "0"])
        self.assertEqual(code, 2)


if __name__ == "__main__":
    unittest.main()
