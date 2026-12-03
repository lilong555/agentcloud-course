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
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error('端口需要在 1～65535 之间')
    if not shutil.which('python3'):
        parser.error('Python 3 用于运行示例测试，请先安装')
    binary = ROOT / 'bin/agentcloud'
    if not binary.is_file():
        parser.error('请先执行 make build')
    with socket.socket() as probe:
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
    print('本机可信演示环境；Ctrl+C 停止服务，工位、文件和回执保留。', flush=True)
    os.execv(str(binary), [str(binary), 'serve', '--listen', f'127.0.0.1:{args.port}',
        '--data-dir', str(directory), '--database-url', '', '--workbench', '--allow-local-shell'])


if __name__ == '__main__':
    main()
