"""练习 4 · 以三种工具在独立目录创作网页，模型固定为 cannlab Qwen。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile

from qwen import emit, receipt, request, tool


DEFAULT_TASK = "按 brief.md 创作一款可直接打开的原创网页版贪吃蛇《萤火果园》。"
STRING = {"type": "string"}
READ = tool("read_file", "读取工作目录下的一个文本文件", {"path": STRING})
WRITE = tool("write_to_file", "保存一个完整的 UTF-8 网页文件，内容为原始代码",
             {"path": STRING, "content": STRING})
COMMAND = tool("run_terminal_command", "申请人工确认后运行 node --check 文件名.js",
               {"command": STRING})
MAX_BYTES = 64000


class Workspace:
    """每个任务使用新目录。模型只能操作第一层网页文件与只读的任务书。"""

    def __init__(self, root, brief):
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.directory = Path(tempfile.mkdtemp(dir=root, prefix="game-")).resolve()
        (self.directory / "brief.md").write_text(brief, encoding="utf-8")
        self.confirmed = set()
        self.declined = False

    def file(self, name, *, write=False):
        if not isinstance(name, str) or not (
            re.fullmatch(r"[a-zA-Z0-9_-]{1,48}\.(?:html|css|js|txt)", name)
            or (not write and name == "brief.md")
        ):
            raise ValueError("仅接受当前目录的简单网页文件名")
        path = self.directory / name
        if path.is_symlink() or (path.exists() and (not path.is_file() or path.stat().st_nlink != 1)):
            raise ValueError("仅允许本任务的普通文件")
        return path

    def read_file(self, path):
        source = self.file(path)
        if source.stat().st_size > MAX_BYTES:
            raise ValueError("文件过大")
        return source.read_text(encoding="utf-8")

    def write_to_file(self, path, content):
        target = self.file(path, write=True)
        if not isinstance(content, str) or not content.strip():
            raise ValueError("请输入完整的文本内容")
        raw = content.encode()
        if len(raw) > MAX_BYTES:
            raise ValueError("文件过大")
        with tempfile.NamedTemporaryFile(dir=self.directory, delete=False) as tmp:
            try:
                tmp.write(raw)
                tmp.close()
                os.replace(tmp.name, target)
            finally:
                Path(tmp.name).unlink(missing_ok=True)
        self.confirmed.discard(path)
        return {"file": path, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}

    def run_terminal_command(self, command, *, confirm):
        match = re.fullmatch(r"node --check ([A-Za-z0-9_-]{1,48}\.js)", command)
        if not match:
            raise ValueError("只开放 node --check 文件名.js")
        filename = match.group(1)
        source = self.read_file(filename)
        try:
            accepted = not self.declined and confirm(command)
        except EOFError:
            accepted = False
        if not accepted:
            self.declined = True
            return {"status": "declined", "executed": False}
        node = shutil.which("node")
        if node is None:
            raise FileNotFoundError("请安装 Node.js")
        # 只检查刚刚展示的文件快照，使用标准输入，禁用 shell 与环境中的预加载选项。
        result = subprocess.run([node, "--check"], input=source, cwd=self.directory,
                                capture_output=True, text=True, env={}, timeout=8, check=False)
        if result.returncode == 0:
            self.confirmed.add(filename)
        return {"status": "checked", "executed": True, "file": filename,
                "exit": result.returncode, "error": result.stderr[:800]}


def approve(command):
    print(f"申请只读语法检查  {command}\n本轮执行请键入 yes，其余输入跳过。", file=sys.stderr, flush=True)
    return sys.stdin.isatty() and input().strip() == "yes"


def create(work, task, *, ask=request, confirm=approve, output=emit, max_iterations=10):
    instructions = f"""你是网页编程助手。系统 {platform.system()}，工作目录 {work.directory.name}。
初始文件 brief.md。工具 read_file、write_to_file、run_terminal_command。
先阅读 brief.md，按任务书逐个写出完整文件。相对文件名，静态 HTML/CSS/JS，无依赖。
提交原始文件内容。JS 写好后申请一次 node --check game.js，等待工具返回。
命令被拒绝时保留已写内容。语法有错才修复。"""
    messages = [{"role": "user", "content": task}]
    actions = {"read_file": work.read_file, "write_to_file": work.write_to_file,
               "run_terminal_command": lambda command: work.run_terminal_command(command, confirm=confirm)}
    files = set()
    read_brief = False
    for step in range(1, max_iterations + 1):
        enabled = [READ]
        if read_brief:
            enabled.append(WRITE)
        if "game.js" in files and "game.js" not in work.confirmed and not work.declined:
            enabled.append(COMMAND)
        call, meta = ask(instructions, messages, tools=enabled, limit=6200)
        name = call["name"]
        if name not in {t["name"] for t in enabled}:
            raise ValueError("该操作未开放")
        args = {}
        try:
            args = json.loads(call["arguments"])
            if not isinstance(args, dict):
                raise ValueError("参数须为对象")
            result = actions[name](**args)
            if name == "write_to_file":
                files.add(args["path"])
            if name == "read_file" and args["path"] == "brief.md":
                read_brief = True
        except (TypeError, ValueError, OSError, subprocess.TimeoutExpired) as exc:
            result = {"error": type(exc).__name__, "detail": "检查参数、文件名与内容后重试"}
        target = (args.get("path") or args.get("command")) if isinstance(args, dict) else None
        observed = {"read_bytes": len(result.encode())} if isinstance(result, str) else result
        output(step=step, action=name, target=target, observation=observed, **meta)
        messages.extend([call, receipt(call, result)])
        if {"index.html", "style.css", "game.js"} <= files:
            if "game.js" in work.confirmed or work.declined:
                status = "syntax_checked" if "game.js" in work.confirmed else "saved_without_check"
                output(status=status, files=sorted(files))
                return status
            messages.append({"role": "user", "content": "三个文件齐备，请对 game.js 申请语法检查。"})
    raise RuntimeError("已到轮数上限，文件保留在本轮目录中")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("task", nargs="?", default=DEFAULT_TASK)
    parser.add_argument("--brief", type=Path, default=Path(__file__).with_name("brief.md"))
    args = parser.parse_args()
    workspace = Workspace(Path("workspace"), args.brief.read_text(encoding="utf-8"))
    print(f"本次工作目录 {workspace.directory}", file=sys.stderr)
    create(workspace, args.task)
