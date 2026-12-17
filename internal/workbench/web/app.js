'use strict';

const $ = (id) => document.getElementById(id);
let data = { sessions: [] }, selected = sessionStorage.getItem('agentcloud.selected') || '';
let directory = '.', timer, refreshing = false, busy = false, fileOwner = '', feedSignature = '', stationSignature = '', editorDirty = false;
let templateSignature = '', timelineSignature = '', sourcesReady = false;
const sourceLabels = { 'resource-demo':'本地数据任务 · 预设脚本', 'scripted-demo': '固定修复示例', model: '真实模型', rehearsal: '离线演练 · 预设回复' };
const stateLabels = { QUEUED: '等待执行槽位', RUNNING: '就绪', SUSPENDED: '已休眠', CHECKPOINTED: '已存档', CREATING: '准备中', QUIESCING: '存档中', SUSPENDING: '休眠中', RESUMING: '唤醒中', RECOVERY_REQUIRED: '需要核对' };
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
    err.status = response.status; err.code = result.error?.code;
    throw err;
  }
  return result;
}

function showLogin() { clearTimeout(timer); $('login').hidden = false; $('app').hidden = true; }
function setBusy(value) { busy = value; updateControls(); }
function updateControls() {
	$('resource-demo').disabled = busy || data.sessions.some(s => s.tasks.some(t => t.status === 'RUNNING'));
  for (const card of document.querySelectorAll('.station')) card.disabled = busy;
  const s = current();
  const running = s?.state === 'RUNNING' && s?.gate === 'OPEN';
  const active = s?.tasks.some((t) => t.status === 'RUNNING') || s?.external_tools?.some(t => ['QUEUED', 'RUNNING'].includes(t.status));
  const accessible = running || (data.scheduler_enabled && data.pool?.limit > 0 && s && s.state !== 'RECOVERY_REQUIRED');
  $('submit-task').disabled = busy || !accessible || active || !data.tasks_enabled || ($('task-source').value === 'model' && !data.model_configured);
  $('save-file').disabled = busy || !accessible || active;
  $('refresh-files').disabled = busy || !accessible;
  $('lifecycle').disabled = busy || !s || s.external_workspace || !['RUNNING', 'SUSPENDED', 'CHECKPOINTED'].includes(s.state);
  $('new-workstation').disabled = busy;
  $('shared-example').disabled = busy || !data.scheduler_enabled;
  $('team-source').disabled = busy;
  $('task-template').disabled = busy || active;
  $('demo-next').disabled = busy || active;
  $('open-result').disabled = busy || active;
  $('verify-continuity').disabled = busy || active || s?.external_workspace;
  $('new-file').disabled = busy;
  $('file-name').disabled = busy;
  $('file-content').disabled = busy;
  $('task-source').querySelector('[value="model"]').disabled = !data.model_configured;
  $('task-source').querySelector('[value="rehearsal"]').disabled = !data.rehearsal_enabled;
  $('team-source').querySelector('[value="model"]').disabled = !data.model_configured;
  $('team-source').querySelector('[value="rehearsal"]').disabled = !data.rehearsal_enabled;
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
  if (pending.refreshEpoch) {
    pending.fields.epoch = fields.epoch; pending.body.epoch = fields.epoch;
    delete pending.refreshEpoch; sessionStorage.setItem(storageKey, JSON.stringify(pending));
  }
  try {
    const result = await api(path, pending.body);
    if (!result.tool_op_id || result.status === 'COMPLETED') sessionStorage.removeItem(storageKey);
    return result;
  } catch (err) {
    if (idField === 'tool_op_id' && ['stale_epoch', 'admission_closed'].includes(err.code)) {
      pending.refreshEpoch = true; sessionStorage.setItem(storageKey, JSON.stringify(pending));
    }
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
    renderTaskChoices();
    if (!current() && data.sessions.length) selectStation(data.sessions[0].session_id, false);
    else if (current() && !fileOwner) selectStation(selected, false);
    render();
    $('connection').textContent = `已同步 · ${new Date().toLocaleTimeString('zh-CN')}`;
    $('reconnect').hidden = true;
    timer = setTimeout(refresh, data.resources || data.sessions.some(s => s.tasks.some(t => t.status === 'RUNNING')) ? 600 : 2000);
  } catch (err) {
    if (err.status !== 401) {
      notice(err.message); $('connection').textContent = '连接已暂停'; $('reconnect').hidden = false;
      if ($('app').hidden) { showLogin(); $('login-error').textContent = err.message; }
    }
  } finally { refreshing = false; }
}

function rememberEditor() {
  if (!fileOwner) return;
  sessionStorage.setItem(`agentcloud.editor.${fileOwner}`, JSON.stringify({ directory, name: $('file-name').value, content: $('file-content').value, dirty: editorDirty, prompt: $('task-prompt').value, template: $('task-template').value }));
}

function selectStation(id, redraw = true) {
  if (id === selected && fileOwner) return;
  rememberEditor();
  selected = id; fileOwner = id; feedSignature = '';
  sessionStorage.setItem('agentcloud.selected', id);
  const saved = JSON.parse(sessionStorage.getItem(`agentcloud.editor.${id}`) || 'null');
  directory = saved?.directory || '.'; editorDirty = saved?.dirty || false;
  $('file-name').value = saved?.name || ''; $('file-content').value = saved?.content || '';
  $('file-feedback').textContent = saved ? (editorDirty ? '当前标签页草稿 · 待保存' : '上次查看内容 · 可重新读取') : '';
  const template = saved?.template || current()?.tasks.at(-1)?.template || 'average';
  $('task-template').value = template;
  $('task-prompt').value = saved?.prompt || current()?.tasks.at(-1)?.prompt || data.templates?.find(t => t.id === template)?.prompt || '修复 Python 示例项目中的平均值计算，并运行测试确认结果。';
  $('file-browser').open = false;
  $('file-path').textContent = directory === '.' ? '/' : `/${directory}`;
  $('files').replaceChildren(node('p', '任务完成后可直接查看成果，也可以浏览目录。', 'muted'));
  if (redraw) render();
}

const proofKey = (sid = selected) => `agentcloud.continuity.${sid}`;
function currentProof() {
  const proof = JSON.parse(sessionStorage.getItem(proofKey()) || 'null');
  return proof?.task_id === current()?.tasks.at(-1)?.task_id ? proof : null;
}

function renderGuide() {
  const s = current(), task = s?.tasks.at(-1), proof = currentProof();
  const completed = task?.status === 'COMPLETED';
  $('demo-guide').hidden = !data.scheduler_enabled;
  $('shared-example').hidden = !!s && !sessionStorage.getItem('agentcloud.squad');
  $('team-source-label').hidden = $('shared-example').hidden;
  $('demo-next').hidden = !s;
  $('open-result').hidden = !completed;
  $('verify-continuity').hidden = !completed || !proof;
  $('continuity-result').hidden = !proof?.verified_at;
  $('continuity-result').textContent = proof?.verified_at ? `✓ 现场已找回 · 存档前后的文件内容一致 · ${new Date(proof.verified_at).toLocaleTimeString('zh-CN')} 核对` : '';
  const events = data.events || [];
  const milestones = [data.sessions.some(item => item.tasks.length), events.some(e => e.kind === 'lifecycle.suspend.completed'), events.some(e => e.kind === 'lifecycle.resume.completed'), !!proof?.verified_at];
  ['create', 'task', 'save', 'return'].forEach((name, i) => {
    const el = $(`journey-${name}`); el.classList.toggle('done', milestones[i]);
    if (!milestones[i] && milestones.slice(0, i).every(Boolean)) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  let title = '跑了 61 秒，为什么只扣了一分钟？';
  let description = '校园云实验室上线前，一次派出三项修复。核对计费、找回首页漏掉的记录、清理日志空行。';
  let action = '开始一个任务 →', status = sourceHelp($('team-source').value);
  if (s) {
    title = '独立任务，共享执行资源';
    description = '任务各自保留源码和测试，执行时申请共享槽位。';
    if (task?.status === 'RUNNING') {
      title = '小队正在推进，切换工位查看各自进度';
      description = s.queue_position ? `当前任务排在第 ${s.queue_position} 位；其他工位等待回复时，调度器可安排存档让位。` : task.waiting_model ? '当前任务等待回复，调度器正在评估驻留与存档成本。' : task.phase;
      action = '任务进行中…';
      status = sourceHelp(task.source);
    } else if (completed) {
      title = proof?.verified_at ? '成果已核对，接手下一步工作' : proof ? '核对这个任务的存档成果' : '这个任务已完成，查看交付代码';
      description = proof?.verified_at ? '各任务保留自己的文件与记录，可继续编辑和验收。' : proof ? '存档、唤醒后重新读取同一份代码，核对文件内容。' : '测试已通过。打开修复代码，也可以切换查看其他任务。';
      action = proof && !proof.verified_at ? '存档并继续 →' : '查看修复成果 →';
      status = proof?.verified_at ? '已完成文件内容核对' : '结果来自实际代码与测试';
    } else if (task) {
      title = '任务有进展需要你查看'; description = task.error || task.phase;
      action = '查看任务记录 →';
    }
  }
  $('guide-title').textContent = title; $('guide-description').textContent = description;
  $('demo-next').textContent = action; $('guide-status').textContent = status;
}

function render() {
  renderTaskChoices();
  $('stat-total').textContent = data.sessions.length;
  $('stat-running').textContent = data.sessions.filter((s) => s.state === 'RUNNING').length;
  $('stat-sleeping').textContent = data.sessions.filter((s) => s.state === 'SUSPENDED').length;
  $('stat-completed').textContent = data.sessions.reduce((n, s) => n + s.tasks.filter((t) => t.status === 'COMPLETED').length + (s.external_tools || []).filter(t => t.status === 'COMPLETED' && t.exit_code === 0).length, 0);
  renderPool();
  renderResources();
  renderGuide();
  renderDispatch();
  $('environment').textContent = data.resources ? '本机资源调度 · 实测占用' : data.backend === 'local-process' ? '本机演示 · 文件存档' : '云端沙箱 · 实时连接';
  $('empty').hidden = data.sessions.length > 0;
  const cards = JSON.stringify(data.sessions.map(s => [s.session_id, s.display_name, s.state, s.queue_position, s.active_tools, s.tasks.map(t => [t.status, t.phase, t.waiting_model]), s.external_tools?.map(t => [t.status, t.exit_code])]).concat([selected]));
  if (cards !== stationSignature) {
    const focused = document.activeElement?.dataset.session;
    $('stations').replaceChildren(...data.sessions.map((s) => {
      const card = node('button', '', `station${s.session_id === selected ? ' selected' : ''}`);
      card.disabled = busy;
      card.dataset.session = s.session_id;
      card.setAttribute('aria-pressed', String(s.session_id === selected));
      const top = node('div', '', 'station-top');
      const external = s.external_tools?.at(-1);
      const active = s.tasks.find((t) => t.status === 'RUNNING') || (external && ['QUEUED', 'RUNNING'].includes(external.status) ? { phase: external.status === 'QUEUED' ? '等待资源预算' : '工具执行中' } : null);
      top.append(node('span', s.state === 'SUSPENDED' ? '☾' : '⌘', 'station-icon'), node('span', s.queue_position ? `等待槽位 · 第 ${s.queue_position} 位` : s.state === 'SUSPENDED' && active?.waiting_model ? '等待回复 · 槽位已释放' : s.state === 'RUNNING' && active ? active.phase : stateLabels[s.state] || s.state, `status ${s.state === 'SUSPENDED' ? 'sleep' : s.state === 'RECOVERY_REQUIRED' ? 'error' : active ? 'busy' : ''}`));
      const summary = s.external_workspace ? external?.status === 'COMPLETED' && external.exit_code === 0 ? '✓ 工具完成 · 成果已保留' : external?.status === 'COMPLETED' ? `退出码 ${external.exit_code} · 查看工具输出` : 'Harness 工位 · 工具回执已连接' : s.tasks.at(-1)?.status === 'COMPLETED' ? '✓ 测试通过 · 成果已保留' : s.tasks.length ? `${s.tasks.length} 个任务 · 进度自动保存` : '独立工作区 · 随时开始';
      card.append(top, node('h3', s.display_name || '未命名工位'), node('p', summary));
      card.addEventListener('click', () => selectStation(s.session_id));
      return card;
    }));
    stationSignature = cards;
    if (focused) [...$('stations').children].find(card => card.dataset.session === focused)?.focus({ preventScroll: true });
  }
  const s = current(); $('workspace').hidden = !s;
  if (s) {
    $('workspace-title').textContent = s.display_name || '我的工位';
    $('workspace-state').textContent = s.external_workspace ? 'Harness 共用工作目录 · 命令与文件记录' : `${stateLabels[s.state] || s.state} · ${s.actual_fidelity === 'MEMORY' ? '内存与文件现场' : '文件现场存档'}${s.manifest ? ' · 已有恢复点' : ''}`;
    $('task-form').hidden = !!s.external_workspace;
    $('lifecycle').hidden = !!s.external_workspace;
    $('scheduler-reason').textContent = schedulerDescription(s);
    $('lifecycle').textContent = ['SUSPENDED', 'CHECKPOINTED'].includes(s.state) ? '唤醒并继续' : '休眠存档';
    const signature = JSON.stringify([s.session_id, s.tasks, s.external_tools]);
    if (signature !== feedSignature) {
      const feed = $('task-feed');
      const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 70;
      const openSteps = new Set([...feed.querySelectorAll('details[open]')].map((d) => d.dataset.step));
      const entries = s.tasks.map((task) => {
        const article = node('article', '', 'task-entry');
        article.append(node('span', `${taskLabels[task.status] || task.status} · ${sourceLabels[task.source] || task.source}`, 'chip'), node('p', task.prompt, 'prompt'), node('p', task.phase, 'caption'));
        task.steps.forEach((step, index) => {
          const details = node('details', ''); details.dataset.step = `${task.task_id}-${index}`;
          details.open = openSteps.has(details.dataset.step) || (!feedSignature && index === task.steps.length - 1 && task.status === 'COMPLETED');
          details.append(node('summary', step.title), node('pre', step.output));
          if (step.usage) {
            const usage = step.usage, memory = usage.source === 'linux_cgroup_v2' ? `内核内存峰值 ${bytes(usage.peak_memory_bytes)}` : `进程组 RSS 采样峰值 ${bytes(usage.sampled_peak_rss_bytes)}`;
            details.append(node('p', `${memory} · CPU 时间 ${usage.cpu_ms} ms · ${usage.group_drained ? '执行范围已清理' : '清理待核对'}${usage.oom_kills ? ` · 内存超限终止 ${usage.oom_kills} 次` : ''}`, 'caption'));
          }
          article.append(details);
        });
        if (task.summary) article.append(node('p', task.summary, 'result'));
        if (task.error) article.append(node('p', task.error, 'error'));
        return article;
      });
      for (const tool of s.external_tools || []) {
        const article = node('article', '', 'task-entry');
        const status = { QUEUED: '等待资源', RUNNING: '命令执行中', COMPLETED: '执行已完成', CANCELED: '已取消', OUTCOME_UNKNOWN: '请核对执行结果' };
        article.append(node('span', status[tool.status] || tool.status, 'chip'), node('p', tool.tool_op_id, 'caption'), node('pre', tool.output || tool.error || '工具回执已登记。'));
        if (tool.status === 'COMPLETED') article.append(node('p', `退出码 ${tool.exit_code}${tool.usage?.peak_memory_bytes ? ` · 内核内存峰值 ${bytes(tool.usage.peak_memory_bytes)}` : ''}`, 'caption'));
        entries.push(article);
      }
      if (!entries.length) {
        const welcome = node('div', '', 'welcome');
        welcome.append(node('strong', s.external_workspace ? 'Harness 工位已连接。' : '工位准备好了，开始一个小任务吧。'), node('p', s.external_workspace ? '工具命令在此展示进度与结果，右侧可浏览同一工作目录。' : '试试修复 Python 项目：先看失败测试，再修改代码，最后确认测试通过。你也可以在右侧保存自己的笔记。'));
        entries.push(welcome);
      }
      feed.replaceChildren(...entries); feedSignature = signature;
      if (atBottom) feed.scrollTop = feed.scrollHeight;
    }
  }
  updateControls();
}

function sourceHelp(source) {
  return source === 'model' ? '使用已配置的模型服务 · 按实际请求运行' : source === 'rehearsal' ? '预设模型回复 · 每轮等待 6 秒 · 工具实际执行' : '预设修复方案 · 文件和 Python 测试实际执行';
}

function renderTaskChoices() {
  const signature = JSON.stringify(data.templates || []);
  if (signature !== templateSignature) {
    const prior = $('task-template').value || current()?.tasks.at(-1)?.template || 'average';
    $('task-template').replaceChildren(...(data.templates || []).map(t => { const option = node('option', t.title); option.value = t.id; return option; }));
    $('task-template').value = prior; templateSignature = signature;
  }
  if (!sourcesReady) {
    const source = data.rehearsal_enabled ? 'rehearsal' : data.model_configured ? 'model' : 'scripted-demo';
    $('team-source').value = source; $('task-source').value = source; sourcesReady = true;
    $('source-help').textContent = sourceHelp(source);
  }
}

function renderDispatch() {
  const tasks = data.sessions.flatMap(s => [...s.tasks, ...(s.external_tools || [])]);
  $('dispatch-panel').hidden = (!data.pool?.limit && !data.resources) || !tasks.length;
  $('dispatch-title').textContent = data.resources ? '命令如何排队与接续' : '槽位正在怎样流转';
  const active = tasks.filter(t => t.status === 'RUNNING').length;
  const finished = tasks.filter(t => t.status === 'COMPLETED').length;
  $('team-progress').textContent = `${active} 项进行中 · ${finished} 项已完成`;
  const labels = { 'session.queued': '进入执行队列', 'session.admitted': '获得执行槽位', 'task.started': '后台任务已登记', 'model.dispatching': data.rehearsal_enabled ? '等待预设回复' : '等待模型回复', 'model.completed': '回复已收到', 'lifecycle.suspend.completed': '现场已存档 · 槽位已释放', 'lifecycle.resume.completed': '现场已恢复 · 继续执行' };
  Object.assign(labels, {'tool.queued':'工具进入资源队列','tool.started':'工具开始执行','tool.completed':'执行结果已保存','tool.canceled':'排队命令已取消','tool.outcome_unknown':'执行中断 · 请核对回执'});
  const events = (data.events || []).filter(e => data.resources || !e.kind.startsWith('tool.')), signature = JSON.stringify(events);
  if (signature !== timelineSignature) {
    $('dispatch-events').replaceChildren(...events.slice(-7).reverse().map(event => {
      const row = node('li', '', 'dispatch-event'); row.dataset.kind = event.kind;
      row.append(node('time', new Date(event.at).toLocaleTimeString('zh-CN')), node('strong', data.sessions.find(s => s.session_id === event.session_id)?.display_name || '工位'), node('span', labels[event.kind] || event.kind));
      return row;
    }));
    timelineSignature = signature;
  }
  $('dispatch-caption').textContent = data.rehearsal_enabled ? '离线演练：回复与等待时长由演练配置提供；排队、存档、恢复及工具执行来自实际服务记录。' : '时间线来自服务端持久事件。工具执行期间持有槽位，安全等待期间按成本决策安排释放。';
  if (data.resources) $('dispatch-caption').textContent = '时间线来自持久回执；模型请求与本地工具分别调度。执行命令的资源在清理确认后释放。';
}

function bytes(value) { return value >= 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(1)} GiB` : `${(value / 1024 ** 2).toFixed(1)} MiB`; }
function renderResources() {
  const r = data.resources;
  $('local-resources').hidden = !r;
  $('execution-label').textContent = r ? '正在执行的命令' : '共享执行槽位';
  if (!r) return;
  $('pool-used').textContent = `${r.running} / ${r.config.concurrency}`;
  $('host-cpu').textContent = r.host.cpu_percent == null ? '采样中' : `${r.host.cpu_percent.toFixed(1)}%`;
  $('host-memory').textContent = r.host.memory_available ? bytes(r.host.memory_available_bytes) : '观测暂缺';
  $('host-total').textContent = `可见总内存 ${bytes(r.host.memory_total_bytes)}`;
  $('tool-running').textContent = `${r.running} / ${r.config.concurrency}`;
  $('tool-queued').textContent = r.queued;
  $('tool-threads').textContent = `每命令线程预算 ${r.config.threads_per_tool}`;
  const cgroup = r.accounting === 'linux_cgroup_v2';
  $('tool-reservation').textContent = `单命令${cgroup ? '内存上限' : '估计'} ${r.config.memory_per_tool_mb} MiB`;
  $('resource-help').textContent = cgroup
    ? `cgroup v2 管理每条命令及其后代，内存上限 ${r.config.memory_per_tool_mb} MiB，进程与线程数上限 ${r.config.pids_per_tool}。${r.config.cpu_quota_percent ? `CPU 配额 ${r.config.cpu_quota_percent}%（100% 为一个核心）。` : 'CPU 使用协作式线程设置。'}内存计数包含该资源组的匿名页与文件缓存，峰值由内核记录。每 100 ms 更新任务用量，每 250 ms 观察环境。`
    : `每 250 ms 观察环境，命令进程组每 100 ms 采样 RSS。RSS 合计含共享页，峰值为采样值。内存准入额为启动估计，主机预留 ${r.config.host_reserve_mb} MiB；线程设置由支持的运行库采用。`;
  const focused = document.activeElement?.dataset.cancel;
  $('resource-jobs').replaceChildren(...r.jobs.map(job => {
    const row = node('div', '', 'resource-job'); row.dataset.status = job.status;
    const copy = node('div', '', 'resource-job-copy');
    copy.append(node('strong', data.sessions.find(s => s.session_id === job.session_id)?.display_name || '工位'), node('span', job.status === 'QUEUED' ? job.reason : job.reason || '命令执行中', 'caption'));
    const metrics = node('div', '', 'resource-job-metrics');
    metrics.append(node('span', job.status === 'QUEUED' ? '排队中' : cgroup ? `内存 ${bytes(job.usage.memory_bytes || 0)} · ${job.usage.tasks || 0} 个进程/线程` : `RSS ${bytes(job.usage.rss_bytes)} · ${job.usage.processes} 个进程`, 'chip'));
    const cancel = node('button', '取消命令', 'quiet'); cancel.dataset.cancel = job.tool_op_id; cancel.disabled = busy;
    cancel.addEventListener('click', () => perform(async () => {
      await api(`/v1/sessions/${job.session_id}/tools/${job.tool_op_id}/cancel`, {});
      notice('取消请求已提交。执行记录会保留，已启动命令的结果请按原回执核对。');
    }));
    if (['QUEUED','RUNNING'].includes(job.status)) metrics.append(cancel);
    row.append(copy,metrics);return row;
  }));
  if (!r.jobs.length) $('resource-jobs').append(node('p', '执行队列空闲。启动数据任务，查看实际占用与调度过程。', 'caption'));
  if (focused) [...$('resource-jobs').querySelectorAll('button')].find(b => b.dataset.cancel === focused)?.focus({preventScroll:true});
}

function renderPool() {
  const pool = data.pool;
  $('resource-panel').hidden = !pool?.limit;
  if (!pool?.limit) { $('pool-used').textContent = '按需运行'; return; }
  $('pool-used').textContent = `${pool.used} / ${pool.limit}`;
  $('pool-queued').textContent = pool.queued;
  $('pool-ratio').textContent = `${(data.sessions.length / pool.limit).toFixed(1)}×`;
  $('pool-seconds').textContent = `${pool.slot_seconds.toFixed(1)} s`;
  $('pool-policy').textContent = data.scheduler_enabled ? `自动调度 · ${data.scheduler_policy === 'agentcloud-v2' ? 'AgentCloud v2' : data.scheduler_policy}` : '手动调度';
  $('pool-help').textContent = `执行配额由服务端实时核对，峰值占用 ${pool.peak} 个槽位。统计自 ${new Date(pool.window_started_at).toLocaleTimeString('zh-CN')} 启动开始。${data.scheduler_enabled ? '空闲工位自动存档，需要时唤醒接续。' : '手动休眠工位后释放槽位，供等待工位继续执行。'}`;
}

function schedulerDescription(s) {
  if (!data.scheduler_enabled) return '';
  if (s.queue_position) return `等待共享执行槽位，当前队列第 ${s.queue_position} 位。`;
  if (s.state === 'SUSPENDED') return '工作现场已存档。提交任务或读写文件时自动申请唤醒。';
  if (s.active_tools || s.tasks.some(t => t.status === 'RUNNING' && !t.waiting_model)) return '任务执行期间保持工位可用。';
  const reason = s.scheduler?.reason;
  const labels = {
    v2_unknown_two_second_deadline: '工位空闲时自动保存现场，为其他任务留出空间。',
    v2_conditional_cost_minimum: '结合等待历史与存档、恢复成本安排释放时间。',
    v2_conditional_keep: '预计等待成本较低，保留工位以便及时继续。',
    v2_safe_wait_confirmation: '正在确认稳定等待，随后安排存档。',
    stable_wait_confirmation: '正在确认稳定等待，随后安排存档。',
    await_worker_capacity: '唤醒请求已登记，等待共享槽位。',
    await_worker_capacity_retry: '唤醒请求保留原身份，等待容量释放。',
    model_ready_return_demand_capacity_available: '已有可用槽位，正在恢复工作现场。',
    lifecycle_requires_reconciliation: '请查看工位回执，核对执行结果。'
  };
  return labels[reason] || '调度器持续观察空闲时间与切换成本。';
}

async function ensureAwake(sid) {
  const deadline = Date.now() + 35000;
  let requested = false;
  while (Date.now() < deadline) {
    data = await api('/v1/workbench'); render();
    const s = data.sessions.find(item => item.session_id === sid);
    if (!s || s.state === 'RECOVERY_REQUIRED') throw new Error('请查看工位回执，核对当前状态。');
    if (s.state === 'RUNNING' && s.gate === 'OPEN') { notice(); return s; }
    if (!data.scheduler_enabled) throw new Error('请先唤醒工位。');
    if (!requested && ['SUSPENDED', 'CHECKPOINTED'].includes(s.state)) {
      await mutation(`${sid}.wake`, `/v1/sessions/${sid}/return-demand`, { expected_epoch: s.epoch }, 'operation_id');
      requested = true;
    }
    notice(s.queue_position ? `等待执行槽位 · 第 ${s.queue_position} 位` : '正在恢复工作现场…');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('唤醒请求已登记，工位仍在等待容量。可稍后查看进度并继续原操作。');
}

async function perform(action) {
  if (busy) return;
  setBusy(true); notice();
  try { await action(); await refresh(); } catch (err) { notice(err.message); }
  finally { setBusy(false); }
}

async function tool(kind, fields, purpose) {
  const sid = selected; if (!sid) throw new Error('请先选择工位');
  let receipt;
  for (let attempt = 0; attempt < 2; attempt++) {
    const s = await ensureAwake(sid);
    try {
      receipt = await mutation(`${sid}.${purpose}`, `/v1/sessions/${sid}/tools`, { epoch: s.epoch, kind, ...fields }, 'tool_op_id');
      break;
    } catch (err) { if (attempt || !['stale_epoch', 'admission_closed'].includes(err.code)) throw err; }
  }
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
      if (canReplaceEditor()) await readFile(itemPath);
    })); rows.push(button);
  });
  $('files').replaceChildren(...(rows.length ? rows : [node('p', '目录里还没有文件。', 'muted')]));
}

function canReplaceEditor() {
  return !editorDirty || window.confirm('当前文件有待保存的修改。继续打开将替换编辑区，是否继续？');
}

async function readFile(path) {
  const result = await tool('file_read', { path }, 'read');
  const content = result.result.content || '';
  $('file-name').value = path; $('file-content').value = content;
  fileOwner = selected; editorDirty = false;
  $('file-feedback').textContent = '已从工位读取'; rememberEditor();
  return content;
}

async function sourceHash(content) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function revealResult() {
  const target = window.innerWidth <= 1100 ? document.querySelector('.file-pane') : $('workspace');
  target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
}

async function openResult() {
  const task = current()?.tasks.at(-1);
  if (task?.status !== 'COMPLETED' || !canReplaceEditor()) return;
  const path = `${task.directory}/${task.source === 'resource-demo' ? 'report.json' : 'solution.py'}`, content = await readFile(path);
  const hash = await sourceHash(content), prior = currentProof();
  sessionStorage.setItem(proofKey(), JSON.stringify({ task_id: task.task_id, path, sha256: hash, ...(prior?.sha256 === hash && prior.verified_at ? { verified_at: prior.verified_at, restored_epoch: prior.restored_epoch } : {}) }));
  await listFiles(task.directory); $('file-browser').open = false; rememberEditor(); renderGuide(); revealResult();
}

async function verifyContinuity() {
  const sid = selected, proof = currentProof();
  if (!proof || !canReplaceEditor()) return;
  notice('正在保存工作现场…');
  data = await api('/v1/workbench'); render();
  if (current().tasks.some(t => t.status === 'RUNNING')) throw new Error('请等待当前任务完成，再核对存档文件。');
  if (!data.scheduler_enabled && current().state === 'RUNNING') {
    await mutation(`${sid}.suspend`, `/v1/sessions/${sid}/suspend`, { expected_epoch: current().epoch }, 'operation_id');
  }
  const deadline = Date.now() + 35000;
  while (true) {
    data = await api('/v1/workbench'); render();
    if (['SUSPENDED', 'CHECKPOINTED'].includes(current().state)) break;
    if (current().state === 'RECOVERY_REQUIRED') throw new Error('工位需要核对，请查看当前任务记录。');
    if (Date.now() >= deadline) throw new Error('工位仍在处理存档，可稍后继续核对。');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const sleepingEpoch = current().epoch;
  notice('现场已存档，正在唤醒并读取原文件…');
  if (!data.scheduler_enabled) await mutation(`${sid}.resume`, `/v1/sessions/${sid}/resume`, { expected_epoch: sleepingEpoch }, 'operation_id');
  const content = await readFile(proof.path);
  if (await sourceHash(content) !== proof.sha256) {
    sessionStorage.removeItem(proofKey()); renderGuide();
    throw new Error('文件内容已有变化，请查看当前代码后重新建立核对记录。');
  }
  if (current().epoch <= sleepingEpoch) throw new Error('正在确认本次恢复状态，请稍后查询。');
  sessionStorage.setItem(proofKey(), JSON.stringify({ ...proof, verified_at: new Date().toISOString(), restored_epoch: current().epoch }));
  $('file-feedback').textContent = '✓ 存档前后内容一致';
  notice(); renderGuide();
  $('continuity-result').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
}

$('open-result').addEventListener('click', () => perform(openResult));
$('verify-continuity').addEventListener('click', () => perform(verifyContinuity));
$('demo-next').addEventListener('click', () => {
  if (current()?.tasks.at(-1)?.status === 'COMPLETED') {
    perform(async () => { const proof = currentProof(); await (proof && !proof.verified_at ? verifyContinuity() : openResult()); });
  } else {
    $('task-feed').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!current()?.tasks.length) $('task-prompt').focus({ preventScroll: true });
  }
});

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const button = e.target.querySelector('button'); button.disabled = true; $('login-error').textContent = '';
  try { await api('/auth/login', { token: $('token').value }); $('token').value = ''; await refresh(); }
  catch (err) { $('login-error').textContent = err.message; } finally { button.disabled = false; }
});
$('logout').addEventListener('click', () => perform(async () => { await api('/auth/logout', {}); sessionStorage.clear(); data = { sessions: [] }; selected = ''; fileOwner = ''; stationSignature = ''; sourcesReady = false; showLogin(); }));
$('reconnect').addEventListener('click', () => { notice(); refresh(); });
function openCreate() { $('create-error').textContent = ''; $('create-dialog').showModal(); $('station-name').focus(); }
$('new-workstation').addEventListener('click', openCreate); $('empty-create').addEventListener('click', openCreate);
$('shared-example').addEventListener('click', () => perform(async () => {
  const key = 'agentcloud.squad';
  let group = JSON.parse(sessionStorage.getItem(key) || 'null');
  if (!group) {
    group = { stations: [1, 2, 3].map(() => crypto.randomUUID()), tasks: [1, 2, 3].map(() => crypto.randomUUID()), source: $('team-source').value, templates: data.templates.slice(0, 3) };
    sessionStorage.setItem(key, JSON.stringify(group));
  }
  for (const [index, id] of group.stations.entries()) {
    await api('/v1/sessions', { session_id: id, workspace_id: id, display_name: group.templates[index].title, mode: 'external' });
  }
  // Registration returns before execution finishes. Keep identities for partial
  // submissions so reconnecting continues this same batch.
  for (const [index, id] of group.stations.entries()) {
    const template = group.templates[index];
    await api(`/v1/sessions/${id}/tasks`, { task_id: group.tasks[index], prompt: template.prompt, template: template.id, source: group.source });
  }
  data = await api('/v1/workbench');
  selectStation(group.stations[2], false);
  sessionStorage.removeItem(key);
  notice();
}));
$('resource-demo').addEventListener('click', () => perform(async () => {
  const key = 'agentcloud.resource-batch';
  let group = JSON.parse(sessionStorage.getItem(key) || 'null');
  if (!group) {
    group = {stations:[1,2,3].map(() => crypto.randomUUID()),tasks:[1,2,3].map(() => crypto.randomUUID())};
    sessionStorage.setItem(key,JSON.stringify(group));
  }
  const titles = ['计费数据校验','接口记录归档','日志质量汇总'];
  const templates = ['billing','pagination','logs'];
  for (const [index,id] of group.stations.entries()) await api('/v1/sessions',{session_id:id,workspace_id:id,display_name:titles[index],mode:'external'});
  for (const [index,id] of group.stations.entries()) await api(`/v1/sessions/${id}/tasks`,{task_id:group.tasks[index],template:templates[index],source:'resource-demo',prompt:`${titles[index]}：生成 20 万条样例记录，排序、压缩并独立核验，保存 JSON 报告。`});
  data=await api('/v1/workbench');selectStation(group.stations[2],false);sessionStorage.removeItem(key);notice();
}));
$('close-dialog').addEventListener('click', () => $('create-dialog').close());
$('create-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const button = e.target.querySelector('[type="submit"]'); button.disabled = true; $('create-error').textContent = '';
  try {
    const s = await mutation('create', '/v1/sessions', { display_name: $('station-name').value.trim(), mode: 'external' }, 'session_id');
    selectStation(s.session_id, false); $('create-dialog').close(); $('station-name').value = ''; await refresh();
  } catch (err) { $('create-error').textContent = err.message; } finally { button.disabled = false; }
});
$('task-form').addEventListener('submit', (e) => { e.preventDefault(); perform(async () => {
  const s = current(); await mutation(`${s.session_id}.task`, `/v1/sessions/${s.session_id}/tasks`, { prompt: $('task-prompt').value, source: $('task-source').value, template: $('task-template').value }, 'task_id');
}); });
$('task-template').addEventListener('change', () => { $('task-prompt').value = data.templates.find(t => t.id === $('task-template').value)?.prompt || ''; rememberEditor(); });
$('team-source').addEventListener('change', renderGuide);
$('task-source').addEventListener('change', () => {
  $('source-help').textContent = sourceHelp($('task-source').value); updateControls();
});
$('lifecycle').addEventListener('click', () => perform(async () => {
  const s = current(); const action = ['SUSPENDED', 'CHECKPOINTED'].includes(s.state) ? 'resume' : 'suspend';
  const start = performance.now();
  if (action === 'resume' && data.scheduler_enabled && data.pool?.limit > 0) await ensureAwake(s.session_id);
  else await mutation(`${s.session_id}.${action}`, `/v1/sessions/${s.session_id}/${action}`, { expected_epoch: s.epoch }, 'operation_id');
  notice(action === 'resume' ? `工位已唤醒，本次请求耗时 ${((performance.now() - start) / 1000).toFixed(2)} 秒。可刷新目录核对原文件。` : '工作现场已存档。需要继续时，点击“唤醒并继续”。');
}));
$('refresh-files').addEventListener('click', () => perform(async () => { await listFiles(); $('file-browser').open = true; }));
$('new-file').addEventListener('click', () => { if (!canReplaceEditor()) return; editorDirty = false; $('file-name').value = directory === '.' ? '' : `${directory}/`; $('file-content').value = ''; fileOwner = selected; $('file-feedback').textContent = ''; $('file-name').focus(); rememberEditor(); });
for (const id of ['file-name', 'file-content']) $(id).addEventListener('input', () => { fileOwner = selected; editorDirty = true; $('file-feedback').textContent = '当前标签页草稿 · 待保存'; rememberEditor(); });
$('task-prompt').addEventListener('input', rememberEditor);
$('save-file').addEventListener('click', () => perform(async () => {
  if (fileOwner && fileOwner !== selected) throw new Error('请选择文件所属工位');
  if (!$('file-name').value.trim()) throw new Error('请填写文件路径');
  const result = await tool('file_write', { path: $('file-name').value.trim(), content: $('file-content').value }, 'write');
  editorDirty = false; rememberEditor();
  if (currentProof()?.path === $('file-name').value.trim()) sessionStorage.removeItem(proofKey());
  $('file-feedback').textContent = `已保存 · 回执 ${result.receipt_seq}`; await listFiles();
}));
refresh();
