'use strict';

const $ = (id) => document.getElementById(id);
let data = { sessions: [] }, selected = sessionStorage.getItem('agentcloud.selected') || '';
let directory = '.', timer, refreshing = false, busy = false, fileOwner = '', feedSignature = '';
const stateLabels = { RUNNING: '就绪', SUSPENDED: '已休眠', CHECKPOINTED: '已存档', CREATING: '准备中', QUIESCING: '存档中', SUSPENDING: '休眠中', RESUMING: '唤醒中', RECOVERY_REQUIRED: '需要核对' };
const taskLabels = { RUNNING: '执行中', COMPLETED: '已完成', NEEDS_ATTENTION: '需要查看', INTERRUPTED: '执行已中断' };
const current = () => data.sessions.find((s) => s.session_id === selected);
const node = (tag, text, className) => { const el = document.createElement(tag); el.textContent = text; if (className) el.className = className; return el; };
function notice(text = '') { $('notice').textContent = text; $('notice').hidden = !text; }

async function api(path, body) {
  let response;
  try {
    response = await fetch(path, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  } catch { throw new Error('连接暂时中断。原操作身份已保留，请重新连接后查询进度。'); }
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401) showLogin();
    const err = new Error(result.error?.message || '操作暂时无法完成，请查看当前状态。');
    err.status = response.status;
    throw err;
  }
  return result;
}

function showLogin() { clearTimeout(timer); $('login').hidden = false; $('app').hidden = true; }
function setBusy(value) { busy = value; updateControls(); }
function updateControls() {
	for (const card of document.querySelectorAll('.station')) card.disabled = busy;
  const s = current();
  const running = s?.state === 'RUNNING' && s?.gate === 'OPEN';
  const active = s?.tasks.some((t) => t.status === 'RUNNING');
  $('submit-task').disabled = busy || !running || active || !data.tasks_enabled || ($('task-source').value === 'model' && !data.model_configured);
  $('save-file').disabled = busy || !running || active;
  $('refresh-files').disabled = busy || !running;
  $('lifecycle').disabled = busy || !s || !['RUNNING', 'SUSPENDED', 'CHECKPOINTED'].includes(s.state);
  $('new-workstation').disabled = busy;
  $('task-source').querySelector('[value="model"]').disabled = !data.model_configured;
}

// Record the identity before sending a mutation. A lost response can then be
// queried/replayed with the exact input after a page refresh.
async function mutation(key, path, fields, idField) {
  const storageKey = `agentcloud.pending.${key}`;
  const prior = sessionStorage.getItem(storageKey);
  let pending;
  if (prior) {
    pending = JSON.parse(prior);
    const business = ({ epoch, expected_epoch, ...rest }) => rest;
    if (JSON.stringify(business(pending.fields)) !== JSON.stringify(business(fields)) || pending.path !== path) {
      throw new Error('上一次操作仍待确认，请保留原输入，查询工位记录后再次提交。');
    }
  } else {
    const id = crypto.randomUUID();
    pending = { path, fields, body: { ...fields, [idField]: id } };
    if (idField === 'session_id') pending.body.workspace_id = id;
    sessionStorage.setItem(storageKey, JSON.stringify(pending));
  }
  try {
    const result = await api(path, pending.body);
    if (!result.tool_op_id || result.status === 'COMPLETED') sessionStorage.removeItem(storageKey);
    return result;
  } catch (err) {
    // A definitive validation/authentication rejection has no accepted effect.
    if ([400, 401, 403, 404, 413, 429].includes(err.status)) sessionStorage.removeItem(storageKey);
    throw err;
  }
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  clearTimeout(timer);
  try {
    data = await api('/v1/workbench');
	for (const key of Object.keys(sessionStorage).filter((key) => key.startsWith('agentcloud.pending.'))) {
	  const pending = JSON.parse(sessionStorage.getItem(key));
	  const body = pending.body;
	  if (body.session_id && data.sessions.some((s) => s.session_id === body.session_id)) sessionStorage.removeItem(key);
	  if (body.task_id && data.sessions.some((s) => s.tasks.some((t) => t.task_id === body.task_id))) sessionStorage.removeItem(key);
	  const operation = body.tool_op_id || body.operation_id;
	  if (operation && data.sessions.some((s) => s.operations[operation] === 'COMPLETED')) sessionStorage.removeItem(key);
	}
    $('login').hidden = true; $('app').hidden = false;
    if (!current() && data.sessions.length) selectStation(data.sessions[0].session_id, false);
    render();
    $('connection').textContent = `已同步 · ${new Date().toLocaleTimeString('zh-CN')}`;
    $('reconnect').hidden = true;
    timer = setTimeout(refresh, 2000);
  } catch (err) {
    if (err.status !== 401) {
      notice(err.message); $('connection').textContent = '连接已暂停'; $('reconnect').hidden = false;
      if ($('app').hidden) { showLogin(); $('login-error').textContent = err.message; }
    }
  } finally { refreshing = false; }
}

function selectStation(id, redraw = true) {
  selected = id; directory = '.'; fileOwner = ''; feedSignature = '';
  sessionStorage.setItem('agentcloud.selected', id);
  $('file-name').value = ''; $('file-content').value = ''; $('file-feedback').textContent = '';
  $('file-path').textContent = '/'; $('files').replaceChildren(node('p', '点击刷新目录查看已有文件。', 'muted'));
  if (redraw) render();
}

function render() {
  $('stat-total').textContent = data.sessions.length;
  $('stat-running').textContent = data.sessions.filter((s) => s.state === 'RUNNING').length;
  $('stat-sleeping').textContent = data.sessions.filter((s) => s.state === 'SUSPENDED').length;
  $('stat-completed').textContent = data.sessions.reduce((n, s) => n + s.tasks.filter((t) => t.status === 'COMPLETED').length, 0);
  $('environment').textContent = data.backend === 'local-process' ? '本机演示 · 文件存档' : '云端沙箱 · 实时连接';
  $('empty').hidden = data.sessions.length > 0;
  $('stations').replaceChildren(...data.sessions.map((s) => {
    const card = node('button', '', `station${s.session_id === selected ? ' selected' : ''}`);
	card.disabled = busy;
    card.setAttribute('aria-pressed', String(s.session_id === selected));
    const top = node('div', '', 'station-top');
    const active = s.tasks.find((t) => t.status === 'RUNNING');
    top.append(node('span', '⌘', 'station-icon'), node('span', s.state === 'RUNNING' && active ? active.phase : stateLabels[s.state] || s.state, `status ${s.state === 'SUSPENDED' ? 'sleep' : s.state === 'RECOVERY_REQUIRED' ? 'error' : active ? 'busy' : ''}`));
    card.append(top, node('h3', s.display_name || '未命名工位'), node('p', `${s.tasks.length} 个任务 · ${s.tasks.filter((t) => t.status === 'COMPLETED').length} 个已完成`));
    card.addEventListener('click', () => selectStation(s.session_id));
    return card;
  }));
  const s = current(); $('workspace').hidden = !s;
  if (s) {
    $('workspace-title').textContent = s.display_name || '我的工位';
    $('workspace-state').textContent = `${stateLabels[s.state] || s.state} · ${s.actual_fidelity === 'MEMORY' ? '内存与文件现场' : '文件现场存档'}${s.manifest ? ' · 已有恢复点' : ''}`;
    $('lifecycle').textContent = ['SUSPENDED', 'CHECKPOINTED'].includes(s.state) ? '唤醒并继续' : '休眠存档';
    const signature = JSON.stringify([s.session_id, s.tasks]);
    if (signature !== feedSignature) {
      const feed = $('task-feed');
      const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
      const openSteps = new Set([...feed.querySelectorAll('details[open]')].map((d) => d.dataset.step));
      const entries = s.tasks.map((task) => {
        const article = node('article', '', 'task-entry');
        article.append(node('span', `${taskLabels[task.status] || task.status} · ${task.source === 'model' ? '真实模型' : '固定修复示例'}`, 'chip'), node('p', task.prompt, 'prompt'), node('p', task.phase, 'caption'));
        task.steps.forEach((step, index) => {
          const details = node('details', ''); details.dataset.step = `${task.task_id}-${index}`;
          details.open = openSteps.has(details.dataset.step);
          details.append(node('summary', step.title), node('pre', step.output)); article.append(details);
        });
        if (task.summary) article.append(node('p', task.summary, 'result'));
        if (task.error) article.append(node('p', task.error, 'error'));
        return article;
      });
      if (!entries.length) {
        const welcome = node('div', '', 'welcome');
        welcome.append(node('strong', '工位准备好了，开始一个小任务吧。'), node('p', '试试修复 Python 项目：先看失败测试，再修改代码，最后确认测试通过。你也可以在右侧保存自己的笔记。'));
        entries.push(welcome);
      }
      feed.replaceChildren(...entries); feedSignature = signature;
      if (atBottom) feed.scrollTop = feed.scrollHeight;
    }
  }
  updateControls();
}

async function perform(action) {
  if (busy) return;
  setBusy(true); notice();
  try { await action(); await refresh(); } catch (err) { notice(err.message); }
  finally { setBusy(false); }
}

async function tool(kind, fields, purpose) {
  const s = current(); if (!s) throw new Error('请先选择工位');
  const receipt = await mutation(`${s.session_id}.${purpose}`, `/v1/sessions/${s.session_id}/tools`, { epoch: s.epoch, kind, ...fields }, 'tool_op_id');
  if (receipt.status !== 'COMPLETED') throw new Error(`操作状态：${receipt.status}，请查看原回执 ${receipt.tool_op_id}`);
  if (receipt.result.error) throw new Error(receipt.result.error.message);
  return receipt;
}

async function listFiles(path = directory) {
  const sid = selected;
  const result = await tool('file_list', { path }, 'browse');
  if (sid !== selected) return;
  directory = path; $('file-path').textContent = path === '.' ? '/' : `/${path}`;
  const rows = [];
  if (path !== '.') {
    const back = node('button', '↰ 上级目录', 'file-item');
    back.addEventListener('click', () => perform(() => listFiles(path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.'))); rows.push(back);
  }
  JSON.parse(result.result.content || '[]').forEach((entry) => {
    const itemPath = path === '.' ? entry.name : `${path}/${entry.name}`;
    const button = node('button', `${entry.directory ? '▸' : '·'} ${entry.name}`, 'file-item');
    button.addEventListener('click', () => perform(async () => {
      if (entry.directory) return listFiles(itemPath);
      const result = await tool('file_read', { path: itemPath }, 'read');
      if (sid !== selected) return;
      $('file-name').value = itemPath; $('file-content').value = result.result.content || ''; fileOwner = sid;
      $('file-feedback').textContent = '已从工位读取';
    })); rows.push(button);
  });
  $('files').replaceChildren(...(rows.length ? rows : [node('p', '目录里还没有文件。', 'muted')]));
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const button = e.target.querySelector('button'); button.disabled = true; $('login-error').textContent = '';
  try { await api('/auth/login', { token: $('token').value }); $('token').value = ''; await refresh(); }
  catch (err) { $('login-error').textContent = err.message; } finally { button.disabled = false; }
});
$('logout').addEventListener('click', () => perform(async () => { await api('/auth/logout', {}); sessionStorage.clear(); data = { sessions: [] }; selected = ''; showLogin(); }));
$('reconnect').addEventListener('click', () => { notice(); refresh(); });
function openCreate() { $('create-error').textContent = ''; $('create-dialog').showModal(); $('station-name').focus(); }
$('new-workstation').addEventListener('click', openCreate); $('empty-create').addEventListener('click', openCreate);
$('close-dialog').addEventListener('click', () => $('create-dialog').close());
$('create-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const button = e.target.querySelector('[type="submit"]'); button.disabled = true; $('create-error').textContent = '';
  try {
    const s = await mutation('create', '/v1/sessions', { display_name: $('station-name').value.trim(), mode: 'external' }, 'session_id');
    selectStation(s.session_id, false); $('create-dialog').close(); $('station-name').value = ''; await refresh();
  } catch (err) { $('create-error').textContent = err.message; } finally { button.disabled = false; }
});
$('task-form').addEventListener('submit', (e) => { e.preventDefault(); perform(async () => {
  const s = current(); await mutation(`${s.session_id}.task`, `/v1/sessions/${s.session_id}/tasks`, { prompt: $('task-prompt').value, source: $('task-source').value }, 'task_id');
}); });
$('task-source').addEventListener('change', () => {
  $('source-help').textContent = $('task-source').value === 'model' ? '模型读取示例项目、自主调用工具修复；完成后重新运行原始验收测试。' : '按固定方案修复示例，实际写入代码并运行 Python 测试。'; updateControls();
});
$('lifecycle').addEventListener('click', () => perform(async () => {
  const s = current(); const action = ['SUSPENDED', 'CHECKPOINTED'].includes(s.state) ? 'resume' : 'suspend';
  const start = performance.now();
  await mutation(`${s.session_id}.${action}`, `/v1/sessions/${s.session_id}/${action}`, { expected_epoch: s.epoch }, 'operation_id');
  notice(action === 'resume' ? `工位已唤醒，本次请求耗时 ${((performance.now() - start) / 1000).toFixed(2)} 秒。可刷新目录核对原文件。` : '工作现场已存档。需要继续时，点击“唤醒并继续”。');
}));
$('refresh-files').addEventListener('click', () => perform(() => listFiles()));
$('new-file').addEventListener('click', () => { $('file-name').value = directory === '.' ? '' : `${directory}/`; $('file-content').value = ''; fileOwner = selected; $('file-feedback').textContent = ''; $('file-name').focus(); });
$('file-content').addEventListener('input', () => { fileOwner = selected; $('file-feedback').textContent = '内容待保存'; });
$('save-file').addEventListener('click', () => perform(async () => {
  if (fileOwner && fileOwner !== selected) throw new Error('请选择文件所属工位');
  if (!$('file-name').value.trim()) throw new Error('请填写文件路径');
  const result = await tool('file_write', { path: $('file-name').value.trim(), content: $('file-content').value }, 'write');
  $('file-feedback').textContent = `已保存 · 回执 ${result.receipt_seq}`; await listFiles();
}));
refresh();
