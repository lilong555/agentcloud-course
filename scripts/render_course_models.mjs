#!/usr/bin/env node
// Node 22+, local Chromium, and the pinned Mermaid bundle. Output is fully offline.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const arcade = process.argv.includes('--arcade');
const base = resolve(process.env.COURSE_MODELS_OUTPUT || join(root, 'artifacts/course-models'));
const output = arcade ? join(base, 'arcade') : base;
const bundle = resolve(process.env.MERMAID_BUNDLE || join(base, 'mermaid-11.12.2.min.js'));
const expectedHash = 'd0830a6c05546e9edb8fe20a8f545f3e0dc7c4c3134d584bad9c13a99d7a71e0';
const hash = value => createHash('sha256').update(value).digest('hex');
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
if (hash(await readFile(bundle)) !== expectedHash) throw new Error('Mermaid 11.12.2 bundle SHA-256 mismatch');
async function arcadeCatalog() {
  const page = await readFile(join(root, 'models/arcade.md'), 'utf8');
  const diagrams = [];
  for (const [, title, key] of page.matchAll(/^## (.+)\n\n\[可编辑图源\]\(arcade\/([a-z0-9-]+)\.mmd\)/gm)) {
    const id = key.toUpperCase();
    diagrams.push({ id, kind: key.startsWith('uc-') ? 'sequence' : 'arcade',
      title: title.startsWith(id + ' ') ? title.slice(id.length + 1) : title, path: `arcade/${key}.mmd` });
  }
  if (!diagrams.length || diagrams.length !== page.match(/^```mermaid$/gm)?.length) throw new Error('请先核对游戏工位图源和阅读页');
  return { diagrams };
}
const catalog = arcade ? await arcadeCatalog() : JSON.parse(await readFile(join(root, 'models/catalog.json'), 'utf8'));
await mkdir(output, { recursive: true });
const temporary = await mkdtemp(join(tmpdir(), 'agentcloud-models-'));
let chrome, socket;

async function chromiumPath() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (existsSync(p)) return p;
  const cache = join(process.env.HOME, '.cache/ms-playwright');
  if (existsSync(cache)) for (const name of (await readdir(cache)).sort().reverse()) {
    const p = join(cache, name, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(p)) return p;
  }
  throw new Error('请安装 Chromium 或设置 CHROME_BIN');
}

try {
  chrome = spawn(await chromiumPath(), ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${join(temporary, 'profile')}`, 'about:blank'], { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((resolveAddress, reject) => {
    const timer = setTimeout(() => reject(new Error('Chromium startup timed out')), 15000);
    let buffer = '';
    chrome.stderr.on('data', data => {
      buffer += data.toString();
      const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolveAddress(match[1]); }
    });
    chrome.once('error', error => { clearTimeout(timer); reject(error); });
    chrome.once('exit', code => { clearTimeout(timer); reject(new Error(`Chromium exited ${code}: ${buffer}`)); });
  });
  socket = new WebSocket(address);
  await new Promise((resolveSocket, reject) => {
    socket.addEventListener('open', resolveSocket, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0, sessionId;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const call = pending.get(message.id);
    if (call) {
      pending.delete(message.id); clearTimeout(call.timer);
      if (message.error) call.reject(new Error(JSON.stringify(message.error)));
      else call.resolve(message.result);
    }
  });
  function send(method, params = {}, session = sessionId) {
    return new Promise((resolveCall, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 30000);
      pending.set(id, { resolve: resolveCall, reject, timer });
      socket.send(JSON.stringify({ id, method, params, sessionId: session }));
    });
  }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  const target = await send('Target.createTarget', { url: 'about:blank' });
  sessionId = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
  await send('Page.enable');
  await evaluate((await readFile(bundle, 'utf8')) + '\n;void 0;');
  await evaluate(`mermaid.initialize({startOnLoad:false, securityLevel:'strict', theme:'base', deterministicIds:true, fontFamily:'Arial, Droid Sans Fallback, sans-serif', themeVariables:{primaryColor:'#eef4f1',primaryTextColor:'#173e36',primaryBorderColor:'#72968b',lineColor:'#4f6f65',secondaryColor:'#f2f4fa',tertiaryColor:'#faf8f0',fontSize:'16px'}, sequence:{useMaxWidth:false,wrap:true}, class:{useMaxWidth:false}, state:{useMaxWidth:false}})`);
  const records = [], cards = [];
  for (const [index, diagram] of catalog.diagrams.entries()) {
    const source = await readFile(join(root, 'models', diagram.path), 'utf8');
    const result = await evaluate(`(async () => { const rendered = await mermaid.render('model_${index}', ${JSON.stringify(source)}); const doc = new DOMParser().parseFromString(rendered.svg, 'text/html'); const element = doc.querySelector('svg'); const viewBox = element?.getAttribute('viewBox'); if (!viewBox) throw new Error('Missing SVG viewBox'); const svg = new XMLSerializer().serializeToString(element); const checked = new DOMParser().parseFromString(svg, 'image/svg+xml'); if (checked.querySelector('parsererror')) throw new Error('Invalid standalone SVG'); return {svg,viewBox}; })()`);
    const name = `${diagram.id.toLowerCase()}.svg`;
    await writeFile(join(output, name), result.svg);
    records.push({ id: diagram.id, source: diagram.path, source_sha256: hash(source), svg: name, viewBox: result.viewBox });
    cards.push(`<section id="${diagram.id}"><p class="eyebrow">${diagram.kind.toUpperCase()} · ${diagram.id}</p><h2>${escape(diagram.title)}</h2><p><a href="${name}">打开完整图</a> · <a href="#top">回到目录</a></p><div class="diagram">${result.svg}</div></section>`);
    console.log(`PASS ${diagram.id} ${result.viewBox}`);
  }
  const toc = catalog.diagrams.map(d => `<a href="#${d.id}">${d.id} · ${escape(d.title)}</a>`).join('');
  const title = arcade ? 'ArcadeForge · 游戏工位分析与设计' : 'AgentCloud · 第12周分析模型';
  const label = arcade ? 'ARCADEFORGE · SOFTWARE ENGINEERING' : 'AGENTCLOUD · SOFTWARE ENGINEERING · WEEK 12';
  const heading = arcade ? '从游戏创意到试玩与发布' : '从需求到分析模型';
  const description = arcade
    ? `SRS v1.1 评审稿 · ${catalog.diagrams.length} 张图。依次查看用户目标、对象、任务状态、逐用例协作、系统架构、数据与部署。`
    : 'SRS v1.0 · 16 项需求 · 17 个用例 · 24 张图。类图描述对象职责，状态图描述变化，顺序图描述一次协作。';
  await writeFile(join(output, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;background:#f5f7f5;color:#203b33;font:17px/1.7 Arial,"Droid Sans Fallback",sans-serif}main{max-width:1440px;margin:auto;padding:42px 28px}h1{font-size:38px;letter-spacing:-1px}h2{font-size:26px;margin:4px 0}.eyebrow{font-size:13px;letter-spacing:2px;color:#537365}a{color:#24644f}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:7px 24px;margin:24px 0}section{background:white;border:1px solid #dce6df;border-radius:16px;padding:24px;margin:24px 0;scroll-margin-top:16px}.diagram{overflow:auto;padding:20px 0}.diagram svg{max-width:100%;height:auto;display:block;margin:auto}@media print{nav{display:none}section{break-before:page;border:0}.diagram{overflow:visible}}@media(max-width:600px){main{padding:20px 12px}section{padding:16px}.diagram svg{max-width:none}h1{font-size:28px}}</style><main id="top"><p class="eyebrow">${label}</p><h1>${heading}</h1><p>${description}</p><nav>${toc}</nav>${cards.join('')}</main></html>`);
  await writeFile(join(output, 'render-report.json'), JSON.stringify({ renderer: 'mermaid@11.12.2', bundle_sha256: expectedHash, diagrams: records }, null, 2) + '\n');
  console.log(`已生成离线投屏页面：${join(output, 'index.html')}`);
} finally {
  socket?.close();
  if (chrome?.pid) {
    try { process.kill(-chrome.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    if (chrome.exitCode === null && chrome.signalCode === null) {
      await new Promise(resolveExit => {
        const timer = setTimeout(() => { try { process.kill(-chrome.pid, 'SIGKILL'); } catch {} }, 5000);
        chrome.once('exit', () => { clearTimeout(timer); resolveExit(); });
      });
    }
    try { process.kill(-chrome.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  await rm(temporary, { recursive: true, force: true });
}
