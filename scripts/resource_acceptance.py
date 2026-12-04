#!/usr/bin/env python3
"""Verify cgroup execution and the official Harness tool pipeline."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--go', default=str(Path.home() / '.local/share/agentcloud/go/bin/go'))
    parser.add_argument('--browser', action='store_true', help='包含 cgroup 数据任务与 Harness 浏览器流程')
    args = parser.parse_args()
    group = os.environ.get('AGENTCLOUD_CGROUP_ROOT')
    if not group:
        parser.error('请通过 scripts/cgroup_run.py 或 CI 委派服务运行')
    output = ROOT / 'artifacts/resource-acceptance'
    output.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, AGENTCLOUD_ADAPTER_REPORT=str(output / 'harness.json'))
    commands = [
        ('cgroup', [args.go, 'test', '-race', '-count=1', '-json', './internal/control', '-run', '^(TestCgroup|TestLocalBinding)']),
        ('harness', ['node', '--test', 'adapters/superagent/adapter.test.mjs']),
    ]
    if args.browser:
        commands += [
            ('browser-cgroup', ['node', 'scripts/workbench_browser.mjs', '--resources', '--cgroup']),
            ('browser-harness', ['node', 'scripts/workbench_browser.mjs', '--harness', '--cgroup']),
        ]
    records = []
    for name, command in commands:
        result = subprocess.run(command, cwd=ROOT, env=env, capture_output=True, text=True, timeout=120)
        (output / (name + '.stdout.log')).write_text(result.stdout)
        (output / (name + '.stderr.log')).write_text(result.stderr)
        records.append({'name': name, 'command': command, 'exit_code': result.returncode})
        print(name, 'passed' if result.returncode == 0 else 'failed', flush=True)
        if result.returncode:
            print(result.stdout + result.stderr)
            return result.returncode
    events = [json.loads(line) for line in (output / 'cgroup.stdout.log').read_text().splitlines() if line.startswith('{')]
    files = sorted([str(p.relative_to(ROOT)) for p in (ROOT / 'internal/control').glob('*.go')]
                   + ['cmd/agentcloud/serve.go', 'adapters/superagent/index.mjs', 'adapters/superagent/adapter.test.mjs',
                      'adapters/superagent/package-lock.json', 'scripts/cgroup_run.py', 'scripts/resource_acceptance.py'])
    digest = hashlib.sha256()
    for path in files:
        digest.update(path.encode() + b'\0' + (ROOT / path).read_bytes() + b'\0')
    report = {'status': 'passed', 'recorded_at': dt.datetime.now(dt.timezone.utc).isoformat(),
              'controllers': (Path(group) / 'cgroup.controllers').read_text().split(),
              'commands': records, 'source_files': files, 'source_sha256': digest.hexdigest(),
              'passed_tests': [e['Test'] for e in events if e.get('Test') and e.get('Action') == 'pass'],
              'skipped_tests': [e['Test'] for e in events if e.get('Test') and e.get('Action') == 'skip'],
              'harness': json.loads((output / 'harness.json').read_text())}
    (output / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print('资源接入验收通过：', output / 'report.json')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
