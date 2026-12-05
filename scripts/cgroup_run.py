#!/usr/bin/env python3
"""Run a command in a delegated, transient systemd user service."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import uuid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inside', action='store_true', help=argparse.SUPPRESS)
    parser.add_argument('command', nargs=argparse.REMAINDER)
    args = parser.parse_args()
    command = args.command[1:] if args.command[:1] == ['--'] else args.command
    if not command:
        parser.error('请在 -- 后提供命令')
    if not args.inside:
        if not shutil.which('systemd-run'):
            parser.error('cgroup 托管启动需要 systemd 用户服务')
        unit = 'agentcloud-' + uuid.uuid4().hex[:12]
        launch = ['systemd-run', '--user', '--quiet', '--wait', '--pipe', '--collect',
                  '--unit', unit, '--property=Delegate=yes', '--property=KillMode=control-group',
                  '--property=TimeoutStopSec=15s', '--property=SendSIGKILL=yes',
                  '--working-directory', str(Path.cwd())]
        # systemd 249 requires NAME=VALUE for --setenv. Use a private file so
        # model credentials remain out of process arguments and public logs.
        environment = []
        for key in sorted(os.environ):
            if key.startswith(('AGENTCLOUD_', 'OTEL_')) or key in ('PATH', 'GOMAXPROCS', 'CHROME_BIN'):
                if key != 'AGENTCLOUD_CGROUP_ROOT':
                    value = os.environ[key].replace('\\', '\\\\').replace('"', '\\"')
                    environment.append(f'{key}="{value}"\n')
        with tempfile.TemporaryDirectory(prefix='agentcloud-environment-') as temporary:
            config = Path(temporary) / 'environment'
            descriptor = os.open(config, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, 'w') as stream:
                stream.writelines(environment)
            launch += ['--property=EnvironmentFile=' + str(config), sys.executable,
                       str(Path(__file__).resolve()), '--inside', '--', *command]
            try:
                return subprocess.run(launch).returncode
            except KeyboardInterrupt:
                subprocess.run(['systemctl', '--user', 'stop', unit], check=False)
                return 130
    membership = next((line[3:] for line in Path('/proc/self/cgroup').read_text().splitlines()
                       if line.startswith('0::')), None)
    if not membership or 'agentcloud-' not in membership or not membership.endswith('.service'):
        parser.error('需要在 AgentCloud 的独立 systemd 服务中初始化 cgroup')
    root = Path('/sys/fs/cgroup') / membership.lstrip('/')
    controllers = set((root / 'cgroup.controllers').read_text().split())
    if not {'memory', 'pids'} <= controllers:
        parser.error('当前用户服务需要委派 memory 和 pids 控制器')
    supervisor = root / 'coordinator'
    supervisor.mkdir(exist_ok=True)
    (supervisor / 'cgroup.procs').write_text(str(os.getpid()))
    selected = controllers & {'memory', 'pids', 'cpu'}
    (root / 'cgroup.subtree_control').write_text(' '.join('+' + name for name in sorted(selected)))
    os.environ['AGENTCLOUD_CGROUP_ROOT'] = str(root)
    print('cgroup 托管已启用：' + '、'.join(sorted(selected)), flush=True)
    os.execvp(command[0], command)


if __name__ == '__main__':
    raise SystemExit(main())
