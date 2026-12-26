"""Open the course UI and relay the isolated browser checks over SSH."""
import argparse
from contextlib import contextmanager
import ipaddress
import json
from pathlib import Path
import secrets
import select
import socket
import socketserver
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
import time
from urllib.request import urlopen

SOURCE = Path(__file__).resolve().parents[1] / 'arcade'
ROOT = '.local/share/agentcloud-arcade'
SSH = ['ssh', '-T', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=15',
       '-o', 'ServerAliveCountMax=3', '-o', 'ExitOnForwardFailure=yes']


def manage(action, **options):
    return subprocess.run([*SSH, 'cannlab', 'python3', ROOT + '/app/scripts/cannlab.py', action], check=True, **options)


def show_checks():
    result = json.loads(manage('check', stdout=subprocess.PIPE, text=True).stdout)
    runs = sum(item['runs'] for item in result['runs'])
    drafts = result['protectedDrafts']
    print(f"ArcadeForge 实机检查  ·  {result['at']}")
    print(f"模型    {result['model']}  ·  {runs} 条角色运行记录")
    print(f"访客    会话查询 {result['anonymousSession']}  ·  任务列表 {result['anonymousJobs']}")
    statuses = '、'.join(map(str, result.get('draftStatuses', [])))
    draft_summary = f"公开地址返回 {statuses}" if statuses else '已核验访问权限'
    print(f"私稿    检查 {drafts} 份私稿，{draft_summary}" if drafts else "私稿    当前没有待检查的私有草稿")
    sandbox = '已启用' if result['chromiumSandbox'] else '未启用'
    print(f"隔离    游戏域业务接口 {result['runtimeBusinessRoute']}  ·  Chromium 沙箱{sandbox}")
    print(f"清单    {result['checkedGames']} 款公开游戏  ·  {result['checkedFiles']} 个文件的长度和 SHA-256 均匹配")


@contextmanager
def tunnel(*args, relay=False):
    proc = subprocess.Popen([*SSH, *args], stdin=subprocess.PIPE if relay else subprocess.DEVNULL,
                            stdout=subprocess.PIPE if relay else None)
    try:
        yield proc
    finally:
        if proc.stdin:
            proc.stdin.close()
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def already_open():
    try:
        with urlopen('http://127.0.0.1:13080/api/config', timeout=2) as response:
            return json.load(response).get('createEnabled') is True
    except (OSError, ValueError):
        return False


class ForwardingPort(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


class ForwardedConnection(socketserver.BaseRequestHandler):
    def handle(self):
        # Hold new browser connections across a short SSH reconnect. Once any
        # bytes have been sent, only the application may decide to retry.
        with socket.socket(socket.AF_UNIX) as target:
            deadline = time.monotonic() + 15
            while True:
                try:
                    target.connect(str(self.server.target))
                    break
                except (ConnectionRefusedError, FileNotFoundError):
                    if time.monotonic() >= deadline:
                        return
                    time.sleep(.1)
            sockets = {self.request: target, target: self.request}
            try:
                while True:
                    ready, _, _ = select.select(list(sockets), [], [], 75)
                    if not ready:
                        return
                    for source in ready:
                        data = source.recv(65536)
                        if not data:
                            return
                        sockets[source].sendall(data)
            except ConnectionError:
                return


@contextmanager
def forward_port(directory, port):
    with ForwardingPort(('127.0.0.1', port), ForwardedConnection) as server:
        server.target = directory / f'{port}.sock'
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server.target
        finally:
            server.shutdown()
            thread.join()


def connect_once(remote, web, runtime):
    inspect = "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' arcadeforge-verifier-1"
    ip = ipaddress.IPv4Address(subprocess.check_output([*SSH, 'aliyun', inspect], text=True).strip())
    if not ip.is_private:
        raise SystemExit('需要隔离网络内的 ArcadeForge Verifier')
    with TemporaryDirectory(prefix='arcade-') as temp:
        sock = Path(temp) / 'browser.sock'
        with tunnel('-N', '-L', f'{sock}:{ip}:4200', 'aliyun') as browser:
            for _ in range(100):
                if sock.exists() or browser.poll() is not None:
                    break
                time.sleep(.2)
            if not sock.exists():
                raise ConnectionError('独立浏览器通道未就绪')
            name = 'browser-' + secrets.token_hex(6) + '.sock'
            with tunnel('-C', '-o', 'StreamLocalBindUnlink=yes',
                        '-L', f'{web}:127.0.0.1:13080', '-L', f'{runtime}:127.0.0.1:14100',
                        '-R', f'{remote / name}:{sock}', 'cannlab', 'python3', ROOT + '/app/scripts/cannlab.py',
                        'relay', '--socket', name, relay=True) as app:
                if not select.select([app.stdout], [], [], 15)[0] or app.stdout.readline().strip() != b'ready':
                    raise ConnectionError('验证转发未就绪')
                for _ in range(50):
                    if app.poll() is not None or browser.poll() is not None:
                        raise ConnectionError('SSH 转发未能建立')
                    if already_open():
                        break
                    time.sleep(.4)
                else:
                    raise ConnectionError('工作台未就绪')
                try:
                    show_checks()
                except subprocess.CalledProcessError as error:
                    if app.poll() is not None or browser.poll() is not None:
                        raise ConnectionError('检查期间 SSH 转发中断') from error
                    raise
                print('打开 http://localhost:13080 · 生成和验收期间保持连接，Ctrl+C 断开', flush=True)
                while browser.poll() is None and app.poll() is None:
                    app.stdin.write(b'.')
                    app.stdin.flush()
                    try:
                        app.wait(timeout=4)
                    except subprocess.TimeoutExpired:
                        pass


def connect():
    if already_open():
        show_checks()
        print('演示通道已连接 · http://localhost:13080')
        return
    remote = Path(manage('root', stdout=subprocess.PIPE, text=True).stdout.strip())
    if not remote.is_absolute() or remote.name != 'agentcloud-arcade':
        raise SystemExit('请先部署课程应用，核对远端目录')
    with TemporaryDirectory(prefix='arcade-ports-') as directory:
        with forward_port(Path(directory), 13080) as web, forward_port(Path(directory), 14100) as runtime:
            keep_connected(remote, web, runtime)


def keep_connected(remote, web, runtime):
    failures = 0
    while True:
        try:
            connect_once(remote, web, runtime)
            failures = 0
        except (ConnectionError, subprocess.CalledProcessError) as error:
            if isinstance(error, subprocess.CalledProcessError) and error.returncode != 255:
                raise
            failures += 1
            if failures >= 6:
                raise SystemExit('连续 6 次连接失败，请核对 SSH 和转发端口后重新打开演示。') from error
        print('演示通道中断，正在重新连接…', flush=True)
        time.sleep(min(2 ** failures, 8))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['open', 'deploy', 'check', 'validate', 'stop'], default='open', nargs='?')
    parser.add_argument('--brief', action='store_true', help='将实机检查结果精简为投屏摘要')
    args = parser.parse_args()
    action = args.action
    if args.brief and action != 'check':
        parser.error('--brief 仅用于 check')
    if action == 'deploy':
        subprocess.run([*SSH, 'cannlab', 'mkdir', '-p', '-m', '700', ROOT], check=True)
        subprocess.run(['rsync', '-az', '--exclude=.env*', '--exclude=node_modules', '--exclude=dist',
                        '--exclude=.local', '--exclude=test-results', '--exclude=__pycache__',
                        str(SOURCE) + '/', 'cannlab:' + ROOT + '/app/'], check=True)
        manage('install')
        manage('restart')
    elif action == 'open':
        manage('start')
        connect()
    elif args.brief:
        show_checks()
    else:
        manage(action)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        pass
