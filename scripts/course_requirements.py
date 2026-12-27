#!/usr/bin/env python3
"""Render and validate the course requirement baseline using the story catalog."""

import argparse
import json
import re
import subprocess
from pathlib import Path

from course_models import load_models, model_link, references, validate_models

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT / "docs/course"
CATALOG = COURSE / "requirements.json"


def load_catalog():
    return json.loads(CATALOG.read_text(encoding="utf-8"))


def issue_body(story, repository):
    base = f"https://github.com/{repository}/blob/900b08776ba245b853f1114606d3506e2868349d/docs/course"
    lines = [
        f"作为：{story['role']}。",
        f"我想：{story['want']}。",
        f"以便：{story['benefit']}。",
        "",
        f"故事：{story['id']}；需求：{'、'.join(story['requirement_ids'])}；"
        f"用例：{'、'.join(story['use_cases'])}；优先级：{story['priority']}。",
        "",
        f"负责人：@{story['assignee']}。",
        f"现有基础与课程交付：{story['implementation']}。",
        "",
        "## 验收条件",
    ]
    for index, acceptance in enumerate(story["acceptance"], 1):
        lines.extend([
            "",
            f"场景 {index}",
            f"- Given：{acceptance['given']}。",
            f"- When：{acceptance['when']}。",
            f"- Then：{acceptance['then']}。",
        ])
    lines.extend([
        "",
        "## 调研与技术依据",
        "",
        " · ".join(
            f"[{evidence}]({base}/EVIDENCE.md)" for evidence in story["evidence"]
        ),
        "",
        "EV-01 为用户需求假设；访谈、问卷与试用结论随真实采集补充。"
        "本条记录需求与验收，完成状态以实际实现和验证为准。",
        "",
        f"[SRS]({base}/SRS.md) · [用例]({base}/USE_CASES.md) · "
        f"[追溯矩阵]({base}/TRACEABILITY.md) · [变更通道]({base}/CHANGE_CONTROL.md)",
    ])
    return "\n".join(lines) + "\n"


def story_link(story, repository):
    number = story.get("issue_number")
    if number:
        return f"[{story['id']} #{number}](https://github.com/{repository}/issues/{number})"
    return story["id"]


def story_anchor(story):
    return re.sub(r"[^\w\- ]", "", f"{story['id']} {story['title']}".lower()).replace(" ", "-")


def delivery_trace(data):
    rows = json.loads((COURSE / "arcade-trace.json").read_text(encoding="utf-8"))
    srs = (COURSE / "SRS_v1.1.md").read_text(encoding="utf-8")
    baseline = {s["id"]: s for s in data["stories"]}
    stories = {key: s["issue_number"] for key, s in baseline.items()}
    current = re.findall(r"^\| (US-\d+) · (M[12]) \[#(\d+)\].*?\| (FR-\d+) · \[(UC-\d+)\]", srs, re.M)
    assert current, "游戏工位故事表缺失"
    for key, scope, issue, req, case in current:
        assert key not in stories
        stories[key] = int(issue)
        assert any((r["story"], r["scope"], r["requirement"], r["use_case"]) == (key, scope, req, case)
                   for r in rows), f"{key} 交付映射与需求表不一致"
    assert len(rows) == len(stories) == len(set(stories.values()))
    assert {row["story"]: row["issue"] for row in rows} == stories, "故事与 GitHub Issue 应一一对应"
    base = "https://github.com/" + data["repository"]
    lines = [
        "## 游戏工位交付追溯", "",
        "每行给出一个可抽查的实现与测试入口。M1、M2 对应本次课程工作，v1.0 行定位原型的历史依据。"
        "沿用范围、部分覆盖和归档提案见[逐项影响](SRS_v1.1.md#基线故事逐项影响)。"
        "测试列写明实际核对的行为，用户试用单独见[调研记录](RESEARCH_REPORT.md)。", "",
        "点击验收入口可直达该提交中的测试行。使用 `python3 scripts/course_requirements.py check --published` "
        "检查当前文件与[追溯数据](arcade-trace.json)。完整 Git 仓库可加 `--history` 核对提交与测试行。"
        "[在线 Issue 核对方法](README.md#逐条核对故事)。", "",
        "| 故事与 Issue | 范围 | 需求 | 顺序图 | 代码提交 | 实现 | 验收入口 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for row in rows:
        key, issue, scope = row["story"], row["issue"], row["scope"]
        req, case, rev = row["requirement"], row["use_case"], row["commit"]
        assert re.fullmatch("[0-9a-f]{40}", rev) and scope in {"M1", "M2", "v1.0"}, key
        if scope == "v1.0":
            assert req in baseline[key]["requirement_ids"] and case in baseline[key]["use_cases"], key
            model = f"sequence/{case.lower()}.mmd"
        else:
            assert any(c == case for *_, c in current), key
            assert req in srs or req in baseline.get(key, {}).get("requirement_ids", []), key
            model = f"arcade/{case.lower()}.mmd"
        if req in {r["id"] for r in data["requirements"]}:
            requirement = "USER_STORIES.md#" + story_anchor(baseline[key])
        else:
            requirement = "SRS_v1.1.md#" + ("非功能验收" if req.startswith("NFR") else "新增故事与验收")
        assert (ROOT / "models" / model).is_file(), key
        code, test = row["code"], row["test"]
        line = row["test_line"]
        assert type(line) is int and line > 0, f"{key} 测试行号无效"
        assert (ROOT / code).is_file() and (ROOT / test).is_file(), key
        assert row["match"] and row["match"] in (ROOT / test).read_text(encoding="utf-8"), f"{key} 测试入口缺失"
        lines.append(f"| [{key} #{issue}]({base}/issues/{issue}) | {scope} | [{req}]({requirement}) | "
                     f"[{case}](../../models/{model}) | [`{rev[:7]}`]({base}/commit/{rev}) | "
                     f"[{Path(code).name}]({base}/blob/{rev}/{code}) | [{row['check']}]({base}/blob/{rev}/{test}#L{line}) |")
    return lines


def verify_history(rows):
    """Check the historical Git blobs that the rendered links actually open."""
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=ROOT, encoding="utf-8")

    for rev in {row["commit"] for row in rows}:
        git("merge-base", "--is-ancestor", rev, "HEAD")
    for row in rows:
        story, rev = row["story"], row["commit"]
        assert git("cat-file", "-t", rev + ":" + row["code"]).strip() == "blob", story
        lines = git("cat-file", "blob", rev + ":" + row["test"]).splitlines()
        index = row["test_line"] - 1
        assert 0 <= index < len(lines) and row["match"] in lines[index], f"{story} 测试行与所引提交不一致"
    print(f"PASS: {len(rows)} implementation and test links checked at their recorded commits")


def verify_issues(rows, path, repository):
    """Compare a read-only gh issue list export with the delivery matrix."""
    exported = json.loads(path.read_text(encoding="utf-8"))
    issues = {item["number"]: item for item in exported}
    assert len(issues) == len(exported), "导出的 Issue 编号重复"
    assert set(issues) == {r["issue"] for r in rows}, "story 标签下的 Issue 与矩阵不一致"
    base = "https://github.com/" + repository
    for row in rows:
        item = issues[row["issue"]]
        story, rev = row["story"], row["commit"]
        assert re.search(rf"{story}(?!\d)", item["title"]) and item["assignees"], f"{story} 编号或负责人缺失"
        labels = {label["name"] for label in item["labels"]}
        assert "story" in labels, f"{story} 缺少 story 标签"
        assert sum(bool(re.fullmatch(r"P\d+", name)) for name in labels) == 1, f"{story} 应有一个优先级"
        if row["scope"] != "v1.0":
            assert (item.get("milestone") or {}).get("title", "").split(" ")[0] == row["scope"], story
        model = "sequence" if row["scope"] == "v1.0" else "arcade"
        body = item["body"]
        for keyword in ("Given", "When", "Then"):
            assert keyword in body, f"{story} 缺少 {keyword}"
        links = re.findall(r"\[([^\]]*)\]\(([^()\s]+)\)", body)
        assert any(label == row["requirement"] and url.startswith(base + "/blob/") and
                   "/docs/course/" in url for label, url in links), f"{story} 需求链接缺失"
        urls = {url for _, url in links}
        source = f"/models/{model}/{row['use_case'].lower()}.mmd"
        assert any(url.startswith(base + "/blob/") and url.endswith(source) for url in urls), f"{story} 图源缺失"
        code = f"{base}/blob/{rev}/{row['code']}"
        assert any(url.split("#")[0] == code for url in urls), f"{story} 实现路径或提交有误"
        assert f"{base}/commit/{rev}" in urls, f"{story} 提交缺失"
        test = f"{base}/blob/{rev}/{row['test']}#L{row['test_line']}"
        assert test in urls, f"{story} 测试链接应为 {test}"
    print(f"PASS: {len(rows)} GitHub stories checked against the issue export")


def render_documents(data):
    models = load_models()
    repository = data["repository"]
    stories = data["stories"]
    story_lines = [
        "# 用户故事清单", "",
        f"需求基线 {data['version']}，共 {len(stories)} 条故事。"
        "每条指定实际 GitHub 负责人，关联需求、用例和证据，并给出 Given/When/Then。",
        "",
        "本表由 [requirements.json](requirements.json) 生成；更新后执行 "
        "`python3 scripts/course_requirements.py render`。故事描述课程目标，"
        "实现进度以关联 Issue 和验收记录为准。",
        "",
        "| 故事 / Issue | 类别 | 需求 | 用例 | 优先级 | 负责人 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for story in stories:
        story_lines.append(
            f"| {story_link(story, repository)} {story['title']} | {story['category']} | "
            f"{'、'.join(story['requirement_ids'])} | {'、'.join(story['use_cases'])} | "
            f"{story['priority']} | @{story['assignee']} |"
        )
    for story in stories:
        story_lines.extend([
            "", f"## {story['id']} {story['title']}", "",
            f"作为{story['role']}，我想{story['want']}，以便{story['benefit']}。", "",
            f"关联：{story_link(story, repository)}；"
            f"{'、'.join(story['requirement_ids'])}；{'、'.join(story['use_cases'])}。"
            f"负责人：@{story['assignee']}。", "",
            f"实现基础：{story['implementation']}。", "",
            "证据：" + "、".join(
                f"[{evidence}](EVIDENCE.md)" for evidence in story["evidence"]
            ) + "。",
        ])
        for index, acceptance in enumerate(story["acceptance"], 1):
            story_lines.extend([
                "", f"验收场景 {index}：", "",
                f"- Given：{acceptance['given']}。",
                f"- When：{acceptance['when']}。",
                f"- Then：{acceptance['then']}。",
            ])
    trace_lines = [
        "# 需求追溯矩阵", "",
        *delivery_trace(data), "",
        "## SRS v1.0 需求与用例", "",
        "需求 ID、用例编号与模型元素构成双向追溯，故事 Issue、证据和验收记录补充完整链条。"
        "功能实现状态在故事 Issue 维护，SRS 验收目标与历史实验分别引用。", "",
        "需求和故事来自 [requirements.json](requirements.json)，模型映射来自 "
        "[models/catalog.json](../../models/catalog.json)。执行 `python3 scripts/course_requirements.py render` 生成本表。"
        "下表定位逐用例顺序图，反向追溯进一步列出领域类和状态元素。", "",
        "| 需求 ID | 用例编号 | 模型元素 | 用户故事 / Issue | 证据 | 验收定位 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for requirement in data["requirements"]:
        matched = [s for s in stories if requirement["id"] in s["requirement_ids"]]
        use_cases = sorted({u for s in matched for u in s["use_cases"]})
        evidence = sorted({e for s in matched for e in s["evidence"]})
        trace_lines.append(
            f"| {requirement['id']} {requirement['title']} | {'、'.join(use_cases)} | "
            f"{'、'.join(model_link(models, models['use_cases'][u]['sequence']) for u in use_cases)} | "
            f"{'、'.join(story_link(s, repository) for s in matched)} | "
            f"{'、'.join(evidence)} | [SRS](SRS.md)、"
            f"[故事验收](USER_STORIES.md#{story_anchor(matched[0])}) |"
        )
    trace_lines.extend([
        "", "## 反向追溯", "",
        "| 用例编号 | 对应需求 | 模型元素 | 对应故事 |", "| --- | --- | --- | --- |",
    ])
    for use_case in sorted({u for s in stories for u in s["use_cases"]}):
        matched = [s for s in stories if use_case in s["use_cases"]]
        requirements = sorted({r for s in matched for r in s["requirement_ids"]})
        trace_lines.append(
            f"| {use_case} | {'、'.join(requirements)} | "
            f"{'、'.join(model_link(models, ref) for ref in references(models, use_case))} | "
            f"{'、'.join(s['id'] for s in matched)} |"
        )
    return {
        COURSE / "USER_STORIES.md": "\n".join(story_lines) + "\n",
        COURSE / "TRACEABILITY.md": "\n".join(trace_lines) + "\n",
    }


def validate(data, published=False):
    stories = data["stories"]
    assert len(stories) >= 20, "至少需要 20 条故事"
    assert len({s["id"] for s in stories}) == len(stories), "故事编号重复"
    categories = {s["category"] for s in stories}
    assert {"performance", "security", "availability"} <= categories
    requirements = {r["id"] for r in data["requirements"]}
    assert len(requirements) == len(data["requirements"]), "需求编号重复"
    use_case_doc = (COURSE / "USE_CASES.md").read_text(encoding="utf-8")
    use_cases = set(re.findall(r"^## (UC-\d+) ", use_case_doc, re.M))
    validate_models(load_models(), use_cases)
    evidence_doc = (COURSE / "EVIDENCE.md").read_text(encoding="utf-8")
    evidence = set(re.findall(r"\| (EV-\d+) \|", evidence_doc))
    referenced_requirements, referenced_use_cases = set(), set()
    for story in stories:
        assert story["assignee"] and story["acceptance"], story["id"]
        assert set(story["requirement_ids"]) <= requirements, story["id"]
        assert set(story["use_cases"]) <= use_cases, story["id"]
        assert story["evidence"] and set(story["evidence"]) <= evidence, story["id"]
        for acceptance in story["acceptance"]:
            assert all(acceptance.get(k) for k in ("given", "when", "then")), story["id"]
        if published:
            assert isinstance(story.get("issue_number"), int), story["id"]
        referenced_requirements.update(story["requirement_ids"])
        referenced_use_cases.update(story["use_cases"])
    assert referenced_requirements == requirements, "存在未覆盖需求"
    assert referenced_use_cases == use_cases, "存在未覆盖用例"
    srs = (COURSE / "SRS.md").read_text(encoding="utf-8")
    assert all(identifier in srs for identifier in requirements)
    diagram = (COURSE / "diagrams/use-cases.puml").read_text(encoding="utf-8")
    assert all(identifier in diagram for identifier in use_cases)
    if published:
        numbers = [s["issue_number"] for s in stories]
        assert len(set(numbers)) == len(numbers), "Issue 关联重复"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("render", "check"))
    parser.add_argument("--published", action="store_true", help="Require actual issue numbers")
    parser.add_argument("--history", action="store_true", help="Verify linked commits in a full Git checkout")
    parser.add_argument("--issues-json", type=Path, help="Verify an export of the GitHub story issues")
    args = parser.parse_args()
    data = load_catalog()
    validate(data, published=args.published)
    for path, expected in render_documents(data).items():
        if args.command == "render":
            path.write_text(expected, encoding="utf-8")
        else:
            assert path.read_text(encoding="utf-8") == expected, f"请重新生成 {path.name}"
    use_cases = {u for story in data['stories'] for u in story['use_cases']}
    print(f"PASS: baseline: {len(data['stories'])} stories, {len(data['requirements'])} requirements, {len(use_cases)} use cases")
    rows = json.loads((COURSE / "arcade-trace.json").read_text(encoding="utf-8"))
    print(f"PASS: delivery matrix: {len(rows)} stories")
    if args.history:
        verify_history(rows)
    if args.issues_json:
        verify_issues(rows, args.issues_json, data["repository"])


if __name__ == "__main__":
    main()
