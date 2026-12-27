import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from calculator_agent import calculate, solve
from function_calling import score
from qwen import receipt
from simple_claude_agent import Workspace, create


def silence(**_):
    pass


def replay(*turns):
    responses = iter(turns)

    def ask(*_, **kwargs):
        item = next(responses)
        if isinstance(item, str):
            return item, {}
        name, args = item
        assert name in [t["name"] for t in kwargs["tools"]]
        return {"type": "function_call", "call_id": "record", "name": name,
                "arguments": json.dumps(args)}, {}

    return ask


class CalculatorTest(unittest.TestCase):
    def test_call_result_is_bound_to_id(self):
        self.assertEqual(receipt({"call_id": "a"}, score(7, 12)), {
            "type": "function_call_output", "call_id": "a", "output": "84"})
        for invalid in (True, -1, 1001, "7"):
            with self.assertRaises(ValueError):
                score(invalid, 1)

    def test_text_protocol_recovers_after_division_by_zero(self):
        ask = replay('<tool>{"op":"div","a":6,"b":0}</tool>',
                     '<tool>{"op":"div","a":6,"b":2}</tool>',
                     '<final_result>3</final_result>')
        events = []
        self.assertEqual(solve("6/2", ask=ask, output=lambda **row: events.append(row)), 3)
        self.assertIn("ZeroDivisionError", events[-1]["messages"][2]["content"])

    def test_result_requires_evidence_and_has_a_limit(self):
        for invalid in ('<final_result>1</final_result>', '<tool>{}</tool><tool>{}</tool>',
                        '<tool>{"op":"eval","a":3,"b":4}</tool>', '<tool>?</tool>'):
            with self.subTest(invalid=invalid), self.assertRaises(RuntimeError):
                solve("1", ask=replay(invalid), max_iterations=1, output=silence)
        with self.assertRaises(RuntimeError):
            solve("1+2", ask=replay('<tool>{"op":"add","a":1,"b":2}</tool>',
                                    '<final_result>4</final_result>'),
                  max_iterations=2, output=silence)

    def test_numeric_bounds(self):
        self.assertEqual(calculate("sub", 100, 1), 99)
        self.assertEqual(calculate("mul", 4, 5), 20)
        for value in (True, "1", float("inf"), float("nan"), 10**13):
            with self.assertRaises(ValueError):
                calculate("add", value, 2)
        with self.assertRaises(ValueError):
            calculate("mul", 10**10, 1000)


class AssistantTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.work = Workspace(self.root, "任务书")

    def test_workspace(self):
        self.assertEqual(self.work.read_file("brief.md"), "任务书")
        self.work.write_to_file("game.js", "let a = 3")
        self.assertEqual(self.work.read_file("game.js"), "let a = 3")
        self.assertNotEqual(self.work.directory, Workspace(self.root, "另一次").directory)
        for path in ("../game.js", "/etc/passwd", ".env", "brief.md", "foo/bar.txt"):
            with self.assertRaises(ValueError):
                self.work.write_to_file(path, "bad")
        with self.assertRaises(ValueError):
            self.work.write_to_file("file.txt", "中" * 22000)
        outside = self.root / "other.txt"
        outside.write_text("private")
        (self.work.directory / "link.txt").symlink_to(outside)
        (self.work.directory / "hard.txt").hardlink_to(outside)
        for link in ("hard.txt", "link.txt"):
            with self.assertRaises(ValueError):
                self.work.read_file(link)
            with self.assertRaises(ValueError):
                self.work.write_to_file(link, "bad")
        self.assertEqual(outside.read_text(), "private")

    def test_rejection_and_eof_never_spawn_a_process(self):
        self.work.write_to_file("game.js", "let x")
        with patch("simple_claude_agent.subprocess.run") as run:
            for cmd in ("node game.js", "node --check game.js && pwd", "ls"):
                with self.assertRaises(ValueError):
                    self.work.run_terminal_command(cmd, confirm=lambda _: True)
            with patch("builtins.input", side_effect=EOFError):
                result = self.work.run_terminal_command("node --check game.js", confirm=lambda _: input())
                self.assertFalse(result["executed"])
            run.assert_not_called()

    def test_confirmation_is_for_one_check_only(self):
        self.work.write_to_file("game.js", 'throw Error("检查语法时不应执行")')
        self.assertEqual(self.work.run_terminal_command("node --check game.js",
                                                       confirm=lambda _: True)["exit"], 0)
        self.assertIn("game.js", self.work.confirmed)
        self.work.write_to_file("game.js", "let = ;")
        self.assertNotIn("game.js", self.work.confirmed)
        self.assertNotEqual(self.work.run_terminal_command("node --check game.js",
                                                          confirm=lambda _: True)["exit"], 0)
        self.assertNotIn("game.js", self.work.confirmed)

    def test_decline_keeps_generated_files(self):
        ask = replay(("read_file", {"path": "brief.md"}),
                     ("write_to_file", {"path": "index.html", "content": "<canvas></canvas>"}),
                     ("write_to_file", {"path": "style.css", "content": "canvas{}"}),
                     ("write_to_file", {"path": "game.js", "content": "let score = 0"}),
                     ("run_terminal_command", {"command": "node --check game.js"}))
        with patch("simple_claude_agent.subprocess.run") as run:
            status = create(self.work, "test", ask=ask, confirm=lambda _: False, output=silence)
            run.assert_not_called()
        self.assertEqual(status, "saved_without_check")
        self.assertEqual(self.work.read_file("game.js"), "let score = 0")
