#!/usr/bin/env python3
"""Launch a durable, loopback-only personal workbench on Linux/WSL2."""
import argparse
import os
from pathlib import Path
import secrets
import shutil
import socket
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8090)
    parser.add_argument('--data-dir', type=Path, default=ROOT / 'artifacts/workbench')
    parser.add_argument('--slots', type=int, help='启用有状态槽位演示，并指定执行槽位数')
    parser.add_argument('--tool-concurrency', type=int, default=min(2, max(1, (os.cpu_count() or 2) // 2)), help='本地 shell 并发预算')
    parser.add_argument('--tool-threads', type=int, default=min(2, os.cpu_count() or 1), help='每个命令的协作式线程预算')
    parser.add_argument('--tool-memory-mb', type=int, default=512, help='单条 shell 命令内存准入估计 MiB')
    parser.add_argument('--host-reserve-mb', type=int, default=1024, help='主机内存预留 MiB')
    parser.add_argument('--cgroup', action='store_true', help='通过 systemd 用户服务启用内存和进程数硬限额')
    parser.add_argument('--tool-pids', type=int, default=128, help='cgroup 单命令进程与线程数上限')
    parser.add_argument('--tool-cpu-percent', type=int, default=0, help='cgroup CPU 配额，100 为一个核心，0 沿用系统配置')
    parser.add_argument('--local-workspace-root', type=Path, help='允许 Harness 绑定的本机可信目录根路径')
    parser.add_argument('--manual', action='store_true', help='使用手动休眠与唤醒')
    parser.add_argument('--rehearsal', action='store_true', help='离线演练：预设工具回复，每轮等待 6 秒')
    args = parser.parse_args()
    if args.cgroup and args.slots is not None:
        parser.error('cgroup 参数用于本地资源模式')
    if args.cgroup and not os.environ.get('AGENTCLOUD_CGROUP_ROOT'):
        os.execv(sys.executable, [sys.executable, str(ROOT / 'scripts/cgroup_run.py'), '--',
                                 sys.executable, str(Path(__file__).resolve()), *sys.argv[1:]])
    if not 1 <= args.port <= 65535:
        parser.error('端口需要在 1～65535 之间')
    if args.slots is not None and not 1 <= args.slots <= 256:
        parser.error('执行槽位需要在 1～256 之间')
    if not shutil.which('python3'):
        parser.error('Python 3 用于运行示例测试，请先安装')
    binary = ROOT / 'bin/agentcloud'
    if not binary.is_file():
        parser.error('请先执行 make build')
    with socket.socket() as probe:
        # Match the Go listener: recently closed connections may remain in TIME_WAIT.
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind(('127.0.0.1', args.port))
        except OSError:
            parser.error(f'端口 {args.port} 已被使用；可通过 WORKBENCH_ARGS="--port 8091" 指定其他端口')
    directory = args.data_dir.resolve()
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    credential = directory / 'access-token'
    if not credential.exists():
        descriptor = os.open(credential, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, 'w') as stream:
            stream.write(secrets.token_urlsafe(32) + '\n')
    if credential.stat().st_mode & 0o077:
        parser.error(f'口令文件权限需要为 0600：{credential}')
    token = credential.read_text().strip()
    if len(token) < 32 or any(char in token for char in ',=\r\n'):
        parser.error('访问口令文件格式有误')
    os.environ['AGENTCLOUD_TOKENS'] = token + '=personal'
    print(f'工作台：http://localhost:{args.port}', flush=True)
    print(f'访问口令：{token}', flush=True)
    print(f'数据目录：{directory}', flush=True)
    print(f'执行槽位：{args.slots}' if args.slots else f'本地资源模式：命令并发 {args.tool_concurrency}；每命令线程预算 {args.tool_threads}', flush=True)
    print('本机可信演示环境；Ctrl+C 停止服务，工位、文件和回执保留。', flush=True)
    command = [str(binary), 'serve', '--listen', f'127.0.0.1:{args.port}',
        '--data-dir', str(directory), '--database-url', '', '--workbench', '--allow-local-shell',
        '--execution-slots', str(args.slots or 0)]
    if args.slots is None:
        command += ['--local-resources', '--tool-concurrency', str(args.tool_concurrency),
                    '--tool-threads', str(args.tool_threads), '--tool-memory-mb', str(args.tool_memory_mb),
                    '--host-reserve-mb', str(args.host_reserve_mb)]
        if args.cgroup:
            command += ['--tool-cgroup-root', os.environ['AGENTCLOUD_CGROUP_ROOT'],
                        '--tool-pids', str(args.tool_pids), '--tool-cpu-percent', str(args.tool_cpu_percent)]
        if args.local_workspace_root:
            command += ['--local-workspace-root', str(args.local_workspace_root.resolve())]
    if args.slots is not None and not args.manual:
        command += ['--enable-autonomous-scheduler', '--scheduler-policy', 'agentcloud-v2']
    if args.rehearsal:
        command += ['--model-url', 'mock://workbench-rehearsal', '--workbench-model', 'agentcloud-rehearsal-fixture']
        print('离线演练：预设模型回复，每轮等待 6 秒；文件、测试与调度实际执行。', flush=True)
    os.execv(str(binary), command)


if __name__ == '__main__':
    main()
