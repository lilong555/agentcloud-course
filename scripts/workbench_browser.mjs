#!/usr/bin/env node
// Browser acceptance via Chromium's DevTools protocol. Node 22+; no npm packages.
import { spawn } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, connect } from 'node:net';
import assert from 'node:assert/strict';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const output = process.env.AGENTCLOUD_BROWSER_OUTPUT || join(root, 'artifacts/workbench-browser');
const temporary = await mkdtemp(join(tmpdir(), 'agentcloud-browser-'));
const token = randomBytes(32).toString('hex');
const otherToken = randomBytes(32).toString('hex');
const records = [], errors = [];
let server, chrome, cdp;

async function stop(child, processGroup = false) {
  if (!child?.pid) return;
  const signal = (name) => {
    try {
      if (processGroup) process.kill(-child.pid, name);
      else child.kill(name);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  };
  if (child.exitCode === null && child.signalCode === null) {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        try { signal('SIGKILL'); } catch (error) { reject(error); }
      }, 10000);
      child.once('close', () => { clearTimeout(timer); resolve(); });
      try { signal('SIGTERM'); } catch (error) { clearTimeout(timer); reject(error); }
    });
  }
  // Chrome workers may outlive the parent and keep writing the profile.
  if (processGroup) signal('SIGKILL');
}

function waitOutput(child, expression) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('process startup timed out')), 15000);
    let buffer = '';
    const read = (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(expression);
      if (match) { clearTimeout(timer); child.stdout?.off('data', read); child.stderr?.off('data', read); resolve(match); }
    };
    child.stdout?.on('data', read); child.stderr?.on('data', read);
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`process exited ${code}: ${buffer}`)); });
  });
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.sequence = 0; this.pending = new Map(); this.events = new Map();
    ws.addEventListener('message', ({ data }) => {
      const event = JSON.parse(data);
      if (event.id) {
        const item = this.pending.get(event.id);
        if (!item) return;
        this.pending.delete(event.id); clearTimeout(item.timer);
        if (event.error) item.reject(new Error(JSON.stringify(event.error))); else item.resolve(event.result);
      }
      if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.text + ': ' + event.params.exceptionDetails.exception?.description);
      if (this.events.has(event.method)) { this.events.get(event.method)(); this.events.delete(event.method); }
    });
  }
  send(method, params = {}, sessionId = this.sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  async evaluate(expression) {
    const value = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
    return value.result.value;
  }
  async reload() {
    const loaded = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('page reload timed out')), 15000);
      this.events.set('Page.loadEventFired', () => { clearTimeout(timeout); resolve(); });
    });
    await this.send('Page.reload');
    await loaded;
  }
  async wait(expression) {
    await this.evaluate(`(async () => { const deadline = Date.now()+12000; while (Date.now()<deadline) { if (${expression}) return true; await new Promise(r=>setTimeout(r,80)); } throw new Error(${JSON.stringify('UI timeout: ' + expression)}); })()`);
  }
  async screenshot(name) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    await writeFile(join(output, name), Buffer.from(data, 'base64'));
  }
}

async function chromiumPath() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const path of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (existsSync(path)) return path;
  const cache = join(process.env.HOME, '.cache/ms-playwright');
  if (existsSync(cache)) {
    for (const name of (await readdir(cache)).sort().reverse()) {
      const binary = join(cache, name, 'chrome-headless-shell-linux64/chrome-headless-shell');
      if (existsSync(binary)) return binary;
    }
  }
  throw new Error('请安装 Chromium 或通过 CHROME_BIN 指定浏览器');
}

const socket = createServer();
await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const origin = `http://127.0.0.1:${port}`;

async function start() {
  server = spawn(join(root, 'bin/agentcloud'), ['serve', '--listen', `127.0.0.1:${port}`, '--data-dir', join(temporary, 'data'), '--database-url', '', '--model-url', '', '--workbench', '--allow-local-shell'], {
    cwd: root, env: { ...process.env, AGENTCLOUD_TOKENS: `${token}=personal,${otherToken}=other`, AGENTCLOUD_WORKBENCH_MODEL: '', OTEL_EXPORTER_OTLP_ENDPOINT: '', OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: '' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitOutput(server, /AgentCloud listening/);
  const deadline = Date.now() + 5000;
  while (true) {
    const listening = await new Promise((resolve) => {
      const socket = connect(port, '127.0.0.1');
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => resolve(false));
    });
    if (listening) break;
    if (Date.now() > deadline) throw new Error('server listen timeout');
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}

async function login() {
  await cdp.wait(`document.querySelector('#login') && !document.querySelector('#login').hidden`);
  await cdp.evaluate(`document.querySelector('#token').value=${JSON.stringify(token)};document.querySelector('#login-form').requestSubmit()`);
  await cdp.wait(`!document.querySelector('#app').hidden`);
}

try {
  await mkdir(output, { recursive: true });
  await start();
  chrome = spawn(await chromiumPath(), ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${join(temporary, 'chrome')}`, 'about:blank'], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const [, address] = await waitOutput(chrome, /DevTools listening on (ws:\/\/[^\s]+)/);
  const ws = new WebSocket(address);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  cdp = new CDP(ws);
  const target = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const attached = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
  cdp.sessionId = attached.sessionId;
  await cdp.send('Runtime.enable'); await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: origin }); await login();
  assert.equal(await cdp.evaluate(`Object.keys(localStorage).length`), 0);
  for (let trial = 1; trial <= 3; trial++) {
    await cdp.evaluate(`document.querySelector('#new-workstation').click(); document.querySelector('#station-name').value='Python 作业调试 ${trial}'; document.querySelector('#create-form').requestSubmit()`);
    await cdp.wait(`document.querySelector('#workspace-title').textContent === 'Python 作业调试 ${trial}'`);
    await cdp.evaluate(`document.querySelector('#task-form').requestSubmit()`);
    await cdp.wait(`document.querySelector('#task-feed .result')?.textContent.includes('三项 Python 单元测试通过')`);
    const result = await cdp.evaluate(`({sid:current().session_id, task:current().tasks.at(-1)})`);
    assert.equal(result.task.status, 'COMPLETED');
    assert.match(result.task.steps[2].output, /FAILED/);
    assert.match(result.task.steps.at(-1).output, /OK/);
    await cdp.wait(`!document.querySelector('#lifecycle').disabled`);
    await cdp.evaluate(`document.querySelector('#lifecycle').click()`);
    await cdp.wait(`current()?.state==='SUSPENDED' && !busy`);
    await cdp.evaluate(`document.querySelector('#lifecycle').click()`);
    await cdp.wait(`current()?.state==='RUNNING' && current().epoch===2 && !busy`);
    await cdp.evaluate(`document.querySelector('#refresh-files').click()`);
    await cdp.wait(`!busy && [...document.querySelectorAll('.file-item')].some(e=>e.textContent==='▸ tasks')`);
    await cdp.evaluate(`[...document.querySelectorAll('.file-item')].find(e=>e.textContent==='▸ tasks').click()`);
    await cdp.wait(`!busy && document.querySelector('#file-path').textContent==='/tasks'`);
    const dirname = result.task.directory.split('/')[1];
    await cdp.evaluate(`[...document.querySelectorAll('.file-item')].find(e=>e.textContent===${JSON.stringify('▸ ' + dirname)}).click()`);
    await cdp.wait(`!busy && [...document.querySelectorAll('.file-item')].some(e=>e.textContent==='· solution.py')`);
    await cdp.evaluate(`[...document.querySelectorAll('.file-item')].find(e=>e.textContent==='· solution.py').click()`);
    await cdp.wait(`!busy && document.querySelector('#file-content').value.includes('sum(values) / len(values)')`);
    const content = await cdp.evaluate(`document.querySelector('#file-content').value`);
    records.push({ trial, session_id: result.sid, task_id: result.task.task_id, source: result.task.source, status: result.task.status, actual_fidelity: 'VOLUMES', restored_epoch: 2, restored_source_sha256: createHash('sha256').update(content).digest('hex') });
    if (trial < 3) { await cdp.reload(); await cdp.wait(`document.querySelector('#workspace-title')?.textContent === 'Python 作业调试 ${trial}' && document.querySelector('#task-feed .result')`); }
  }
  await cdp.screenshot('desktop.png');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.evaluate(`window.scrollTo(0,0)`);
  assert.equal(await cdp.evaluate(`document.documentElement.scrollWidth <= 390`), true, 'mobile horizontal overflow');
  assert.equal(await cdp.evaluate(`[...document.querySelectorAll('p,button,input,textarea,select,label,small,summary')].filter(e=>e.getClientRects().length).every(e=>parseFloat(getComputedStyle(e).fontSize)>=14)`), true, 'minimum readable font size');
  await cdp.screenshot('mobile.png');
  await cdp.evaluate(`document.querySelector('#new-file').click(); document.querySelector('#file-name').value='notes.md'; document.querySelector('#file-content').value='课堂记录：<img src=x onerror=alert(1)> 只作为文本保存'; document.querySelector('#save-file').click()`);
  await cdp.wait(`!busy && document.querySelector('#file-feedback').textContent.includes('已保存')`);
  const other = await fetch(`${origin}/v1/workbench`, { headers: { Authorization: `Bearer ${otherToken}` } });
  assert.equal((await other.json()).sessions.length, 0, 'tenant isolation');
  await cdp.evaluate(`clearTimeout(timer)`);
  await stop(server); await start();
  await cdp.reload(); await login();
  await cdp.wait(`data.sessions.length===3 && document.querySelector('#task-feed .result')`);
  assert.equal(await cdp.evaluate(`data.sessions.filter(s=>s.tasks[0].status==='COMPLETED').length`), 3, 'restart lost tasks');
  const note = await cdp.evaluate(`tool('file_read',{path:'notes.md'},'verify').then(r=>r.result.content)`);
  assert.equal(note, '课堂记录：<img src=x onerror=alert(1)> 只作为文本保存', 'file editor content survives restart');
  assert.deepEqual(errors, [], 'browser runtime errors');
  const sourceFiles = ['cmd/agentcloud/serve.go','internal/control/controller.go','internal/control/types.go','internal/control/local.go','internal/control/workbench.go','internal/workbench/handler.go','internal/workbench/web/index.html','internal/workbench/web/app.js','internal/workbench/web/style.css','runtime/tools_server.py','scripts/workbench.py','scripts/workbench_browser.mjs'];
  const digest = createHash('sha256');
  for (const path of sourceFiles.sort()) digest.update(path + '\0').update(await readFile(join(root, path))).update('\0');
  const report = { status: 'passed', recorded_at: new Date().toISOString(), scenario: 'browser-create-run-suspend-resume-files-refresh-restart', source_sha256:digest.digest('hex'), source_files:sourceFiles.sort(), execution_backend: 'local-process', model_source: 'scripted-demo', trials: records, viewports: [[1440,900],[390,844]], minimum_text_size_px: 14, file_editor_save: 'passed', restart_preserved_tasks: 3, tenant_isolation: 'passed', browser_errors: errors };
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2)+'\n');
} catch (error) {
  if (cdp) {
    console.error(await cdp.evaluate(`({loginHidden:document.querySelector('#login')?.hidden,appHidden:document.querySelector('#app')?.hidden,notice:document.querySelector('#notice')?.textContent,loginError:document.querySelector('#login-error')?.textContent,connection:document.querySelector('#connection')?.textContent})`));
    console.error(errors);
  }
  throw error;
} finally {
  cdp?.ws.close();
  try { await stop(chrome, true); } finally { await stop(server); }
  await rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`浏览器验收通过：3 次完整流程、页面刷新、服务重启、租户隔离、桌面与手机布局。报告：${output}`);
