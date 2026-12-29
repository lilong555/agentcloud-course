import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { ChatMessage, CreateJobRequest } from '@arcadeforge/contracts';

// Mock data exercises browser state only. Model and database acceptance is recorded separately.
const gameId = 'b1000000-0000-4000-8000-000000000001';
const id = (kind: number, index: number) => `b${kind}000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const assetId = id(5, 1);
const attachment = { assetId, usage: '玩法规则', kind: 'document' as const, originalName: 'rules.txt' };
const messages: ChatMessage[] = [1, 2, 3].flatMap(index => [
  { id: id(3, index), role: 'user' as const, text: ['最初要求：做一个躲陨石游戏', `旧要求：加入星星。${'星星散布在深蓝色天空，飞船接近时发出光芒，拾取后显示得分。'.repeat(4)}`, '后续要求：加入蓝色护盾'][index - 1], attachments: index === 2 ? [attachment] : [],
    jobId: id(1, index), versionId: id(2, index), baseVersionId: index > 1 ? id(2, index - 1) : null, versionNo: index,
    parentMessageId: index > 1 ? id(4, index - 1) : null, historyFrom: null, createdAt: '2026-12-08T01:00:00Z' },
  { id: id(4, index), role: 'assistant' as const, text: `已完成第 ${index} 版草稿。`, attachments: [], jobId: id(1, index), versionId: id(2, index),
    baseVersionId: index > 1 ? id(2, index - 1) : null, versionNo: index, parentMessageId: id(3, index), historyFrom: null, createdAt: '2026-12-08T01:01:00Z' },
]);

async function studio(page: Page, failFirst = false) {
  const branches = new Map([1, 2, 3].map(index => [id(1, index), messages.slice(0, index * 2)]));
  const jobs = [3, 2, 1].map(index => ({ jobId: id(1, index), gameId, versionId: id(2, index), versionNo: index,
    baseVersionId: index > 1 ? id(2, index - 1) : null, baseVersionNo: index > 1 ? index - 1 : null, status: 'succeeded',
    historyFrom: null as CreateJobRequest['historyFrom'] | null, gameTitle: '星际漫游', requestExcerpt: messages[(index - 1) * 2].text }));
  const versions = [3, 2, 1].map(index => ({ id: id(2, index), versionNo: index, status: 'ready', gameSpec: { title: '星际漫游' } }));
  const submissions: CreateJobRequest[] = [];
  const queries: string[] = [];
  await page.route('**/api/auth/session', route => route.fulfill({ json: { user: { id: 'history-user', displayName: '创作者' } } }));
  await page.route('**/api/config', route => route.fulfill({ json: { createEnabled: true } }));
  await page.route(`**/api/games/${gameId}`, route => route.fulfill({ json: { id: gameId, title: '星际漫游', status: 'draft', tags: [], revision: 0 } }));
  await page.route(`**/api/games/${gameId}/versions`, route => route.fulfill({ json: { versions } }));
  await page.route(`**/api/games/${gameId}/versions/*/preview-token`, route => route.fulfill({ status: 404, json: { error: { message: '回归预览占位' } } }));
  await page.route(`**/api/games/${gameId}/chat*`, route => {
    const query = new URL(route.request().url()).searchParams;
    const jobId = query.get('jobId') ?? id(1, 3);
    queries.push(jobId);
    const branch = branches.get(jobId) ?? [];
    const offset = Number(query.get('offset') ?? 0);
    return route.fulfill({ json: { messages: branch.slice(offset, offset + 2), nextOffset: offset + 2 < branch.length ? offset + 2 : null } });
  });
  await page.route('**/api/jobs', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { jobs } });
    const body = route.request().postDataJSON() as CreateJobRequest;
    submissions.push(body);
    if (failFirst && submissions.length === 1) return route.fulfill({ status: 503, json: { error: { message: '暂时断线，请重试' } } });
    const index = jobs.length + 1;
    const source = messages.find(item => item.id === body.historyFrom?.messageId)!;
    const parentId = body.historyFrom?.mode === 'edit' ? source.parentMessageId : source.id;
    const baseVersionId = body.historyFrom?.mode === 'edit' ? source.baseVersionId : source.versionId;
    const ancestors = parentId ? messages.slice(0, messages.findIndex(item => item.id === parentId) + 1) : [];
    const result = { jobId: id(1, index), gameId, versionId: id(2, index), status: 'succeeded' };
    const user: ChatMessage = { ...messages[0], id: id(3, index), text: body.message, parentMessageId: parentId, baseVersionId,
      jobId: result.jobId, versionId: result.versionId, versionNo: index, historyFrom: body.historyFrom ?? null,
      attachments: body.assets.map(asset => ({ ...attachment, ...asset })) };
    branches.set(result.jobId, [...ancestors, user, { ...user, id: id(4, index), role: 'assistant', text: '新分支已完成。', parentMessageId: user.id, attachments: [], historyFrom: null }]);
    jobs.unshift({ ...result, versionNo: index, baseVersionId, baseVersionNo: versions.find(version => version.id === baseVersionId)?.versionNo ?? null,
      historyFrom: body.historyFrom ?? null, gameTitle: '星际漫游', requestExcerpt: body.message });
    versions.unshift({ id: result.versionId, versionNo: index, status: 'ready', gameSpec: { title: '星际漫游' } });
    return route.fulfill({ status: 202, json: result });
  });
  await page.goto(`/create/${gameId}?job=${id(1, 3)}`);
  await expect(page.getByRole('article', { name: '主创回复 · v3', exact: true })).toBeVisible();
  return { submissions, queries };
}

test('试玩记录按轮次展示失败与复验，切换截图时保留原轮次', async ({ page }) => {
  await studio(page);
  const jobId = id(1, 3);
  const evidence = (round: number) => [
    { id: `round-${round}-first.png`, label: '进入游戏时' },
    { id: `round-${round}-after.png`, label: '操作之后' },
  ];
  const rows = [
    { kind: 'verification_failed', payload: { round: 0, errors: [{ message: '入口文件缺失' }], evidence: evidence(1) } },
    { kind: 'repair_started' },
    { kind: 'verification_failed', payload: { round: 1, evidence: evidence(1), checks: [
      { name: 'step_1', passed: false, summary: '期望分数 ≥ 1，实际尚未上报' },
    ], errors: [{ message: '检查计分事件' }] } },
    { kind: 'repair_started' },
    { kind: 'verification_passed', payload: { round: 2, evidence: evidence(2).slice(0, 1), checks: [
      { name: 'step_1', passed: true, summary: '期望分数 ≥ 1，实际1' },
      { name: 'restart_step_1', passed: true, summary: '重开后得 1 分' },
    ] } },
  ];
  const events = rows.map((row, index) => ({ ...row, seq: index + 1, jobId, createdAt: new Date().toISOString() }));
  await page.route(`**/api/jobs/${jobId}/events?afterSeq=0`, route => route.fulfill({ json: { events } }));
  await page.route(`**/api/jobs/${jobId}/evidence/*`, route =>
    route.request().url().endsWith('round-1-after.png')
      ? route.fulfill({ status: 404, body: '' })
      : route.fulfill({ path: new URL('../../examples/live-input/seed-crystal.png', import.meta.url).pathname }));
  await page.getByRole('button', { name: '创作现场' }).click();
  const roster = page.locator('.crew-roster button');
  await expect(roster.first()).toBeVisible();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    expect(await roster.evaluateAll(cards => cards.every(card => {
      const avatar = card.querySelector('.crew-portrait')!.getBoundingClientRect();
      const name = card.querySelector('strong')!.getBoundingClientRect();
      const state = card.querySelector('[data-working]')!.getBoundingClientRect();
      return avatar.width > 0 && avatar.right <= name.x && avatar.right <= state.x &&
        name.bottom <= state.y + 1 && card.scrollWidth <= card.clientWidth;
    }))).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: /已发起 2 轮修复/ }).click();
  const rounds = page.getByRole('region', { name: '各轮检查' });
  const first = rounds.getByRole('article', { name: '首次检查' });
  const retry = rounds.getByRole('article', { name: '第 1 次复验' });
  const last = rounds.getByRole('article', { name: '第 2 次复验' });
  await expect(first).toContainText('入口文件缺失');
  await expect(first.locator('img')).toHaveCount(0);
  await expect(retry.getByText(/实际尚未上报/).first()).toBeVisible();
  await expect(last.getByText('重开后得 1 分').first()).toBeVisible();
  await expect(retry.locator('img')).toHaveAttribute('src', /round-1-after\.png$/);
  await expect(retry.getByText('截图暂时无法加载')).toBeVisible();
  await expect(last.getByText('本轮仅有「进入游戏时」截图')).toBeVisible();
  await expect(last.locator('img')).toHaveAttribute('src', /round-2-first\.png$/);
  const placeholder = await retry.locator('.evidence-image').boundingBox();
  await rounds.getByRole('button', { name: '进入游戏时' }).click();
  await expect(retry.locator('img')).toHaveAttribute('src', /round-1-first\.png$/);
  await expect(retry.locator('.evidence-image')).toHaveAttribute('data-state', 'ready');
  expect((await retry.locator('.evidence-image').boundingBox())?.height).toBe(placeholder?.height);
  await expect(last.getByText(/本轮仅有/)).toHaveCount(0);
  await expect(last.locator('img')).toHaveAttribute('src', /round-2-first\.png$/);
  await retry.getByText(/完整记录/).click();
  await expect(retry.getByText('检查计分事件')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('预览新稿能单独打开大厅版，编辑已发布版本沿用作者填写的信息', async ({ page }) => {
  await studio(page);
  await page.route(`**/api/games/${gameId}`, route => route.fulfill({ json: {
    id: gameId, title: '星际漫游 · 夜场', description: '作者填写的简介', status: 'published', revision: 1,
    publishedVersionId: id(2, 1), tags: ['夜场'], playUrl: `/play/${gameId}`,
  } }));
  await page.reload();
  const published = page.getByRole('link', { name: /试玩大厅版 v1/ });
  await expect(published).toHaveAttribute('href', `/play/${gameId}`);
  await expect(published).toHaveAttribute('target', '_blank');
  const picker = page.getByRole('combobox', { name: '版本', exact: true });
  await expect(picker).toHaveValue(id(2, 3));
  await expect(page.getByRole('button', { name: '发布此版本' })).toBeVisible();
  await picker.selectOption(id(2, 1));
  await page.getByRole('button', { name: '编辑发布信息' }).click();
  await expect(page.getByLabel('游戏标题')).toHaveValue('星际漫游 · 夜场');
  await expect(page.getByLabel('简介')).toHaveValue('作者填写的简介');
  await expect(page.getByLabel('标签（用逗号分隔）')).toHaveValue('夜场');
});

test('切换工位仅显示当前游戏的任务，返回后找回该工位的草稿', async ({ page }) => {
  await studio(page);
  const other = { jobId: id(1, 8), gameId: id(9, 2), versionId: id(2, 8), status: 'failed',
    gameTitle: '未发布的游戏', requestExcerpt: '制作一款《海岛》游戏' };
  await page.route('**/api/jobs', route => route.fulfill({ json: { jobs: [
    other, { jobId: id(1, 3), gameId, versionId: id(2, 3), status: 'succeeded', gameTitle: '星际漫游' },
  ] } }));
  await page.route(`**/api/games/${other.gameId}`, route => route.fulfill({ json: { id: other.gameId, title: '海岛', status: 'draft' } }));
  await page.route(`**/api/games/${other.gameId}/versions`, route => route.fulfill({ json: { versions: [] } }));
  await page.route(`**/api/games/${other.gameId}/chat*`, route => route.fulfill({ json: { messages: [] } }));
  const input = page.getByRole('textbox', { name: '玩法说明' });
  await input.fill('星际漫游的草稿');
  let interruptedReads = 0;
  await page.route(`**/api/games/${gameId}/chat*`, route => {
    interruptedReads++;
    return interruptedReads === 1 ? route.abort('connectionreset') : route.fallback();
  });
  await page.reload();
  const picker = page.getByRole('combobox', { name: '我的工位' });
  await expect(picker.locator('option').first()).toContainText('海岛 · 生成失败');
  await expect(page.getByRole('article', { name: '主创回复 · v3' })).toBeVisible();
  expect(interruptedReads).toBeGreaterThan(1);
  await picker.selectOption(other.gameId);
  await expect(input).toHaveValue('');
  await input.fill('海岛的草稿');
  await page.getByText('任务历史', { exact: true }).click();
  await expect(page.locator('.history a')).toHaveCount(1);
  await expect(page.locator('.history a')).toContainText('海岛');
  await picker.selectOption(gameId);
  await expect(input).toHaveValue('星际漫游的草稿');
  await expect(page.getByRole('article', { name: '主创回复 · v3' })).toBeVisible();
});

test('历史编辑恢复原文与附件，跨导航和刷新保留，取消还原未发送草稿', async ({ page }) => {
  const { queries, submissions } = await studio(page);
  const input = page.getByRole('textbox', { name: '玩法说明' });
  const picker = page.getByRole('combobox', { name: '版本', exact: true });
  const start = page.getByRole('region', { name: '历史创作起点' });
  await input.fill('尚未发送的创意');
  const old = page.getByRole('article', { name: '你的要求 · v2', exact: true });
  await old.getByRole('button', { name: '编辑', exact: true }).click();
  await expect(old).toHaveAttribute('data-history-selected', 'true');
  await expect(input).toHaveValue(messages[2].text);
  await expect(page.locator('.attachment-list')).toContainText('rules.txt');
  await expect(start).toContainText('基于 v1');
  await expect(picker).toHaveValue(id(2, 1));
  await expect(picker).toBeDisabled();
  await input.fill('把旧要求改成加入金色星星');
  await old.getByRole('button', { name: '编辑', exact: true }).click();
  await expect(input).toHaveValue('把旧要求改成加入金色星星');
  const nav = page.getByRole('navigation', { name: '主导航' });
  await nav.getByRole('link', { name: '游戏大厅' }).click();
  await nav.getByRole('link', { name: '创作台' }).click();
  await expect(input).toHaveValue('把旧要求改成加入金色星星');
  await expect(start).toContainText('基于 v1');
  await page.reload();
  await expect(input).toHaveValue('把旧要求改成加入金色星星');
  await expect(page.locator('.attachment-list')).toContainText('rules.txt');
  expect(await page.locator('.conversation').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator('.conversation').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByRole('button', { name: '保存并重新生成', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(input).toHaveValue('尚未发送的创意');
  await expect(page.locator('.attachment-list')).toHaveCount(0);
  await expect(picker).toHaveValue(id(2, 3));
  await expect(old).toContainText('旧要求：加入星星');
  expect(submissions).toHaveLength(0);

  await page.getByRole('article', { name: '你的要求 · v1', exact: true }).getByRole('button', { name: '编辑', exact: true }).click();
  await expect(start).toContainText('从最初的创意开始');
  await expect(picker).toHaveValue('');
  await page.reload();
  await expect(picker).toHaveValue('');
  await expect(page.getByText('这次从最初的创意开始，生成后在这里试玩。')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator('.conversation').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(input).toHaveValue('尚未发送的创意');
  expect(submissions).toHaveLength(0);
  expect(queries.filter(value => value === id(1, 3)).length).toBeGreaterThanOrEqual(3);
});

test('编辑提交失败可重发，成功切换新分支，原分支可打开并从回复继续', async ({ page }) => {
  const { submissions } = await studio(page, true);
  const input = page.getByRole('textbox', { name: '玩法说明' });
  const old = page.getByRole('article', { name: '你的要求 · v2', exact: true });
  await old.getByRole('button', { name: '编辑', exact: true }).click();
  await input.fill('旧要求改成加入流星');
  const send = page.getByRole('button', { name: '保存并重新生成', exact: true });
  expect(submissions).toHaveLength(0);
  await send.click();
  await expect(page.getByRole('alert')).toContainText('暂时断线，请重试');
  await expect(input).toHaveValue('旧要求改成加入流星');
  await send.click();
  await expect(page).toHaveURL(new RegExp(`job=${id(1, 4)}$`));
  await expect(page.getByRole('article', { name: '你的要求 · v4', exact: true })).toContainText('旧要求改成加入流星');
  await expect(page.getByRole('article')).toHaveCount(4);
  await expect(page.locator('.chat-log').getByText('后续要求：加入蓝色护盾', { exact: true })).toHaveCount(0);
  await expect(input).toHaveValue('');
  expect(submissions[0].clientRequestId).toBe(submissions[1].clientRequestId);
  expect(submissions[1].historyFrom).toEqual({ messageId: id(3, 2), mode: 'edit' });
  expect(submissions[1].baseVersionId).toBeUndefined();
  expect(submissions[1].assets).toEqual([{ assetId, usage: '玩法规则' }]);
  await page.getByText('任务历史', { exact: true }).click();
  await expect(page.getByRole('link', { name: /v4.*改写分支 · 基于 v1/ })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: /v3.*后续要求：加入蓝色护盾/ }).click();
  await expect(page.getByRole('article')).toHaveCount(6);
  await expect(old).toContainText('旧要求：加入星星');
  await page.getByRole('article', { name: '主创回复 · v2', exact: true }).getByRole('button', { name: '从这里继续' }).click();
  await expect(page.getByRole('region', { name: '历史创作起点' })).toContainText('基于 v2');
  await expect(input).toHaveValue('');
  await input.fill('从第二版增加计时奖励');
  await page.getByRole('button', { name: '继续创作', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`job=${id(1, 5)}$`));
  await expect(page.getByRole('article', { name: '你的要求 · v5', exact: true })).toContainText('从第二版增加计时奖励');
  await expect(page.getByRole('article', { name: '主创回复 · v2', exact: true })).toBeVisible();
  await expect(page.locator('.chat-log').getByText('后续要求：加入蓝色护盾', { exact: true })).toHaveCount(0);
  expect(submissions.at(-1)?.historyFrom).toEqual({ messageId: id(4, 2), mode: 'continue' });
});

test('投影首屏可发送和发布，任务历史可从键盘关闭，跨工位保留原分支', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await studio(page);
  const otherId = id(9, 5);
  const original = await page.evaluate(() => fetch('/api/jobs').then(res => res.json()));
  const remote = { jobId: id(1, 9), gameId: otherId, versionId: id(2, 9), status: 'failed', gameTitle: '远山' };
  await page.route('**/api/jobs', route => route.fulfill({ json: { jobs: [remote, ...original.jobs] } }));
  await page.route(`**/api/games/${otherId}`, route => route.fulfill({ json: { id: otherId, title: '远山', status: 'draft' } }));
  await page.route(`**/api/games/${otherId}/versions`, route => route.fulfill({ json: { versions: [] } }));
  await page.route(`**/api/games/${otherId}/chat*`, route => route.fulfill({ json: { messages: [] } }));
  await page.reload();
  await expect(page.getByRole('button', { name: '发送创作' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '发布此版本' })).toBeInViewport({ ratio: 1 });
  const summary = page.locator('.history summary');
  await summary.click();
  await summary.press('Escape');
  await expect(summary).toBeFocused();
  await expect(page.locator('.history a').first()).toBeHidden();
  await summary.click();
  await page.locator('.history a').filter({ hasText: 'v1' }).click();
  const version = page.getByRole('combobox', { name: '版本', exact: true });
  await expect(version).toHaveValue(id(2, 1));
  const picker = page.getByRole('combobox', { name: '我的工位' });
  await picker.selectOption(otherId);
  await expect(page).toHaveURL(new RegExp(otherId));
  await expect(page.getByRole('button', { name: '重试', exact: true })).toBeVisible();
  await picker.selectOption(gameId);
  await expect(page).toHaveURL(new RegExp(`job=${id(1, 1)}$`));
  await expect(version).toHaveValue(id(2, 1));
});

test('发布前核对大厅与草稿，取消不写入，修订冲突保留输入并引导重新核对', async ({ page }) => {
  await studio(page);
  const publishes: Record<string, unknown>[] = [];
  let revision = 3;
  await page.route(`**/api/games/${gameId}`, route => route.fulfill({ json: {
    id: gameId, title: '作者标题', description: '作者填写的简介', status: 'published', revision,
    publishedVersionId: revision === 3 ? id(2, 1) : id(2, 2), tags: ['夜场'], playUrl: `/play/${gameId}`,
  } }));
  await page.route(`**/api/games/${gameId}/publish`, route => {
    publishes.push(route.request().postDataJSON());
    revision++;
    return route.fulfill({ status: 409, json: { error: { code: 'revision_changed', message: '公开版本已变更，请刷新后重试' } } });
  });
  await page.reload();
  const trigger = page.getByRole('button', { name: '发布此版本' });
  const dialog = page.getByRole('dialog');
  await trigger.click();
  await expect(dialog).toContainText('大厅当前开放 v1');
  await expect(dialog.getByLabel('游戏标题')).toBeFocused();
  await expect(dialog.getByLabel('简介')).toHaveValue('作者填写的简介');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(publishes).toHaveLength(0);
  await trigger.click();
  const confirm = dialog.getByRole('button', { name: '确认公开发布' });
  await dialog.getByLabel('标签（用逗号分隔）').fill('长'.repeat(25));
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('24 个字符');
  expect(publishes).toHaveLength(0);
  await dialog.getByLabel('标签（用逗号分隔）').fill('夜场，挑战,夜场');
  await dialog.getByLabel('简介').fill('面向新手的 45 秒版本');
  await confirm.click();
  await expect(dialog.getByRole('alert')).toContainText('公开版本已变更');
  await expect(dialog.getByLabel('简介')).toHaveValue('面向新手的 45 秒版本');
  expect(publishes).toEqual([{ versionId: id(2, 3), expectedRevision: 3, title: '作者标题',
    description: '面向新手的 45 秒版本', tags: ['夜场', '挑战'] }]);
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('button', { name: '返回并刷新版本' }).click();
  await expect(page.getByRole('link', { name: /试玩大厅版 v2/ })).toBeVisible();
  expect(publishes).toHaveLength(1);
});

test('正常发布后同步大厅版本，关闭确认窗口并将焦点交回操作按钮', async ({ page }) => {
  await studio(page);
  let published = false;
  await page.route(`**/api/games/${gameId}`, route => route.fulfill({ json: {
    id: gameId, title: '星际漫游', description: '收集星星', tags: [], status: published ? 'published' : 'draft',
    revision: Number(published), publishedVersionId: published ? id(2, 3) : null, playUrl: `/play/${gameId}`,
  } }));
  await page.route(`**/api/games/${gameId}/publish`, route => {
    published = true;
    return route.fulfill({ json: { publishedVersionId: id(2, 3), revision: 1 } });
  });
  await page.getByRole('button', { name: '发布此版本' }).click();
  await page.getByLabel('简介').fill('收集星星');
  await page.getByRole('button', { name: '确认公开发布' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('发布成功。大厅当前开放 v3。')).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑发布信息' })).toBeFocused();
});

test('发布响应丢失后解锁表单并只读核对已发布版本，保留输入且不重复写入', async ({ page }) => {
  await page.clock.install();
  await studio(page);
  let writes = 0;
  let checked = 0;
  const published = { id: gameId, title: '星际漫游', description: '收集七颗星', tags: ['解谜'],
    revision: 1, status: 'published', publishedVersionId: id(2, 3), playUrl: `/play/${gameId}` };
  await page.route(`**/api/games/${gameId}/publish`, () => {
    // Simulate a committed write whose HTTP response never reaches the tab.
    writes++;
  });
  await page.route(`**/api/games/${gameId}`, route => {
    checked++;
    return route.fulfill({ json: published });
  });
  await page.getByRole('button', { name: '发布此版本' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('简介').fill(published.description);
  await dialog.getByLabel('标签（用逗号分隔）').fill('解谜');
  await dialog.getByRole('button', { name: '确认公开发布' }).click();
  await expect.poll(() => writes).toBe(1);
  await page.clock.fastForward(16_000);
  await expect(dialog.getByRole('button', { name: '关闭发布表单' })).toBeEnabled();
  await expect(dialog.getByLabel('简介')).toHaveValue(published.description);
  await expect(dialog.getByRole('alert')).toContainText('核对大厅版本');
  expect(checked).toBe(0);
  await dialog.getByRole('button', { name: '核对大厅版本' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('link', { name: /试玩大厅版 v3/ })).toBeVisible();
  expect(checked).toBeGreaterThan(0);
  expect(writes).toBe(1);
});

test('同一版本改介绍遇到网络故障，核对失败可再查，旧介绍不会被当作成功', async ({ page }) => {
  await studio(page);
  let writes = 0;
  let lookups = 0;
  const current = { id: gameId, title: '星际漫游', description: '先前的介绍', tags: ['星球'],
    revision: 3, status: 'published', publishedVersionId: id(2, 3), playUrl: `/play/${gameId}` };
  await page.route(`**/api/games/${gameId}`, route => {
    if (writes && ++lookups === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: current });
  });
  await page.route(`**/api/games/${gameId}/publish`, route => {
    writes++;
    return route.abort('connectionreset');
  });
  await page.reload();
  const edit = page.getByRole('button', { name: '编辑发布信息' });
  await edit.click();
  const dialog = page.getByRole('dialog');
  const description = dialog.getByLabel('简介');
  await description.fill('穿过流星雨');
  const confirm = dialog.getByRole('button', { name: '确认公开发布' });
  await confirm.click();
  const check = dialog.getByRole('button', { name: '核对大厅版本' });
  await check.click();
  await expect(dialog.getByRole('alert')).toContainText('暂时无法核对');
  await check.click();
  await expect(dialog.getByRole('alert')).toContainText('尚未显示这次修改');
  await expect(description).toHaveValue('穿过流星雨');
  await expect(description).toBeEditable();
  await expect(confirm).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  expect(writes).toBe(1);
  expect(lookups).toBe(2);
});
