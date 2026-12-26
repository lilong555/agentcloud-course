import { expect, test } from '@playwright/test';

const origin = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000';

test('手机通过独立邀请加入、点灯、重开，大屏刷新仍保留本场进度', async ({ browser, page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/show');
  const count = page.locator('.show-footer .show-score b');
  await expect(count).toHaveText('0');
  const original = page.url();
  const room = new URL(original).searchParams.get('room');
  expect(room).toMatch(/^[a-f0-9-]{36}$/);
  const qr = page.getByRole('button', { name: '放大入场二维码' });
  await qr.click();
  await expect(page.getByRole('dialog').locator('svg.show-code')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(qr).toBeFocused();
  await page.getByRole('button', { name: '复制邀请链接' }).click();
  const invite = await page.getByRole('textbox', { name: '选择并复制邀请链接' }).inputValue();
  expect(invite).toBe(origin + '/join/' + room);
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    await phone.goto(invite);
    await expect(phone.getByText('星港之夜 · 全场点灯')).toBeVisible();
    const frame = phone.frameLocator('iframe[title="游戏舞台"]');
    const target = frame.locator('canvas');
    await expect(phone.locator('.stage-toolbar')).toContainText('可玩');
    await target.tap();
    await expect(frame.locator('#hud-hint')).toContainText('点击亮起的灯塔');
    await target.tap();
    await expect(phone.locator('.player-progress [data-lit=true]')).toHaveCount(1);
    await expect(count).toHaveText('1', { timeout: 12000 });
    const firstSrc = await phone.getByTitle('游戏舞台').getAttribute('src');
    await phone.getByRole('button', { name: '重新开始', exact: true }).tap();
    await expect(phone.getByTitle('游戏舞台')).not.toHaveAttribute('src', firstSrc!);
    await expect(phone.locator('.stage-toolbar')).toContainText('可玩');
    await target.tap();
    await expect(frame.locator('#hud-hint')).toContainText('点击亮起的灯塔');
    await target.tap();
    await expect(count).toHaveText('2', { timeout: 12000 });
  } finally { await phone.close(); }
  await page.reload();
  await expect(count).toHaveText('2');
  await expect(page.locator('.harbor-fireworks')).toHaveCount(0);
  await page.getByRole('button', { name: '全屏演示' }).click();
  await expect(page.getByRole('button', { name: '退出全屏' })).toBeVisible();
  await page.getByRole('button', { name: '另开一场' }).click();
  await page.getByRole('button', { name: '留在本场' }).click();
  await expect(page).toHaveURL(original);
  await page.getByRole('button', { name: '另开一场' }).click();
  await page.getByRole('button', { name: '生成新二维码' }).click();
  await expect(page).not.toHaveURL(original);
  await expect(count).toHaveText('0');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === document.documentElement)).toBe(true);
  await page.goBack();
  await expect(count).toHaveText('2');
  await page.getByRole('link', { name: '退出演示' }).click();
  await expect(page.getByRole('heading', { name: '游戏大厅' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
});

test('投影断网保留数字，恢复后播放跨越五盏的烟花，减少动态效果时只显示星星', async ({ page }) => {
  let lights = 4, disconnected = false;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('**/api/shows/*', route => disconnected ? route.fulfill({ status: 503, json: {} })
    : route.fulfill({ json: { lights, wins: 0, rounds: 4 } }));
  await page.goto('/show');
  const total = page.locator('.show-footer .show-score b');
  await expect(total).toHaveText('4');
  await expect(page.locator('.lamp-stars [data-lit=true]')).toHaveCount(4);
  disconnected = true;
  await expect(page.getByText(/正在重新连接/)).toBeVisible();
  await expect(total).toHaveText('4');
  disconnected = false;
  lights = 6;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(total).toHaveText('6');
  await expect(page.locator('canvas[data-size=festival]')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.harbor-fireworks')).toHaveCount(0);
  lights = 10;
  await expect(total).toHaveText('10');
  await expect(page.locator('.lamp-stars [data-lit=true]')).toHaveCount(5);
  await expect(page.locator('.harbor-fireworks')).toHaveCount(0);
});

test('制作回放查看五个角色和两轮实拍，返回大屏沿用邀请，全程无需登录或生成', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', req => { if (req.method() === 'POST') writes.push(new URL(req.url()).pathname); });
  await page.goto('/show');
  await expect(page.locator('.show-footer .show-score b')).toHaveText('0');
  const original = page.url();
  await page.getByRole('button', { name: '看 AI 如何做游戏' }).click();
  await expect(page.locator('.workshop-actor')).toHaveCount(5);
  await page.getByRole('button', { name: '播放全程' }).click();
  await page.getByRole('button', { name: '暂停回放' }).click();
  await page.getByRole('button', { name: '实现 · 修改时长' }).click();
  await expect(page.locator('.reel-entry')).toContainText('45 秒');
  await page.reload();
  await expect(page.getByRole('button', { name: '修改时长', exact: true })).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.reel-entry')).toContainText('尚未上报');
  await page.keyboard.press('PageUp');
  await expect(page.locator('.reel-entry')).toContainText('45 秒');
  await page.getByRole('button', { name: '下一幕' }).click();
  await expect(page.locator('.reel-entry')).toContainText('尚未上报');
  await page.getByRole('button', { name: '修复 · 再次验证' }).click();
  await expect(page.locator('.reel-entry')).toContainText('9 项检查全部通过');
  await page.getByRole('button', { name: '对照首次检查和复验画面' }).click();
  const comparison = page.getByRole('dialog').locator('figure');
  await expect(comparison).toHaveCount(2);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.reel-entry')).toContainText('9 项检查全部通过');
  await expect.poll(() => comparison.evaluateAll(figs => figs[0].getBoundingClientRect().y === figs[1].getBoundingClientRect().y)).toBe(true);
  await page.keyboard.press('Escape');
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
  await page.getByRole('button', { name: '回到大屏' }).click();
  await expect(page).toHaveURL(original);
  expect(writes).toEqual([]);
});
