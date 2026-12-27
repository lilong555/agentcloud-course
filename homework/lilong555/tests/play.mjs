// 使用真实键盘和触屏事件。只固定时钟与下一颗果实，读取页面可见的状态和分数。
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { assess, checkpoints } from '../harness/rules.mjs';

const root = process.argv[2] ?? fileURLToPath(new URL('../example/', import.meta.url));
const files = new Map();
const sources = {};
const names = await readdir(root);
for (const [name, type] of [['index.html', 'text/html'], ['game.js', 'text/javascript'], ['style.css', 'text/css'], ['orchard.webp', 'image/webp']]) {
  if (name === 'orchard.webp' && !names.includes(name)) continue;
  const body = await readFile(join(root, name));
  files.set('https://orchard.test/' + name, { body, contentType: type + '; charset=utf-8' });
  sources[name] = createHash('sha256').update(body).digest('hex');
}

const browser = await chromium.launch({ chromiumSandbox: true });
const events = [];
const errors = [];
const dimensions = [];
try {
  for (const touch of [false, true]) {
    const viewport = touch ? { width: 390, height: 844 } : { width: 1366, height: 768 };
    const page = await browser.newPage({ viewport, hasTouch: touch, serviceWorkers: 'block' });
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const file = files.get(route.request().url());
      return file ? route.fulfill(file) : route.abort();
    });
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.clock.install({ time: new Date('2026-12-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-01T00:00:01Z'));
    await page.goto('https://orchard.test/index.html');
    const colored = await page.locator('#board').evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      const [r, g] = ctx.getImageData(7 * 24 + 12, 10 * 24 + 12, 1, 1).data;
      const [orange, , b] = ctx.getImageData(10 * 24 + 12, 10 * 24 + 12, 1, 1).data;
      return g > r && g > 120 && orange > 175 && b < orange;
    });
    assert.ok(colored, '首屏缺少可辨识的小蛇或果实');
    const save = async () => {
      const snapshot = await page.evaluate(() => ({
        status: document.getElementById('status').textContent.trim(),
        score: document.getElementById('score').textContent.trim(),
      }));
      assert.match(snapshot.score, /^\d+$/);
      events.push({ step: checkpoints[events.length][0], status: snapshot.status, score: Number(snapshot.score) });
    };
    const size = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
    }));
    dimensions.push({ viewport, size });
    const press = key => page.keyboard.press(key);
    const tick = steps => page.clock.runFor(200 * steps);
    if (!touch) {
      await save();
      await press('Enter');
      await save();
      await press('ArrowLeft');
      await tick(2);
      await save();
      await tick(1);
      await save();
      await press('Space');
      await save();
      await press('ArrowUp');
      await tick(15);
      await save();
      await press('Space');
      await tick(10);
      await save();
      await press('Enter');
      await save();
      await tick(3);
      await save();
      await press('ArrowUp');
      await press('ArrowDown');
      await tick(10);
      await save();
      await tick(1);
      await save();
    } else {
      await page.locator('#start').tap();
      await tick(3);
      await save();
      await page.locator('#pause').tap();
      await save();
      await page.locator('#pause').tap();
      await page.locator('[data-dir="down"]').tap();
      await tick(9);
      await save();
      await tick(1);
      await save();
      await page.locator('#start').tap();
      await save();
    }
    await page.close();
  }
  const report = { browser: browser.version(), sources, dimensions, events };
  if (process.argv[3]) await writeFile(process.argv[3], JSON.stringify(report, null, 2) + '\n');
  const verdict = assess(events);
  console.log(JSON.stringify({ ...verdict, dimensions }, null, 2));
  assert.deepEqual(errors, []);
  assert.ok(verdict.passed, '操作未满足任务书');
  for (const { viewport, size } of dimensions) {
    assert.equal(size.width, viewport.width, '页面出现横向滚动');
    assert.equal(size.height, viewport.height, '页面无法在目标高度内操作');
  }
  if (!process.argv[2]) {
    const kept = JSON.parse(await readFile(new URL('../records/final.json', import.meta.url)));
    assert.deepEqual(sources, kept.sources, '当前文件与浏览器留档版本不同');
    assert.deepEqual(events, kept.events, '实际观察与留档不同');
  }
} finally {
  await browser.close();
}
