import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Context } from '@deepseek-ai/cordis';
import SystemPrompt from '@deepseek-ai/dsh-system-prompt';
import { ToolRuntime } from '@deepseek-ai/dsh-tools';
import { createAdapter } from './index.mjs';
import * as plugin from './index.mjs';

const root = resolve(import.meta.dirname, '../..');

async function until(read, accept) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const value = await read();
    if (accept(value)) return value;
    await delay(50);
  }
  throw new Error('等待验收状态超时');
}

test('official Harness tool pipeline shares AgentCloud workspace, budget and cancellation', { timeout: 40000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'agentcloud-harness-'));
  const work = join(temporary, 'tickets');
  await mkdir(work);
  const ticketA = join(work, 'billing'), ticketB = join(work, 'logs');
  await mkdir(ticketA); await mkdir(ticketB);
  const token = randomBytes(32).toString('hex'), tokenFile = join(temporary, 'token');
  await writeFile(tokenFile, token, { mode: 0o600 });
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const args = ['serve', '--listen', `127.0.0.1:${port}`, '--database-url', '', '--data-dir', join(temporary, 'state'),
    '--workbench', '--allow-local-shell', '--local-resources', '--tool-concurrency', '1', '--tool-memory-mb', '64',
    '--host-reserve-mb', '16', '--local-workspace-root', work];
  if (process.env.AGENTCLOUD_CGROUP_ROOT) args.push('--tool-cgroup-root', process.env.AGENTCLOUD_CGROUP_ROOT);
  const server = spawn(join(root, 'bin/agentcloud'), args, { env: { ...process.env, AGENTCLOUD_TOKENS: token + '=personal', AGENTCLOUD_MODEL_URL: '', OTEL_EXPORTER_OTLP_ENDPOINT: '', OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = '';
  server.stdout.on('data', b => { logs += b; }); server.stderr.on('data', b => { logs += b; });
  t.after(async () => { server.kill('SIGTERM'); await new Promise(resolve => server.exitCode !== null ? resolve() : server.once('exit', resolve)); await rm(temporary, { recursive: true, force: true }); });
  await until(async () => logs, value => value.includes('AgentCloud listening'));
  const view = async () => (await fetch(origin + '/v1/workbench', { headers: { Authorization: 'Bearer ' + token } })).json();

  const ctx = new Context();
  const promptFiber = ctx.plugin(SystemPrompt, {});
  const toolFiber = ctx.plugin(ToolRuntime);
  await until(async () => ctx.get('tools'), Boolean);
  const adapters = [];
  t.after(async () => { await Promise.all(adapters.map(a => a.dispose())); await toolFiber.dispose(); await promptFiber.dispose(); });
  const create = directory => {
    const adapter = createAdapter({ url: origin, tokenFile, workspaceRoot: work, directory });
    adapters.push(adapter);
    return adapter;
  };
  const a = create(ticketA), b = create(ticketB);
  const releaseA = ctx.tools.register(a.definition);
  const call = (id, command, signal = new AbortController().signal) => ctx.tools.execute({ name: 'bash', callId: id, arguments: { command }, signal });
  const running = call('hold', 'printf ready > ready; while [ ! -f release ]; do sleep 0.05; done; printf one >> once');
  await until(view, v => v.resources.running === 1 && v.resources.jobs[0].usage.samples > 0);
  releaseA();
  const releaseB = ctx.tools.register(b.definition);
  const abort = new AbortController();
  const queued = call('waiting', 'printf bad > should-not-exist', abort.signal);
  await until(view, v => v.resources.queued === 1);
  abort.abort();
  const canceled = await queued;
  assert.equal(canceled.isError, true);
  await writeFile(join(ticketA, 'release'), 'go');
  const completed = await running;
  assert.equal(completed.isError, false, JSON.stringify(completed));
  assert.equal(JSON.parse(completed.value).status, 'COMPLETED');
  assert.equal(await readFile(join(ticketA, 'once'), 'utf8'), 'one');
  await assert.rejects(readFile(join(ticketB, 'should-not-exist')), { code: 'ENOENT' });
  releaseB();
  const removeAgain = ctx.tools.register(a.definition);
  const repeated = await call('hold', 'printf ready > ready; while [ ! -f release ]; do sleep 0.05; done; printf one >> once');
  assert.equal(repeated.isError, false);
  assert.equal(await readFile(join(ticketA, 'once'), 'utf8'), 'one');
  const changed = await call('hold', 'printf changed');
  assert.equal(changed.isError, true);
  await writeFile(join(ticketA, 'input.txt'), 'shared workspace');
  const read = await call('shared-file', '[[ -f input.txt ]] && cat input.txt');
  assert.equal(JSON.parse(read.value).result.stdout, 'shared workspace');
  const result = JSON.parse(read.value);
  const response = await fetch(`${origin}/v1/sessions/${result.session_id}/tools`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ tool_op_id: 'read-with-api', epoch: 1, kind: 'file_read', path: 'input.txt' }) });
  assert.equal((await response.json()).result.content, 'shared workspace');
  const workbench = await view();
  const station = workbench.sessions.find(s => s.session_id === result.session_id);
  assert.equal(station.external_workspace, true);
  assert.ok(station.external_tools.some(tool => tool.tool_op_id === result.tool_op_id && tool.output === 'shared workspace'));
  removeAgain();
  const adapterFiber = ctx.plugin(plugin, { url: origin, tokenFile, workspaceRoot: work, directory: ticketB });
  await adapterFiber;
  const long = call('stop-plugin', 'sleep 60');
  await until(view, v => v.resources.running === 1 && v.resources.jobs[0].usage.samples > 0);
  const stopping = Date.now();
  await adapterFiber.dispose();
  assert.equal((await long).isError, true);
  assert.ok(Date.now() - stopping < 5000, 'plugin disposal waited for command deadline instead of canceling');
  await until(view, v => v.resources.running === 0);
  const report = { status: 'passed', recorded_at: new Date().toISOString(), harness_version: '0.2.1-alpha.2',
    checks: ['official-tool-pipeline', 'shared-workspace', 'global-queue', 'queued-cancellation', 'idempotent-replay', 'input-conflict', 'plugin-disposal-cleanup'],
    enforcement: (await view()).resources.enforcement, usage: result.result.usage };
  if (process.env.AGENTCLOUD_ADAPTER_REPORT) await writeFile(process.env.AGENTCLOUD_ADAPTER_REPORT, JSON.stringify(report, null, 2) + '\n');
});
