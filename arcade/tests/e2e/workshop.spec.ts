import { expect, test } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { CreateJobRequest } from '@arcadeforge/contracts';

const arena = 'd9bba31a-0672-442e-a3c9-1416afd6b9a5';
const creator = { id: randomUUID(), displayName: '小青', canCreate: true };
const origin = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

test('从热玩榜打开公开作品，作者页可返回，海报可下载，匿名用户登录保留作品入口', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '七日热玩' }).click();
  await expect(page).toHaveURL(/order=popular/);
  const card = page.locator('[data-game-id="' + arena + '"]');
  await expect(card.locator('.ranking-count')).toHaveText(/\d+ 局/);
  await card.click();
  await expect(page.locator('.stage-score')).toContainText('可玩');
  const link = page.getByRole('link', { name: '登录后制作我的版本' });
  const next = new URL((await link.getAttribute('href'))!, origin).searchParams.get('next');
  expect(next?.split('?')[0]).toBe('/play/' + arena);
  await page.getByRole('button', { name: '分享海报' }).click();
  const poster = page.getByRole('dialog', { name: '分享海报' });
  await expect(poster.locator('canvas')).toBeVisible();
  await expect(poster.getByRole('link', { name: '保存海报' })).toHaveAttribute('href', /^blob:/);
  await page.getByRole('button', { name: '关闭海报' }).click();
  await expect(page.getByRole('button', { name: '分享海报' })).toBeFocused();
  await page.locator('.play-author').click();
  await expect(page).toHaveURL(/\/author\//);
  await expect(page.locator('.author-identity h1')).toHaveText('ArcadeForge');
  await card.click();
  await page.getByRole('link', { name: '返回作者页' }).click();
  await expect(card).toBeFocused();
});

test('改编须确认，丢失响应后重试复用同一请求编号', async ({ page }) => {
  const requests: CreateJobRequest[] = [];
  await page.route('**/api/auth/session', (r) => r.fulfill({ json: { user: creator } }));
  await page.route('**/api/jobs', (r) => {
    requests.push(r.request().postDataJSON());
    return r.fulfill({ status: 503, json: { error: { message: '请求超时' } } });
  });
  await page.goto('/play/' + arena);
  const trigger = page.getByRole('button', { name: '制作我的版本', exact: true });
  await trigger.click();
  await page.getByRole('button', { name: '取消' }).click();
  expect(requests).toHaveLength(0);
  await trigger.click();
  const save = page.getByRole('button', { name: '创建独立草稿' });
  await save.click();
  await expect(page.getByRole('alert')).toHaveText('请求超时');
  await save.click();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]).toEqual(requests[0]);
  expect(requests[0].studio).toMatchObject({ mode: 'remix', sourceId: arena, sourceVersionId: expect.any(String) });
  expect(requests[0].assets).toHaveLength(0);
  expect(requests[0].message).toBe('');
});

test('真实 SDK 在同一张画布应用参数、回到原稿，刷新保留草稿且保存只提交差异', async ({ page }) => {
  const jobId = randomUUID(),
    gameId = randomUUID(),
    versionId = randomUUID();
  const base = 'http://127.0.0.1:4100/preview/example/g/' + gameId + '/v/' + versionId + '/';
  const viewport = { width: 640, height: 400 };
  const hash = (body: string) => createHash('sha256').update(body).digest('hex');
  const sdk = await readFile('packages/runtime/public/runtime-sdk.js', 'utf8');
  const style = await readFile('packages/runtime/public/style.css', 'utf8');
  const config = JSON.stringify({ gameId, versionId, viewport, assets: [] });
  const files: Record<string, string> = {
    'style.css': style,
    'index.html':
      '<!doctype html><meta name="arcadeforge" content=\'' +
      config +
      '\'><link rel="stylesheet" href="style.css"><main id="stage"><canvas id="game" tabindex="0"></canvas><div id="hud"><span id="hud-title"></span><span id="hud-body"></span><span id="hud-score"></span><span id="hud-hint"></span></div><button id="sound"></button></main><script type="module" src="./runtime-sdk.js"></script>',
    'runtime-sdk.js': sdk,
    'game.js':
      'export function createGame(sdk){const c=sdk.canvas;return {update(){},render(){c.dataset.rate=String(sdk.tuning?.rate??7);c.dataset.title=sdk.tuning?.title??"射击"},dispose(){c.dataset.closes=String(Number(c.dataset.closes||0)+1)}}}',
    'cover.png': 'png',
  };
  const manifest = JSON.stringify({
    schemaVersion: 1,
    runtimeContract: 'arcadeforge.canvas2d.v1',
    gameId,
    versionId,
    viewport,
    entrypoint: 'index.html',
    cover: 'cover.png',
    controls: [{ kind: 'pointer', hint: '点按' }],
    assets: [],
    files: Object.entries(files).map(([path, data]) => ({
      path,
      bytes: Buffer.byteLength(data),
      sha256: hash(data),
      mime: path.endsWith('.js')
        ? 'text/javascript'
        : path.endsWith('.css')
          ? 'text/css'
          : path.endsWith('.png')
            ? 'image/png'
            : 'text/html',
    })),
    totalBytes: Object.values(files).reduce((n, x) => n + Buffer.byteLength(x), 0),
    bundleSha256: hash('example'),
  });
  let entries = 0;
  const requests: CreateJobRequest[] = [];
  await page.route(base + '*', (r) => {
    const name = new URL(r.request().url()).pathname.split('/').at(-1)!;
    if (name === 'index.html') entries++;
    return r.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType:
        name === 'manifest.json'
          ? 'application/json'
          : name.endsWith('.js')
            ? 'text/javascript'
            : name.endsWith('.css')
              ? 'text/css'
              : 'text/html',
      body: name === 'manifest.json' ? manifest : files[name],
    });
  });
  await page.route('**/api/auth/session', (r) => r.fulfill({ json: { user: creator } }));
  await page.route('**/api/config', (r) => r.fulfill({ json: { createEnabled: true } }));
  await page.route('**/api/jobs', (r) => {
    if (r.request().method() === 'GET')
      return r.fulfill({ json: { jobs: [{ jobId, gameId, versionId, status: 'succeeded', versionNo: 1 }] } });
    requests.push(r.request().postDataJSON());
    return r.fulfill({ status: 503, json: { error: { message: '暂时无法保存' } } });
  });
  await page.route('**/api/games/' + gameId, (r) =>
    r.fulfill({ json: { id: gameId, status: 'draft', tags: [], title: '射击', revision: 0 } }),
  );
  await page.route('**/api/games/' + gameId + '/chat*', (r) => r.fulfill({ json: { messages: [] } }));
  await page.route('**/api/games/' + gameId + '/versions', (r) =>
    r.fulfill({
      json: {
        versions: [
          {
            id: versionId,
            versionNo: 1,
            status: 'ready',
            gameSpec: { title: '射击' },
            workshop: {
              kind: 'shooter',
              values: { title: '射击', rate: 7, goal: 10, player: 'fighter', enemy: 'drone' },
            },
          },
        ],
      },
    }),
  );
  await page.route('**/api/games/' + gameId + '/versions/*/preview-token', (r) =>
    r.fulfill({
      json: {
        versionId,
        manifestSha256: hash(manifest),
        runtimeUrl: base + 'index.html',
        manifestUrl: base + 'manifest.json',
      },
    }),
  );
  await page.goto('/create/' + gameId + '?job=' + jobId);
  const canvas = page.frameLocator('iframe[title="游戏舞台"]').locator('canvas');
  await expect(canvas).toHaveAttribute('data-rate', '7');
  await page.locator('textarea[name=message]').fill('另一个想法');
  await page.getByRole('button', { name: '边玩边调' }).click();
  await expect(page.locator('#dial-player option[value=drone]')).toBeDisabled();
  await page.locator('#dial-rate').fill('13');
  await expect(canvas).toHaveAttribute('data-rate', '13');
  await expect(page.locator('.preview-timing')).toContainText('已应用');
  await expect(page.getByRole('button', { name: '发布此版本' })).toHaveCount(0);
  for (const [width, height] of [[480, 320], [540, 320], [568, 320], [667, 375], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#studio-stage').evaluate(e => e.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const picker = page.getByRole('combobox', { name: '版本', exact: true });
    expect((await picker.boundingBox())!.width).toBeGreaterThanOrEqual(94);
    expect((await page.locator('.studio-stage label span').boundingBox())!.height).toBeLessThan(25);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width >= 540) await expect(page.locator('.tune-save')).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: '对比原稿' }).click();
  await expect(canvas).toHaveAttribute('data-rate', '7');
  await expect(canvas).toHaveAttribute('data-closes', '2');
  await page.getByRole('button', { name: '看调整效果' }).click();
  await expect(canvas).toHaveAttribute('data-rate', '13');
  await page.getByLabel('开场标题').fill('星港 · 夜航');
  await expect(canvas).toHaveAttribute('data-title', '星港 · 夜航');
  await expect(page.locator('.project-title h1')).toHaveText('星港 · 夜航');
  expect(entries).toBe(1);
  await page.reload();
  await expect(canvas).toHaveAttribute('data-rate', '13');
  await expect(canvas).toHaveAttribute('data-title', '星港 · 夜航');
  await page.locator('.tune-save').click();
  await expect(page.getByRole('alert')).toHaveText('暂时无法保存');
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    gameId,
    baseVersionId: versionId,
    assets: [],
    message: '',
    studio: { mode: 'tune', changes: { title: '星港 · 夜航', rate: 13 } },
  });
  await page.getByRole('button', { name: '恢复原稿' }).click();
  await expect(canvas).toHaveAttribute('data-title', '射击');
  await expect(canvas).toHaveAttribute('data-rate', '7');
  await page.getByRole('button', { name: '回到对话' }).click();
  await expect(page.locator('textarea[name=message]')).toHaveValue('另一个想法');
  await expect(page.getByRole('button', { name: '发布此版本' })).toBeVisible();
});
