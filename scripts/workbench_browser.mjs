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
const shared = process.argv.includes('--shared');
const harness = process.argv.includes('--harness');
const resources = process.argv.includes('--resources') || harness;
const cgroup = process.argv.includes('--cgroup');
if (cgroup && (!resources || !process.env.AGENTCLOUD_CGROUP_ROOT)) throw new Error('--cgroup 需要 --resources 和委派的 cgroup 运行环境');
let resourceEvidence;
const output = process.env.AGENTCLOUD_BROWSER_OUTPUT || join(root, harness ? 'artifacts/workbench-harness' : cgroup ? 'artifacts/workbench-cgroup' : resources ? 'artifacts/workbench-resources' : shared ? 'artifacts/workbench-shared' : 'artifacts/workbench-browser');
let initialQueue, sharedPool, handoff, harnessEvidence;
const templates = ['billing', 'pagination', 'logs'];
const fixedSource = trial => resources ? '"checks_passed": 3' : shared ? ['((seconds + 59) // 60) * rate', '(number - 1) * size', 'line.strip() for line in lines if line.strip()'][trial - 1] : 'sum(values) / len(values)';
const stationName = trial => shared ? ['修复计费边界', '修复接口分页', '修复日志清洗'][trial - 1] : `Python 作业调试 ${trial}`;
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
    let buffer = '';
    const timer = setTimeout(() => reject(new Error(`process startup timed out (${child.spawnfile}): ${buffer}`)), 30000);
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
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 60000);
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
  async wait(expression, timeout = 12000) {
    await this.evaluate(`(async () => { const deadline = Date.now()+${timeout}; while (Date.now()<deadline) { if (${expression}) return true; await new Promise(r=>setTimeout(r,80)); } throw new Error(${JSON.stringify('UI timeout: ' + expression)}); })()`);
  }
  async screenshot(name) {
    await this.evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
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
  server = spawn(join(root, 'bin/agentcloud'), ['serve', '--listen', `127.0.0.1:${port}`, '--data-dir', join(temporary, 'data'), '--database-url', '', '--model-url', shared ? 'mock://workbench-rehearsal' : '', '--workbench', '--allow-local-shell', ...(harness ? ['--local-workspace-root', join(temporary, 'tickets')] : []), ...(cgroup ? ['--tool-cgroup-root',process.env.AGENTCLOUD_CGROUP_ROOT,'--tool-pids','32'] : []), ...(resources ? ['--local-resources','--tool-concurrency','2','--tool-threads','1','--tool-memory-mb','128','--host-reserve-mb','256'] : []), ...(shared ? ['--workbench-model', 'agentcloud-rehearsal-fixture', '--execution-slots', '2', '--enable-autonomous-scheduler', '--scheduler-policy', 'agentcloud-v2'] : [])], {
    cwd: root, env: { ...process.env, AGENTCLOUD_TOKENS: harness ? `${token}=personal` : `${token}=personal,${otherToken}=other`, AGENTCLOUD_WORKBENCH_MODEL: '', OTEL_EXPORTER_OTLP_ENDPOINT: '', OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: '' }, stdio: ['ignore', 'pipe', 'pipe'],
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
  if (harness) {
    await mkdir(join(temporary, 'tickets'));
    await writeFile(join(temporary, 'token'), token, { mode: 0o600 });
  }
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
  if (harness) {
    const demo = spawn(process.execPath, ['adapters/superagent/demo.mjs', '--url', origin,
      '--workspace-root', join(temporary, 'tickets'), '--token-file', join(temporary, 'token'),
      '--output', join(output, 'demo')], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    let demoLog = '';
    demo.stdout.on('data', data => { demoLog += data; });
    demo.stderr.on('data', data => { demoLog += data; });
    const done = new Promise(resolve => demo.once('exit', code => resolve(code)));
    try {
      await cdp.wait(`data.sessions.length===3 && data.resources.running===2 && data.resources.queued===1`, 15000);
      await cdp.wait(`data.resources.jobs.some(j=>j.usage.samples>0)`, 10000);
      resourceEvidence = await cdp.evaluate(`({observed_at:new Date().toISOString(),resources:data.resources,events:data.events})`);
      await cdp.screenshot('active.png');
      assert.equal(await done, 0, demoLog);
      harnessEvidence = JSON.parse(await readFile(join(output, 'demo/report.json'), 'utf8'));
      await cdp.wait(`data.sessions.every(s=>s.external_tools?.at(-1)?.status==='COMPLETED') && data.resources.running===0`, 10000);
      await cdp.evaluate(`document.querySelector('.station').click()`);
      assert.equal(await cdp.evaluate(`document.querySelector('#task-form').hidden && document.querySelector('#lifecycle').hidden`), true);
      assert.equal(await cdp.evaluate(`document.querySelector('#stat-completed').textContent`), '3');
      assert.equal(await cdp.evaluate(`document.querySelector('#dispatch-panel').hidden`), false);
      await cdp.evaluate(`document.querySelector('#refresh-files').click()`);
      await cdp.wait(`!busy && [...document.querySelectorAll('.file-item')].some(e=>e.textContent==='· report.json')`);
      await cdp.evaluate(`[...document.querySelectorAll('.file-item')].find(e=>e.textContent==='· report.json').click()`);
      await cdp.wait(`!busy && document.querySelector('#file-content').value.includes('"checks_passed": 3')`);
      assert.equal(await cdp.evaluate(`document.documentElement.scrollWidth<=1440`), true);
      await cdp.screenshot('desktop.png');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width:390,height:844,deviceScaleFactor:1,mobile:true });
      assert.equal(await cdp.evaluate(`document.documentElement.scrollWidth<=390`), true);
      await cdp.screenshot('mobile.png');
      await cdp.evaluate(`clearTimeout(timer)`);
      await stop(server); await start();
      await cdp.reload(); await login();
      await cdp.wait(`data.sessions.length===3 && current()?.external_tools?.at(-1)?.status==='COMPLETED'`);
      const content = await cdp.evaluate(`tool('file_read',{path:'report.json'},'verify-harness').then(r=>r.result.content)`);
      assert.equal(JSON.parse(content).checks_passed, 3);
      assert.equal(await cdp.evaluate(`document.querySelector('#task-feed').textContent.includes('退出码 0')`), true);
      assert.deepEqual(errors, []);
    } finally {
      await stop(demo);
      await writeFile(join(output, 'demo.log'), demoLog);
    }
  } else {
  async function createStation(trial) {
    await cdp.evaluate(`document.querySelector('#new-workstation').click(); document.querySelector('#station-name').value='Python 作业调试 ${trial}'; document.querySelector('#create-form').requestSubmit()`);
    await cdp.wait(`document.querySelector('#workspace-title').textContent === 'Python 作业调试 ${trial}'`);
  }
  if (resources) {
    await cdp.wait(`!document.querySelector('#local-resources').hidden && data.resources.host.memory_available`);
    await cdp.evaluate(`document.querySelector('#resource-demo').click()`);
    await cdp.wait(`!busy && data.sessions.length===3 && data.resources.running===2 && data.resources.queued===1`, 15000);
    await cdp.wait(`data.resources.jobs.some(j=>(j.usage.memory_bytes||j.usage.rss_bytes)>1024*1024)`, 15000);
    resourceEvidence = await cdp.evaluate(`({observed_at:new Date().toISOString(),resources:data.resources,events:data.events})`);
    assert.equal(resourceEvidence.resources.jobs.filter(j=>j.status==='QUEUED').length,1);
    assert.ok(resourceEvidence.resources.jobs.some(j=>j.reason.includes('预算')));
    await cdp.screenshot('active.png');
    await cdp.wait(`data.sessions.every(s=>s.tasks[0]?.status==='COMPLETED') && data.resources.running===0 && data.resources.queued===0`,50000);
    const tasks=await cdp.evaluate(`data.sessions.map(s=>({sid:s.session_id,task:s.tasks[0]}))`);
    for (const [index,{sid,task}] of tasks.entries()) {
      const usage=task.steps.at(-1).usage;
      assert.equal(usage.group_drained,true);
      assert.ok((usage.peak_memory_bytes||usage.sampled_peak_rss_bytes)>1024*1024);
      assert.equal(usage.thread_budget,1);
      assert.ok(task.steps.at(-1).output.includes('"checks_passed": 3'));
      records.push({trial:index+1,session_id:sid,task_id:task.task_id,source:task.source,status:task.status,usage});
    }
    await cdp.evaluate(`document.querySelector('#open-result').click()`);
    await cdp.wait(`!busy && document.querySelector('#file-content').value.includes('"checks_passed": 3')`);
    await cdp.evaluate(`document.querySelector('#verify-continuity').click()`);
    await cdp.wait(`!busy && !!currentProof()?.verified_at`,30000);
  }
  if (shared) {
    await cdp.evaluate(`document.querySelector('#shared-example').click()`);
    await cdp.wait(`!busy && data.sessions.length===3 && data.sessions.every(s=>s.tasks.length===1)`);
    initialQueue = await cdp.evaluate(`({pool:data.pool, third_state:current().state, position:current().queue_position, active_tasks:data.sessions.filter(s=>s.tasks[0].status==='RUNNING').length})`);
    assert.equal(initialQueue.pool.used, 2);
    assert.equal(initialQueue.third_state, 'QUEUED');
    assert.equal(initialQueue.position, 1);
    assert.equal(initialQueue.active_tasks, 3);
    assert.equal(await cdp.evaluate(`document.querySelector('#task-template').value`), 'logs', 'batch selection should show its own task template');
    assert.equal(await cdp.evaluate(`document.querySelector('#pool-ratio').textContent`), '1.5×');
    await cdp.wait(`data.events.some(e=>e.kind==='session.admitted' && e.session_id===selected) && data.sessions.some(s=>s.state==='SUSPENDED' && s.tasks[0]?.waiting_model)`);
    handoff = await cdp.evaluate(`({observed_at:new Date().toISOString(),third_session_id:selected,pool:data.pool,sessions:data.sessions.map(s=>({session_id:s.session_id,state:s.state,task_status:s.tasks[0].status,waiting_model:s.tasks[0].waiting_model})),events:data.events})`);
    const admitted = handoff.events.find(e=>e.kind==='session.admitted' && e.session_id===handoff.third_session_id);
    const released = handoff.events.find(e=>e.kind==='lifecycle.suspend.completed' && e.session_id!==handoff.third_session_id && new Date(e.at)<=new Date(admitted.at));
    assert.ok(released, 'third task admitted after another workstation released its slot');
    assert.ok(handoff.events.some(e=>e.kind==='model.dispatching' && e.session_id===released.session_id && new Date(e.at)<new Date(released.at)), 'released task was waiting for a reply');
    assert.ok(!handoff.events.some(e=>e.kind==='model.completed' && e.session_id===released.session_id && new Date(e.at)<=new Date(admitted.at)), 'handoff occurred before the waiting reply completed');
    await cdp.screenshot('handoff.png');
  }
  for (const trial of (resources ? [] : shared ? [3, 1, 2] : [1, 2, 3])) {
    if (shared) await cdp.evaluate(`[...document.querySelectorAll('.station')].find(e=>e.textContent.includes(${JSON.stringify(stationName(trial))})).click()`);
    else await createStation(trial);
    if (!shared) await cdp.evaluate(`document.querySelector('#task-form').requestSubmit()`);
    await cdp.wait(`document.querySelector('#task-feed .result')?.textContent.includes('三项 Python 单元测试通过')`, shared ? 50000 : 12000);
    const result = await cdp.evaluate(`({sid:current().session_id, task:current().tasks.at(-1)})`);
    assert.equal(result.task.status, 'COMPLETED');
    if (shared) { assert.equal(result.task.template, templates[trial-1]); assert.equal(result.task.source, 'rehearsal'); }
    assert.match(result.task.steps[2].output, /FAILED/);
    assert.match(result.task.steps.at(-1).output, /OK/);
    await cdp.wait(`!busy && !document.querySelector('#open-result').disabled`);
    await cdp.evaluate(`document.querySelector('#open-result').click()`);
    await cdp.wait(`!busy && document.querySelector('#file-content').value.includes(${JSON.stringify(fixedSource(trial))}) && currentProof()?.sha256`);
    assert.equal(await cdp.evaluate(`document.querySelector('#file-name').value`), `${result.task.directory}/solution.py`);
    await cdp.evaluate(`document.querySelector(${JSON.stringify(shared ? '#demo-next' : '#verify-continuity')}).click()`);
    await cdp.wait(`!busy && !!currentProof()?.verified_at`);
    assert.equal(await cdp.evaluate(`document.querySelector('#notice').hidden`), true, 'wake progress should clear');
    assert.equal(await cdp.evaluate(`document.querySelector('#continuity-result').hidden`), false);
    if (shared) assert.equal(await cdp.evaluate(`document.querySelector('#journey-return').classList.contains('done')`), true);
    if (trial === 1) {
      if (!shared) {
        await cdp.evaluate(`document.querySelector('#lifecycle').click()`);
        await cdp.wait(`current()?.state==='SUSPENDED' && !busy`);
        await cdp.evaluate(`document.querySelector('#lifecycle').click()`);
        await cdp.wait(`current()?.state==='RUNNING' && !busy`);
      }
      await cdp.evaluate(`document.querySelector('#refresh-files').click()`);
      await cdp.wait(`!busy && [...document.querySelectorAll('.file-item')].some(e=>e.textContent==='· solution.py')`);
      await cdp.evaluate(`[...document.querySelectorAll('.file-item')].find(e=>e.textContent==='· solution.py').click()`);
      await cdp.wait(`!busy && document.querySelector('#file-content').value.includes(${JSON.stringify(fixedSource(trial))})`);
    }
    const content = await cdp.evaluate(`document.querySelector('#file-content').value`);
    records.push({ trial, session_id: result.sid, task_id: result.task.task_id, source: result.task.source, template: result.task.template || 'average', status: result.task.status, actual_fidelity: 'VOLUMES', restored_epoch: await cdp.evaluate(`current().epoch`), restored_source_sha256: createHash('sha256').update(content).digest('hex') });
    if (trial < 3) { await cdp.reload(); await cdp.wait(`document.querySelector('#workspace-title')?.textContent === ${JSON.stringify(stationName(trial))} && document.querySelector('#task-feed .result')`); }
  }
  if (shared) {
    sharedPool = await cdp.evaluate(`data.pool`);
    assert.equal(sharedPool.peak, 2);
    assert.ok(sharedPool.used <= 2);
    assert.ok(sharedPool.slot_seconds > 0);
  }
  await cdp.evaluate(`document.querySelector('#open-result').click()`);
  await cdp.wait(`!busy && document.querySelector('#file-content').value.includes(${JSON.stringify(fixedSource(shared ? 2 : 3))})`);
  await cdp.evaluate(`document.querySelector('#task-feed details:last-of-type').open=true; document.querySelector('#task-feed').scrollTop=document.querySelector('#task-feed').scrollHeight; window.scrollTo({top:0,behavior:'instant'})`);
  assert.equal(await cdp.evaluate(`document.documentElement.scrollWidth <= 1440`), true, 'desktop horizontal overflow');
  await cdp.screenshot('desktop.png');
  await cdp.evaluate(`window.scrollTo({top:document.querySelector('#workspace').offsetTop-160,behavior:'instant'})`);
  const focus = await cdp.send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false });
  await writeFile(join(output,'demo.png'),Buffer.from(focus.data,'base64'));
  await cdp.evaluate(`window.scrollTo({top:0,behavior:'instant'})`);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.evaluate(`window.scrollTo({top:0,behavior:'instant'})`);
  assert.equal(await cdp.evaluate(`document.documentElement.scrollWidth <= 390`), true, 'mobile horizontal overflow');
  assert.equal(await cdp.evaluate(`[...document.querySelectorAll('p,button,input,textarea,select,label,small,summary')].filter(e=>e.getClientRects().length).every(e=>parseFloat(getComputedStyle(e).fontSize)>=14)`), true, 'minimum readable font size');
  await cdp.screenshot('mobile.png');
  const selectedStation = await cdp.evaluate(`selected`);
  await cdp.evaluate(`document.querySelector('#new-file').click(); document.querySelector('#file-name').value='notes.md'; document.querySelector('#file-content').value='课堂记录：<img src=x onerror=alert(1)> 只作为文本保存'; document.querySelector('#file-content').dispatchEvent(new Event('input')); [...document.querySelectorAll('.station')].find(e=>e.dataset.session!==selected).click()`);
  await cdp.evaluate(`[...document.querySelectorAll('.station')].find(e=>e.dataset.session===${JSON.stringify(selectedStation)}).click()`);
  assert.equal(await cdp.evaluate(`document.querySelector('#file-content').value`), '课堂记录：<img src=x onerror=alert(1)> 只作为文本保存', 'switch lost draft');
  await cdp.evaluate(`document.querySelector('#task-template').value='logs'; document.querySelector('#task-template').dispatchEvent(new Event('change'))`);
  await cdp.reload();
  await cdp.wait(`!document.querySelector('#app').hidden && document.querySelector('#file-feedback').textContent.includes('待保存')`);
  assert.equal(await cdp.evaluate(`document.querySelector('#task-template').value`), 'logs', 'reload lost template draft');
  assert.equal(await cdp.evaluate(`document.querySelector('#file-content').value`), '课堂记录：<img src=x onerror=alert(1)> 只作为文本保存', 'reload lost draft');
  await cdp.evaluate(`document.querySelector('#save-file').click()`);
  await cdp.wait(`!busy && document.querySelector('#file-feedback').textContent.includes('已保存')`);
  await cdp.evaluate(`document.querySelector('.station.selected').focus()`);
  await cdp.evaluate(`refresh()`);
  assert.equal(await cdp.evaluate(`document.activeElement?.dataset.session`), selectedStation, 'refresh lost card focus');
  const other = await fetch(`${origin}/v1/workbench`, { headers: { Authorization: `Bearer ${otherToken}` } });
  const otherView = await other.json();
  assert.equal(otherView.sessions.length, 0, 'tenant isolation');
  assert.equal(otherView.events.length, 0, 'event tenant isolation');
  assert.equal(otherView.pool.queued, 0);
  if (resources) assert.equal(otherView.resources.jobs.length, 0);
  if (shared) await cdp.wait(`data.sessions.every(s=>s.state==='SUSPENDED')`);
  await cdp.evaluate(`clearTimeout(timer)`);
  await stop(server); await start();
  await cdp.reload(); await login();
  await cdp.wait(`data.sessions.length===3 && document.querySelector('#task-feed .result')`);
  assert.equal(await cdp.evaluate(`data.sessions.filter(s=>s.tasks[0].status==='COMPLETED').length`), 3, 'restart lost tasks');
  const note = await cdp.evaluate(`tool('file_read',{path:'notes.md'},'verify').then(r=>r.result.content)`);
  assert.equal(note, '课堂记录：<img src=x onerror=alert(1)> 只作为文本保存', 'file editor content survives restart');
  assert.deepEqual(errors, [], 'browser runtime errors');
  }
  const sourceFiles = ['internal/control/local_tool_views.go','internal/control/cgroup.go','scripts/cgroup_run.py','internal/control/resources.go','internal/control/local_resources.go','internal/control/resource_demo.go','internal/control/resource_demo.py','cmd/agentcloud/serve.go','internal/control/controller.go','internal/control/types.go','internal/control/local.go','internal/control/workbench.go','internal/control/workbench_fixtures.go','internal/control/workbench_rehearsal.go','internal/control/inference.go','internal/control/execution_slots.go','internal/control/autonomous.go','internal/control/idle_cost.go','internal/control/scheduling.go','internal/workbench/handler.go','internal/workbench/web/index.html','internal/workbench/web/app.js','internal/workbench/web/style.css','runtime/tools_server.py','scripts/workbench.py','scripts/workbench_browser.mjs'];
  if (harness) sourceFiles.push('adapters/superagent/demo.mjs','adapters/superagent/index.mjs','adapters/superagent/package-lock.json');
  const digest = createHash('sha256');
  for (const path of sourceFiles.sort()) digest.update(path + '\0').update(await readFile(join(root, path))).update('\0');
  const report = harness ? { status:'passed', recorded_at:new Date().toISOString(), scenario:'official-harness-three-tools-cgroup-browser', resource_observation:resourceEvidence, harness:harnessEvidence, source_sha256:digest.digest('hex'), source_files:sourceFiles.sort(), checks:['queue-visible','external-tool-receipts','shared-file-browser','desktop-mobile-layout','refresh-restart-files'], viewports:[[1440,900],[390,844]], browser_errors:errors } : { status: 'passed', recorded_at: new Date().toISOString(), scenario: resources ? 'browser-resource-admission-real-data-jobs' : shared ? 'browser-three-concurrent-tasks-model-wait-handoff-return' : 'browser-create-run-suspend-resume-files-refresh-restart', resource_observation:resourceEvidence, initial_queue: initialQueue, model_wait_handoff: handoff, execution_pool: sharedPool, source_sha256:digest.digest('hex'), source_files:sourceFiles.sort(), execution_backend: 'local-process', model_source: resources ? 'resource-demo-script' : shared ? 'rehearsal-fixture' : 'scripted-demo', preset_reply_delay_seconds: shared ? 6 : undefined, trials: records, viewports: [[1440,900],[390,844]], minimum_text_size_px: 14, file_editor_save: 'passed', result_shortcut: 'passed', continuity_journey: 'passed', draft_switch_and_refresh: 'passed', keyboard_focus: 'passed', restart_preserved_tasks: 3, tenant_isolation: 'passed', browser_errors: errors };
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
console.log(`浏览器验收通过：完整流程、页面刷新、服务重启、桌面与手机布局。报告：${output}`);
