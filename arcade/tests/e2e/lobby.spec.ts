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

test('切换排序保留搜索、收藏和键盘焦点，筛选后仍显示原榜单名次', async ({ page }) => {
  const catalog = ['花园', '飞船', '灯塔'].map((title, i) => ({
    id: String(i + 1), title, author: '工作室', description: '试玩说明', tags: ['休闲'], playUrl: '/play/' + (i + 1),
  }));
  await page.route('**/api/games?offset=*', route => {
    const popular = new URL(route.request().url()).searchParams.get('order') === 'popular';
    const games = popular
      ? [...catalog].reverse().map((game, i) => ({ ...game, weeklyPlays: [1234, 9, 0][i] }))
      : catalog;
    return route.fulfill({ json: { games, nextOffset: null } });
  });
  await page.goto('/');
  const order = page.getByRole('navigation', { name: '游戏排序' });
  const latest = order.getByRole('link', { name: '最新发布' });
  const popular = order.getByRole('link', { name: '七日热玩' });
  await expect(latest).toHaveAttribute('aria-current', 'page');
  const saved = page.getByRole('button', { name: '我的收藏' });
  const search = page.getByRole('searchbox');
  await page.locator('.game-tile').getByRole('button', { name: '收藏《花园》' }).click();
  await saved.click();
  await search.fill('花园');
  await popular.press('Enter');
  await expect(popular).toBeFocused();
  await expect(popular).toHaveAttribute('aria-current', 'page');
  await expect(search).toHaveValue('花园');
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.ranking-place')).toHaveText('第03名');
  await expect(page.locator('.ranking-count')).toHaveText('0 局');
  await page.getByRole('button', { name: '清空搜索' }).click();
  await saved.click();
  await expect(page.locator('.ranking-count')).toHaveText(['1,234 局', '9 局', '0 局']);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const metrics = await page.locator('.ranking-count').evaluateAll(nodes => nodes.map(n => {
      const { x, right } = n.getBoundingClientRect();
      return Math.round(innerWidth > 580 ? right : x);
    }));
    expect(new Set(metrics).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await latest.press('Enter');
  await expect(latest).toBeFocused();
  await expect(page.locator('.game-card').first()).toContainText('花园');
  await expect(page.locator('.ranking-count')).toHaveCount(0);

  // Switch on the next input event, before the router's deferred render can update an old link.
  await page.evaluate(() => {
    document.addEventListener('input', () => {
      window.setTimeout(() => document.querySelector<HTMLAnchorElement>('.order-switch a:not([aria-current])')?.click(), 0);
    }, { once: true });
  });
  await search.fill('飞船');
  await expect(popular).toHaveAttribute('aria-current', 'page');
  await expect(search).toHaveValue('飞船');
  await expect(page.locator('.game-card')).toHaveCount(1);
  await expect(page.locator('.ranking-place')).toHaveText('第02名');
  expect(new URL(page.url()).searchParams.get('q')).toBe('飞船');
});

test('筛选后的封面按作品数平衡末行，窄屏单张独占一行', async ({ page }) => {
  const titles = '一二三四五六七八九十';
  const games = Array.from(titles, (_, i) => ({
    id: String(i), title: titles.slice(i), author: '工作室', description: '试玩说明', tags: [], playUrl: '/play/' + i,
  }));
  await page.route('**/api/games?offset=*', route => route.fulfill({ json: { games, nextOffset: null } }));
  await page.goto('/');
  const search = page.getByRole('searchbox');
  const cards = page.locator('.game-tile');
  for (const [width, layouts] of [
    [1366, [[1], [2], [3], [4], [3, 2], [3, 3], [4, 3], [4, 4], [4, 3, 2], [4, 3, 3]]],
    [390, [[1], [2], [2, 1]]],
  ] as const) {
    await page.setViewportSize({ width, height: 768 });
    for (const [index, expected] of layouts.entries()) {
      await search.fill(titles[index]);
      await expect(cards).toHaveCount(index + 1);
      const rows = await cards.evaluateAll(items => {
        const grid = items[0].parentElement!.getBoundingClientRect();
        const counts = new Map<number, number>();
        for (const item of items) {
          const { y, right } = item.getBoundingClientRect();
          counts.set(y, (counts.get(y) ?? 0) + 1);
          if (Math.abs(right - grid.right) < 1) continue;
          if (item.nextElementSibling?.getBoundingClientRect().y !== y) return [];
        }
        return [...counts.values()];
      });
      expect(rows).toEqual(expected);
    }
  }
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
  await page.goForward();
  await expect(page.getByRole('link', { name: '返回大厅', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('星轨花园');
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
});

test('从推荐试玩后返回同一款，浏览器后退不会重新打开游戏', async ({ page }) => {
  await page.goto('/create');
  await page.getByRole('link', { name: '先玩一局' }).click();
  await page.getByRole('button', { name: '下一款推荐' }).click();
  const selected = page.locator('.hero .primary');
  const game = await selected.getAttribute('href');
  await selected.click();
  await expect(page.locator('.stage-toolbar')).toContainText('可玩');
  await page.reload();
  await expect(page.locator('.stage-toolbar')).toContainText('可玩');
  await page.getByRole('link', { name: '返回大厅', exact: true }).click();
  await expect(selected).toHaveAttribute('href', game!);
  await expect(selected).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(game!);
  await page.goBack();
  await expect(selected).toHaveAttribute('href', game!);
  await page.getByRole('button', { name: '下一款推荐' }).click();
  await expect(selected).not.toHaveAttribute('href', game!);
  const next = await selected.getAttribute('href');
  await page.getByRole('link', { name: '创作台', exact: true }).click();
  await expect(page.getByRole('link', { name: '登录创作' })).toBeVisible();
  await page.goBack();
  await expect(selected).toHaveAttribute('href', next!);
  await page.goBack();
  await expect(page.getByRole('link', { name: '登录创作' })).toBeVisible();
});

test('从后续页试玩，浏览器后退恢复列表位置，导航栏也能回到同一张卡片', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const offsets = await lobby(page);
  await page.getByRole('button', { name: '查看更多' }).click();
  const card = page.locator('.game-card').last();
  await expect(card).toContainText('银河飞船');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  for (const method of ['history', 'header']) {
    await card.click();
    await expect(page).toHaveURL(/\/play\/3$/);
    await expect(page.getByRole('link', { name: '返回大厅', exact: true })).toBeVisible();
    if (method === 'history') await page.goBack();
    else await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '游戏大厅' }).click();
    await expect(page.locator('.game-card')).toHaveCount(3);
    await expect(card).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(before, 0);
  }
  expect(offsets).toEqual([0, 2, 0, 2, 0, 2]);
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

test('玩家可留存想法并返回大厅，发送、附件和快捷键遵守创作者权限', async ({ page }) => {
  const user = { id: 'player', displayName: '游戏玩家', canCreate: false };
  const writes: string[] = [];
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user } }));
  await page.route('**/api/config', route => route.fulfill({ json: { createEnabled: true } }));
  await page.route('**/api/jobs', route => route.fulfill({ json: { jobs: [] } }));
  page.on('request', request => {
    if (request.method() === 'POST') writes.push(request.url());
  });
  await page.goto('/create?new=1');
  await expect(page.getByRole('status')).toContainText('当前是玩家账号');
  const prompt = page.getByLabel('玩法说明');
  await prompt.fill('想加一个隐藏关卡');
  await prompt.press('Control+Enter');
  await expect(page.getByRole('button', { name: '发送创作' })).toBeDisabled();
  await expect(page.locator('input[type=file]')).toBeDisabled();
  await page.reload();
  await expect(prompt).toHaveValue('想加一个隐藏关卡');
  await page.getByRole('link', { name: '去大厅试玩' }).click();
  await expect(page.getByRole('heading', { name: '游戏大厅' })).toBeVisible();
  await expect(page.getByRole('link', { name: '开始创作' })).toHaveCount(0);
  expect(writes).toHaveLength(0);
});

test('六款游戏的封面均可加载，键盘可轮换到第六款并回到首款', async ({ page }) => {
  const ids = ['d5dcac35-9994-471e-935e-a7dca63bbf62', '4b7f3acf-1dda-4e45-b259-3d10b58cc0c2',
    '742b4b71-7e55-4ed8-9881-4c99d60fffef', 'e89decc9-3624-42c3-9274-a52876e40566',
    '0bdff515-95ee-43b0-8e20-546ec747529a', '775e04de-4fd2-43ec-8394-759961af535f'];
  const games = ids.map((id, i) => ({ id, title: '游戏' + (i + 1), description: '试玩', author: '作者', tags: [], playUrl: '/play/' + id }));
  await page.route('**/api/games?offset=*', route => route.fulfill({ json: { games, nextOffset: null } }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const covers = page.locator('.game-card .poster');
  await expect(covers).toHaveCount(6);
  await expect.poll(() => covers.evaluateAll(images =>
    images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  const next = page.getByRole('button', { name: '下一款推荐' });
  await next.press('ArrowLeft');
  await expect(page.getByRole('link', { name: '试玩游戏6' })).toBeVisible();
  await next.press('ArrowRight');
  await expect(page.getByRole('link', { name: '试玩游戏1' })).toBeVisible();
  const positions = await covers.evaluateAll(items => items.map(image => image.getBoundingClientRect().y));
  expect(new Set(positions).size).toBe(2);
});

test('星港夜景支持暂停、记住偏好、减少动态效果和手机竖屏', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  const hero = page.getByRole('region', { name: '精选游戏' });
  await expect(hero.locator('.hero-info')).toBeVisible();
  const star = hero.getByRole('button', { name: /推荐第 .*点亮星港/ });
  if (!await hero.locator('.harbor-night').isVisible()) await star.click();
  const beam = hero.locator('.beacon-ray');
  await expect(beam).toHaveCSS('animation-play-state', 'running');
  await hero.getByRole('button', { name: '暂停背景动画' }).click();
  await expect(beam).toHaveCSS('animation-play-state', 'paused');
  await page.reload();
  await expect(hero.locator('.hero-info')).toBeVisible();
  if (!await hero.locator('.harbor-night').isVisible()) await star.click();
  await expect(beam).toHaveCSS('animation-play-state', 'paused');
  await hero.getByRole('button', { name: '播放背景动画' }).click();
  await expect(beam).toHaveCSS('animation-play-state', 'running');
  await hero.getByRole('button', { name: '暂停背景动画' }).press('ArrowRight');
  await expect(hero.getByRole('button', { name: '下一款推荐' })).toBeFocused();
  await expect(beam).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await expect(beam).toHaveCSS('animation-play-state', 'running');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(beam).toHaveCSS('animation-name', 'none');
  await expect(hero.getByRole('button', { name: /背景动画/ })).toHaveCount(0);
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(hero.getByRole('link', { name: '试玩点亮星港' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
});
