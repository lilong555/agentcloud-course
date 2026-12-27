"""Check course evidence offline. The source of live observations is the isolated run."""

from contextlib import redirect_stdout
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import course_requirements as course


class CourseTraceTests(unittest.TestCase):
    def test_an_issue_needs_clickable_links_at_the_expected_revision_and_line(self):
        row = next(r for r in json.loads((course.COURSE / "arcade-trace.json").read_text())
                   if r["story"] == "US-29")
        repo = course.load_catalog()["repository"]
        base = "https://github.com/" + repo
        blob = f"{base}/blob/{row['commit']}"
        body = (f"Given When Then [FR-14]({blob}/docs/course/SRS_v1.1.md#新增故事与验收) "
                f"[图]({blob}/models/arcade/uc-22.mmd) [提交]({base}/commit/{row['commit']}) "
                f"[实现]({blob}/{row['code']}#L89) [验收]({blob}/{row['test']}#L{row['test_line']})")
        item = {"number": row["issue"], "title": "US-29", "assignees": [{"login": "owner"}],
                "labels": [{"name": "story"}, {"name": "P0"}], "milestone": {"title": "M2"}, "body": body}
        with tempfile.TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()):
            path = Path(tmp) / "stories.json"

            def check(*items):
                path.write_text(json.dumps(items))
                course.verify_issues([row], path, repo)

            check(item)
            with self.assertRaisesRegex(AssertionError, "重复"):
                check(item, item)
            for change in [
                {"assignees": []}, {"milestone": {"title": "M1"}}, {"labels": [{"name": "story"}]},
                {"body": body.replace("[FR-14]", "[FR-13]")}, {"body": body.replace("uc-22", "uc-21")},
                {"body": body.replace(row["code"], row["code"] + ".bak")},
                {"body": body.replace("[验收](", "(")}, {"body": body.replace("#L", "#L1")},
            ]:
                with self.subTest(change=change), self.assertRaises(AssertionError):
                    check({**item, **change})

    def test_line_is_checked_in_the_linked_commit(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(course, "ROOT", Path(tmp)), redirect_stdout(io.StringIO()):
            def git(*args):
                return subprocess.check_output(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                                                "-c", "commit.gpgSign=false", *args], cwd=tmp, text=True).strip()

            git("init", "--quiet")
            test = Path(tmp) / "test.txt"
            test.write_text("intro\ncase A\n")
            (Path(tmp) / "code.txt").write_text("implementation\n")
            git("add", "code.txt", "test.txt")
            git("commit", "-qm", "fixture")
            row = dict(story="US-01", commit=git("rev-parse", "HEAD"), code="code.txt",
                       test="test.txt", test_line=2, match="case A")
            test.write_text("case A\n")
            course.verify_history([row])
            for line in (0, 1, 3):
                with self.subTest(line=line), self.assertRaisesRegex(AssertionError, "测试行"):
                    course.verify_history([{**row, "test_line": line}])


class CourseEvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = json.loads((ROOT / "docs/evidence/arcade-acceptance.json").read_text())
        cls.stage = data["isolated"]
        cls.jobs = {job["job"]: job for job in cls.stage["jobs"]}

    def test_beacon_attachment_and_two_rounds(self):
        record = self.stage["beacons"]
        job = self.jobs[record["job"]]
        attachment = (ROOT / "arcade/examples/live-input/beacons.md").read_bytes()
        self.assertEqual(job["attachments"][0]["sha256"], hashlib.sha256(attachment).hexdigest())
        self.assertEqual(job["attachments"][0]["bytes"], len(attachment))
        self.assertEqual([dict(x=a["x"], y=a["y"]) for a in job["actions"] if a["kind"] == "pointer_click"],
                         record["points"])
        self.assertEqual([check["name"] for check in job["checks"] if not check["passed"]], [])
        self.assertEqual((len(job["checks"]), job["modelCalls"], len(job["handoffs"])), (19, 4, 13))
        observed = [(obs["round"], obs["point"], obs["visible"]) for obs in record["observations"]]
        self.assertEqual(observed, [(1, 2, "可玩"), (1, 1, "可玩 · 分数 1"), (1, 1, "可玩 · 分数 1")] +
                         [(1, n, f"可玩 · 分数 {n}") for n in range(2, 6)] +
                         [(1, 6, "挑战成功 · 分数 6"), (2, 6, "可玩"), (2, 1, "可玩 · 分数 1")])

    def test_separate_followup_used_the_same_candidate(self):
        extra = self.stage["separateCustomGame"]
        followup = extra["followUp"]
        self.assertEqual(followup["candidateHash"], self.jobs[extra["job"]]["candidateHash"])
        self.assertTrue(followup["passed"])
        self.assertEqual(len(followup["checks"]), 25)
        self.assertTrue(all(check["passed"] for check in followup["checks"]))

    def test_publication_kept_original_and_survived_restart(self):
        record = self.stage["publication"]
        self.assertEqual(record["before"], {"game": 404, "jobs": 401, "manifest": 404})
        self.assertEqual((record["after"]["game"], record["after"]["manifest"]), (200, 200))
        self.assertEqual(record["authorHit"], record["anonymousHit"])
        self.assertEqual(record["after"]["source"], record["source"])
        original = self.stage["initial"]["samples"]
        current = self.stage["after"]["samples"]
        self.assertTrue(all(sample in current for sample in original))
        published, = [s for s in current if s["game"] == record["workstation"]]
        saved, = [job for job in self.jobs.values() if job["version"] == published["version"]]
        manifest = self.stage["publishedManifest"]
        self.assertEqual((manifest["gameId"], manifest["versionId"]), (saved["game"], saved["version"]))

        # packageBundle hashes the compact manifest, the file list and the pre-cover candidate separately.
        def digest(value):
            raw = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            return hashlib.sha256(raw).hexdigest()

        files = manifest["files"]
        self.assertEqual(digest(manifest), saved["manifestSha256"])
        self.assertEqual(digest(files), manifest["bundleSha256"])
        self.assertEqual(manifest["bundleSha256"], published["bundle"])
        self.assertEqual(digest([f for f in files if f["path"] != manifest["cover"]]), saved["candidateHash"])
        self.assertEqual(sum(f["bytes"] for f in files), manifest["totalBytes"])
        self.assertEqual(len(files), published["files"])
        self.assertEqual(saved["title"], record["after"]["title"])
        self.assertEqual(saved["modelCalls"], 0)
        self.assertEqual({k: v for k, v in self.stage["after"].items() if k != "at"},
                         {k: v for k, v in self.stage["afterRestart"].items() if k != "at"})
