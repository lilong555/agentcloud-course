"""Private ArcadeForge course deployment on the ARM64 cannlab host."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import select
import shlex
import subprocess
import sys
import time
import urllib.request

APP = Path(__file__).resolve().parents[1]
ROOT = Path.home() / '.local/share/agentcloud-arcade'
TOOLS = ROOT / 'tools'
MODULES = TOOLS / 'node_modules'
PG = MODULES / '@embedded-postgres/linux-arm64/native/bin'
DB = ROOT / 'pgdata'
STORE = TOOLS / 's3/usr/bin/rustfs'
VERIFIER = ROOT / 'verifier.sock'
TMUX = ['tmux', '-L', 'arcadeforge-course']
NAMES = ['objects', 'api', 'web', 'worker']
RUSTFS = 'https://github.com/rustfs/rustfs/releases/download/1.1.0/rustfs-linux-aarch64-musl-v1.1.0.deb'
RUSTFS_SHA = '05dd3d1c553d474b181028961bd1ec0a01d8aedc42a6dd1fdedf885ec35ac053'


def run(*args, **kwargs):
    subprocess.run(args, check=True, **kwargs)


def install():
    TOOLS.mkdir(exist_ok=True)
    if not all(path.is_file() for path in (PG / 'postgres', MODULES / 'node-linux-arm64/bin/node', MODULES / '.bin/pnpm')):
        bootstrap = Path.home() / '.nvm/versions/node/v20.20.2/bin'
        env = os.environ.copy()
        if (bootstrap / 'npm').exists():
            env['PATH'] = str(bootstrap) + os.pathsep + env['PATH']
        run('npm', 'install', '--prefix', str(TOOLS), '--no-audit', '--no-fund', '--no-package-lock',
            '--ignore-scripts', 'node-linux-arm64@22.22.0', 'pnpm@10.34.9', '@embedded-postgres/linux-arm64@16.16.0-beta.19', env=env)
    if not (PG.parent / 'lib/libicuuc.so.60').exists():
        run('node', 'scripts/hydrate-symlinks.js', cwd=PG.parents[1])
    if not STORE.exists():
        deb = TOOLS / 'rustfs.deb'
        run('curl', '--fail', '-sSL', '--connect-timeout', '20', '--max-time', '1200',
            '--speed-limit', '1024', '--speed-time', '60', '--retry', '2', '-o', deb, RUSTFS)
        checksum = hashlib.sha256()
        with deb.open('rb') as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                checksum.update(chunk)
        if checksum.hexdigest() != RUSTFS_SHA:
            raise SystemExit('RustFS 安装包摘要校验失败')
        run('dpkg-deb', '-x', deb, TOOLS / 's3')
    run('pnpm', 'install', '--frozen-lockfile', '--reporter=silent')
    run('pnpm', 'build')


def config():
    path = ROOT / 'private.json'
    if not path.exists():
        with path.open('x') as f:
            json.dump({key: secrets.token_hex(32) for key in ('database', 'objects', 'preview')}, f)
    return json.loads(path.read_text())


def database():
    if not (DB / 'PG_VERSION').exists():
        pw = ROOT / 'init-password'
        try:
            pw.write_text(config()['database'] + '\n')
            run(PG / 'initdb', '-D', DB, '-U', 'arcade', '-E', 'UTF8', '--locale=C', '--auth=scram-sha-256',
                '--pwfile', pw, stdout=subprocess.DEVNULL)
        finally:
            pw.unlink(missing_ok=True)
    if subprocess.call([PG / 'pg_ctl', '-D', DB, 'status'], stdout=subprocess.DEVNULL) != 0:
        run(PG / 'pg_ctl', '-D', DB, '-l', ROOT / 'postgres.log', '-o', f'-h 127.0.0.1 -p 15432 -k {ROOT}', '-w', 'start')


def settings(service):
    if service == 'web':
        return {'ARCADE_API_PORT': '13081'}
    cfg = config()
    if service == 'objects':
        return {'RUSTFS_ADDRESS': '127.0.0.1:19000', 'RUSTFS_CONSOLE_ENABLE': 'false',
                'RUSTFS_ACCESS_KEY': 'ARCADEFORGECOURSE', 'RUSTFS_SECRET_KEY': cfg['objects']}
    common = {'DATABASE_URL': f"postgresql://arcade:{cfg['database']}@127.0.0.1:15432/postgres",
              'S3_ENDPOINT': 'http://127.0.0.1:19000', 'S3_BUCKET': 'arcadeforge', 'S3_ACCESS_KEY_ID': 'ARCADEFORGECOURSE',
              'S3_SECRET_ACCESS_KEY': cfg['objects'], 'APP_ORIGIN': 'http://localhost:13080'}
    if service == 'worker':
        return {**common, 'CANNLAB_ENABLED': 'true', 'VERIFIER_URL': 'http://localhost/verify', 'VERIFIER_SOCKET': str(VERIFIER)}
    return {**common, 'HOST': '127.0.0.1', 'API_PORT': '13081', 'RUNTIME_PORT': '14100',
            'RUNTIME_ORIGIN': 'http://127.0.0.1:14100', 'PREVIEW_SIGNING_KEY': cfg['preview'],
            'CREATE_MODEL_CONFIGURED': 'true', 'SEED_ENABLED': 'true'}


def serve(name):
    (ROOT / 'objects').mkdir(exist_ok=True)
    command = {'api': ['node', 'apps/api/dist/index.js'], 'worker': ['node', 'apps/worker/dist/index.js'],
               'web': ['pnpm', '--filter', '@arcadeforge/web', 'exec', 'vite', 'preview', '--host', '127.0.0.1',
                       '--port', '13080', '--strictPort'], 'objects': [str(STORE), str(ROOT / 'objects')]}[name]
    os.execvpe(command[0], command, {**os.environ, **settings(name)})


def running(name):
    return subprocess.call(TMUX + ['has-session', '-t', '=' + name], stderr=subprocess.DEVNULL) == 0


def stop(name):
    if not running(name):
        return
    run(*TMUX, 'send-keys', '-t', name + ':', 'C-c')
    for _ in range(150):
        if not running(name):
            return
        time.sleep(.2)
    raise SystemExit(name + ' 正在收尾，请检查服务日志')


def start():
    database()
    for name in NAMES:
        if not running(name):
            cmd = shlex.join([sys.executable, str(Path(__file__).resolve()), 'serve', name])
            run(*TMUX, 'new-session', '-d', '-s', name, 'exec ' + cmd + ' >>' + shlex.quote(str(ROOT / (name + '.log'))) + ' 2>&1')
        if name == 'api':
            wait_http('http://127.0.0.1:13081/readyz')
    wait_http('http://127.0.0.1:13080/api/config')
    for name in NAMES:
        if not running(name):
            raise SystemExit(name + ' 启动失败，请检查私有日志')
    print('ArcadeForge 已启动 · http://localhost:13080')


def wait_http(url):
    for _ in range(90):
        try:
            with urllib.request.urlopen(url, timeout=2) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(1)
    raise SystemExit('等待服务超时 ' + url)


def relay(name):
    if not re.fullmatch(r'browser-[0-9a-f]{12}\.sock', name):
        raise SystemExit('验证通道名称无效')
    incoming = ROOT / name
    if not incoming.is_socket() or incoming.stat().st_uid != os.getuid():
        raise SystemExit('缺少本次 SSH 验证通道')
    # A broken remote SSH session may keep its listener alive. Replace just
    # the directory entry, so a fresh connection never waits on that session.
    identity = incoming.stat().st_ino
    incoming.replace(VERIFIER)
    print('ready', flush=True)
    while VERIFIER.is_socket() and VERIFIER.stat().st_ino == identity:
        if not select.select([sys.stdin], [], [], 30)[0] or not os.read(sys.stdin.fileno(), 64):
            break


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install', 'start', 'stop', 'restart', 'serve', 'check', 'db', 'validate', 'relay', 'root'])
    parser.add_argument('name', choices=NAMES, nargs='?')
    parser.add_argument('--socket')
    args = parser.parse_args()
    os.umask(0o077)
    os.chdir(APP)
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.environ['PATH'] = os.pathsep.join([str(MODULES / 'node-linux-arm64/bin'), str(MODULES / '.bin'), os.environ['PATH']])
    if args.action == 'root':
        print(ROOT)
    elif args.action == 'relay':
        relay(args.socket or '')
    elif args.action == 'install':
        install()
    elif args.action == 'serve':
        serve(args.name)
    elif args.action == 'db':
        database()
    elif args.action == 'validate':
        for script in ['lint', 'typecheck', 'test', 'build']:
            run('pnpm', script)
        for script in ['test:integration', 'test:film']:
            run('pnpm', script, env={**os.environ, 'DATABASE_URL': settings('api')['DATABASE_URL']})
    elif args.action == 'check':
        run('node', 'scripts/check-course.mjs', env={**os.environ, **settings('worker')})
    elif args.action == 'stop':
        for name in reversed(NAMES):
            stop(name)
        if (DB / 'postmaster.pid').exists():
            run(PG / 'pg_ctl', '-D', DB, 'stop', '-m', 'fast', '-w')
    else:
        if args.action == 'restart':
            for name in ([args.name] if args.name else ['worker', 'web', 'api']):
                stop(name)
        start()


if __name__ == '__main__':
    main()
