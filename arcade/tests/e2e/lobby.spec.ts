import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function lobby(page: Page) {
  const games = ['花园', '岸边的灯塔', '银河飞船'].map((title, i) => ({
    id: String(i + 1), title, description: '试玩说明', coverUrl: null, playUrl: `/play/${i + 1}`,
    author: i === 1 ? 'PixelLab' : '工作室', tags: [i === 2 ? '射击' : '休闲'], publishedAt: null,
  }));
  const offsets: number[] = [];
  await page.route('**/api/games?offset=*', route => {
    const offset = Number(new URL(route.request().url()).searchParams.get('offset'));
    offsets.push(offset);
    return route.fulfill({ json: { games: games.slice(offset, offset + 2), nextOffset: offset ? null : 2 } });
  });
  await page.goto('/');
  await expect(page.locator('.game-card')).toHaveCount(2);
  return offsets;
}

test('用方向键切换推荐，按作者和标签查找跨页游戏，浏览器保留收藏', async ({ page }) => {
  const offsets = await lobby(page);
  const spot = page.getByRole('region', { name: '精选游戏' });
  await spot.getByRole('button', { name: '下一款推荐' }).press('ArrowRight');
  await expect(spot.getByRole('link', { name: '试玩岸边的灯塔' })).toHaveAttribute('href', '/play/2');
  const search = page.getByRole('searchbox');
  await search.fill('射击');
  const tiles = page.locator('.game-card');
  await expect(tiles).toHaveCount(1);
  await expect(tiles).toContainText('银河飞船');
  expect(offsets).toEqual([0, 2]);
  await search.fill('pixel');
  await expect(tiles).toContainText('岸边的灯塔');
  await spot.getByRole('button', { name: /收藏《岸边的灯塔》/ }).click();
  const liked = page.getByRole('button', { name: '我的收藏' });
  await liked.click();
  await expect(liked).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(search).toHaveValue('pixel');
  await expect(liked).toHaveAttribute('aria-pressed', 'true');
  await expect(tiles).toHaveCount(1);
  const save = page.locator('.game-tile').getByRole('button');
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await save.click();
  await expect(page.getByText('没有找到匹配的游戏')).toBeVisible();
  await page.getByRole('button', { name: '查看全部游戏' }).click();
  await expect(search).toHaveValue('');
  await expect(tiles.first()).toBeVisible();
});

test('收藏写入失败有明确反馈，原游戏仍可打开', async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === 'arcadeforge:lobby:favorites') throw new DOMException('storage unavailable', 'QuotaExceededError');
      return write.call(this, name, value);
    };
  });
  await lobby(page);
  const save = page.locator('.game-tile').first().getByRole('button');
  await save.click();
  await expect(page.getByText('浏览器未允许保存收藏，请检查存储设置。')).toBeVisible();
  await expect(save).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.game-card').first()).toHaveAttribute('href', '/play/1');
});

test('空收藏直接给出引导，找到全部收藏后停止翻页，返回全部仍可加载', async ({ page }) => {
  const offsets = await lobby(page);
  const filter = page.getByRole('button', { name: '我的收藏' });
  const more = page.getByRole('button', { name: '查看更多' });
  await filter.click();
  await expect(page.getByText('还没有收藏游戏')).toBeVisible();
  await expect(more).toBeHidden();
  await page.getByRole('region', { name: '精选游戏' }).getByRole('button', { name: '收藏《花园》' }).click();
  await expect(page.locator('.game-card')).toHaveCount(1);
  await expect(page.getByText('正在查找更多作品…')).toBeHidden();
  expect(offsets).toEqual([0]);
  await filter.click();
  await more.click();
  await expect(page.locator('.game-card')).toHaveCount(3);
  expect(offsets).toEqual([0, 2]);
});

test('从筛选结果进入试玩，复制受限时可手动取链接，返回后找回作品', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new DOMException('denied')) } });
  });
  await page.goto('/');
  await page.getByRole('searchbox').fill('星轨花园');
  const selected = page.locator('.game-card');
  await expect(selected).toHaveCount(1);
  await selected.click();
  await expect(page.locator('.stage-toolbar')).toContainText('可玩');
  await page.getByRole('button', { name: '复制游戏链接' }).click();
  await expect(page.getByLabel('选择并复制游戏链接')).toHaveValue(page.url());
  await page.getByRole('link', { name: '返回大厅' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('星轨花园');
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
});

test('登录带回选中的创作灵感，已有输入需确认追加，全程不自动发起生成', async ({ page }) => {
  let signedIn = false, submissions = 0;
  const user = { id: 'studio-entry', displayName: '测试用户' };
  await page.route('**/api/auth/session', route => route.fulfill(signedIn ? { json: { user } } : { status: 401, json: {} }));
  await page.route('**/api/auth/login', route => { signedIn = true; return route.fulfill({ json: { user } }); });
  await page.route('**/api/jobs', route => {
    if (route.request().method() === 'POST') submissions++;
    return route.fulfill({ json: { jobs: [] } });
  });
  await page.goto('/create');
  await page.getByRole('button', { name: '花灯解谜' }).click();
  await page.getByRole('link', { name: '登录创作' }).click();
  await page.getByLabel('邮箱').fill('studio@example.test');
  await page.getByLabel('密码', { exact: true }).fill('Playwright-only-123');
  await page.getByRole('button', { name: '登录', exact: true }).click();
  const prompt = page.getByLabel('玩法说明');
  await expect(prompt).toHaveValue(/翻转花灯/);
  await expect(page).toHaveURL(/\/create\?new=1$/);
  await prompt.fill('让小船靠岸。');
  await page.goto('/create?new=1&idea=space');
  await expect(prompt).toHaveValue('让小船靠岸。');
  await page.getByRole('button', { name: '追加灵感' }).click();
  await expect(prompt).toHaveValue(/^让小船靠岸。\n.*驾驶飞船/);
  await page.reload();
  await expect(prompt).toHaveValue(/^让小船靠岸。\n.*驾驶飞船/);
  await expect(page.getByRole('button', { name: '追加灵感' })).toHaveCount(0);
  expect(submissions).toBe(0);
});
