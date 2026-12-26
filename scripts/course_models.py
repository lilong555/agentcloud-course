#!/usr/bin/env python3
"""Generate model reading views and check SRS/use-case/model traceability."""

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
ARCADE_PAGE = MODELS / "arcade.md"
ARCADE_BLOCK = re.compile(r"^(\[可编辑图源\]\((arcade/[a-z0-9-]+\.mmd)\)\n\n```mermaid\n).*?^```$", re.M | re.S)


def load_models():
    return json.loads((MODELS / "catalog.json").read_text(encoding="utf-8"))


def model_link(data, reference, prefix="../../models/"):
    identifier, _, element = reference.partition(".")
    diagram = next(d for d in data["diagrams"] if d["id"] == identifier)
    view = {"class": "classes", "state": "states", "sequence": "sequences"}[diagram["kind"]]
    return f"[{reference}]({prefix}views/{view}.md#{identifier.lower()})"


def references(data, use_case):
    mapping = data["use_cases"][use_case]
    return [mapping["sequence"], *mapping["elements"]]


def elements(diagram):
    source = (MODELS / diagram["path"]).read_text(encoding="utf-8")
    if diagram["kind"] == "class":
        return set(re.findall(r"^\s*class (\w+)", source, re.M))
    if diagram["kind"] == "state":
        return set(re.findall(r'^\s*state (?:"[^"\n]+" as )?(\w+)', source, re.M))
    return set()


def arcade_diagrams():
    """Read the proposed scope separately from the published SRS catalog."""
    srs = ROOT / "docs/course/SRS_v1.1.md"
    rows = re.findall(r"^\| (US-\d+) · M[12] [^|]+\| (FR-\d+) · \[(UC-\d+)\]\([^)]+\) · ([^|]+) \|.*$",
                      srs.read_text(encoding="utf-8"), re.M)
    for index in range(3):
        assert len({row[index] for row in rows}) == len(rows), f"{srs.name} 有重复的故事、需求或用例"
    use_cases = {row[2] for row in rows}
    overview = (MODELS / "arcade/use-cases.mmd").read_text(encoding="utf-8")
    assert use_cases and use_cases == set(re.findall(r"UC-\d+", overview)), "游戏工位用例图与 SRS 不一致"
    kinds = {"use-cases": "flowchart", "domain": "class", "job": "state",
             "architecture": "flowchart", "data": "er", "deployment": "flowchart"}
    diagrams = [{"id": name.upper(), "kind": kind, "path": f"arcade/{name}.mmd"} for name, kind in kinds.items()]
    domain = elements(next(d for d in diagrams if d["kind"] == "class"))
    assert {name for *_, names in rows for name in names.split("、")} == domain, "游戏工位领域类与故事映射不一致"
    for diagram in diagrams:
        if diagram["kind"] == "state":
            diagram["object"] = "DOMAIN.Job"
    for case in sorted(use_cases):
        diagrams.append({"id": case, "use_case": case, "kind": "sequence", "path": f"arcade/{case.lower()}.mmd"})
    return diagrams


def arcade_view():
    page = ARCADE_PAGE.read_text(encoding="utf-8")
    paths = [match[2] for match in ARCADE_BLOCK.finditer(page)]
    assert sorted(paths) == sorted(d["path"] for d in arcade_diagrams()), "游戏工位图源与阅读页未一一对应"
    def include(match):
        source = (MODELS / match[2]).read_text(encoding="utf-8").rstrip()
        return match[1] + source + "\n```"
    return ARCADE_BLOCK.sub(include, page)


def validate_models(data, use_cases):
    diagrams = data["diagrams"]
    sources = diagrams + arcade_diagrams()
    by_id = {d["id"]: d for d in sources}
    assert len(by_id) == len(sources), "模型编号重复"
    paths = {d["path"] for d in sources}
    assert len(paths) == len(sources), "模型源文件重复"
    assert paths == {str(p.relative_to(MODELS)) for p in MODELS.rglob("*.mmd")}, "模型目录与索引不一致"
    assert set(data["use_cases"]) == use_cases, "模型映射遗漏用例或存在未知用例"
    sequences = [d for d in diagrams if d["kind"] == "sequence"]
    assert len(sequences) == len(use_cases), "每个用例需要一张顺序图"
    assert {d["use_case"] for d in sequences} == use_cases
    member_ids = {d["id"]: elements(d) for d in sources}

    def check_reference(reference):
        identifier, separator, member = reference.partition(".")
        assert identifier in by_id, f"未知模型 {reference}"
        if separator:
            assert member in member_ids[identifier], f"未知模型元素 {reference}"

    covered_classes = set()
    for uc, mapping in data["use_cases"].items():
        sequence = by_id[mapping["sequence"]]
        assert sequence["kind"] == "sequence" and sequence["use_case"] == uc, uc
        assert len(set(mapping["elements"])) == len(mapping["elements"]), uc
        assert any(ref.startswith("CD-") for ref in mapping["elements"]), f"{uc} 缺少领域类"
        for ref in references(data, uc):
            check_reference(ref)
            if ref.startswith("CD-"):
                covered_classes.add(ref.split(".", 1)[1])
    all_classes = set().union(*(member_ids[d["id"]] for d in diagrams if d["kind"] == "class"))
    assert all_classes == covered_classes, f"存在无用例依据的类：{all_classes - covered_classes}"

    for diagram in sources:
        source = (MODELS / diagram["path"]).read_text(encoding="utf-8")
        assert diagram["id"] in source.splitlines()[0], diagram["path"]
        kind = diagram["kind"]
        declaration = {"class": "classDiagram", "state": "stateDiagram-v2", "sequence": "sequenceDiagram",
                       "flowchart": "flowchart", "er": "erDiagram"}[kind]
        assert declaration in source, diagram["path"]
        if kind == "state":
            check_reference(diagram["object"])
            transitions = re.findall(r"^\s*(\[\*\]|\w+) --> (\[\*\]|\w+)\s*:\s*(.+)$", source, re.M)
            assert sum(a == "[*]" for a, _, _ in transitions) == 1, f"{diagram['id']} 初态入口应为一个"
            assert any(b == "[*]" for _, b, _ in transitions), f"{diagram['id']} 缺少终态"
            states = member_ids[diagram["id"]]
            graph = {}
            for a, b, label in transitions:
                assert a == "[*]" or a in states, a
                assert b == "[*]" or b in states, b
                start = "START" if a == "[*]" else a
                finish = "END" if b == "[*]" else b
                graph.setdefault(start, set()).add(finish)
                assert label.strip(), f"{a} -> {b} 缺少事件或守卫"

            def reachable(start):
                visited, pending = set(), [start]
                while pending:
                    current = pending.pop()
                    if current not in visited:
                        visited.add(current)
                        pending.extend(graph.get(current, set()) - visited)
                return visited

            assert states <= reachable("START"), f"{diagram['id']} 存在孤立状态"
            assert all("END" in reachable(s) for s in states), f"{diagram['id']} 存在无法结束的状态"
        elif kind == "sequence":
            assert diagram["use_case"] in source.splitlines()[0]
            assert "-->>" in source, f"{diagram['id']} 缺少返回消息"
            stack = []
            for line in source.splitlines():
                command = line.strip().split(" ", 1)[0]
                if command in {"alt", "opt", "loop", "par", "critical", "break", "rect"}:
                    stack.append(command)
                elif command == "end":
                    assert stack, f"{diagram['id']} 多余 end"
                    stack.pop()
                elif command == "else":
                    assert stack and stack[-1] == "alt", f"{diagram['id']} else 缺少 alt"
            assert not stack, f"{diagram['id']} 分支未闭合"
    return all_classes


def render_views(data):
    result = {ARCADE_PAGE: arcade_view()}
    for kind, filename, title in [
        ("class", "classes", "领域类图"),
        ("state", "states", "对象状态图"),
        ("sequence", "sequences", "逐用例顺序图"),
    ]:
        lines = [f"# {title}", "", "[模型目录](../README.md) · [追溯矩阵](../../docs/course/TRACEABILITY.md)", "",
                 "本页由 `.mmd` 源文件生成。编辑图源后运行 `python3 scripts/course_models.py render`。", ""]
        for d in data["diagrams"]:
            if d["kind"] == kind:
                lines.extend([f"- [{d['id']} · {d['title']}](#{d['id'].lower()})"])
        for d in data["diagrams"]:
            if d["kind"] != kind:
                continue
            lines.extend(["", f'<a id="{d["id"].lower()}"></a>', "", f"## {d['id']} · {d['title']}", "",
                          f"[可编辑图源](../{d['path']})", ""])
            if kind == "state":
                lines.extend([f"分析对象：{model_link(data, d['object'], '../')}。终态含义见图内说明。", ""])
            if kind == "sequence":
                refs = data["use_cases"][d["use_case"]]["elements"]
                lines.extend(["关联元素：" + "、".join(model_link(data, ref, "../") for ref in refs) + "。", ""])
            source = (MODELS / d["path"]).read_text(encoding="utf-8").rstrip()
            lines.extend(["```mermaid", source, "```"])
        result[MODELS / "views" / f"{filename}.md"] = "\n".join(lines) + "\n"
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("render", "check"))
    args = parser.parse_args()
    data = load_models()
    use_cases = set(re.findall(r"^## (UC-\d+) ", (ROOT / "docs/course/USE_CASES.md").read_text(encoding="utf-8"), re.M))
    classes = validate_models(data, use_cases)
    for path, expected in render_views(data).items():
        if args.command == "render":
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(expected, encoding="utf-8")
        else:
            assert path.read_text(encoding="utf-8") == expected, f"请重新生成 {path.relative_to(ROOT)}"
    print(f"PASS: SRS v1.0: {len(data['diagrams'])} diagrams, {len(classes)} domain classes, {len(use_cases)} use cases")
    print(f"PASS: ArcadeForge: {len(arcade_diagrams())} diagrams; state reachability, source views and references valid")


if __name__ == "__main__":
    main()
