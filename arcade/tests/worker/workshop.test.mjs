import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { controlsFor, jobRequestSchema, validChanges } from '@arcadeforge/contracts';
import { validateEditable } from '@arcadeforge/runtime';
import { planTool } from '../../apps/worker/dist/studio-plan.js';
import { requested, wantsArena } from '../../apps/worker/dist/intent.js';
import {
  buildArena,
  copySpec,
  describeLevel,
  fitsArena,
  missionTool,
  readLevel,
  tune,
} from '../../apps/worker/dist/workshop.js';
import { studioTools } from '../../apps/worker/dist/studio.js';
import { ok } from '../../apps/worker/dist/tools.js';

const request =
  '《云海巡游》用键盘或手指控制飞船，在三座小岛之间自由移动，收集六颗水晶，并躲避来往的无人机。撞到三次失败。想要有晨光和云雾。';
const planData = {
  title: '远洋',
  summary: '收集能量',
  artDirection: '晨光',
  viewport: { width: 800, height: 540 },
  player: 'submarine',
  prize: 'star',
  hazard: 'asteroid',
  goal: 2,
  lives: 5,
  duration: 0,
  speed: 360,
  start: { x: 180, y: 270 },
  first: { x: 300, y: 270 },
};
async function game(prompt = request, rule = 'collector', level = planData) {
  let spec, plan;
  const made = await planTool(
    rule,
    (s, p) => {
      spec = s;
      plan = p;
      return ok('完成');
    },
    undefined,
    prompt,
  ).invoke(level);
  assert.ok(made.ok, JSON.stringify(made));
  const files = new Map();
  const [tool] = studioTools(files, spec, () => ok('完成'), plan);
  const result = await tool.invoke({ world: 'reef', hint: '移动角色', motifs: ['mist'], tint: 'dawn', detail: '' });
  assert.ok(result.ok, result.summary);
  return { files, spec, plan };
}

test('按语义分开飞船、无人机与六颗水晶，在真实可玩配置中核对', async () => {
  const { files, spec, plan } = await game();
  const { workshop, requirements } = describeLevel(files, plan.adjusted, plan.wanted);
  assert.deepEqual(workshop.values, {
    title: '云海巡游',
    player: 'fighter',
    hazard: 'drone',
    prize: 'gem',
    goal: 6,
    lives: 3,
    world: 'sky',
    look: 'classic',
  });
  assert.equal(requirements.find((item) => item.label === '主角').state, 'adjusted');
  assert.equal(spec.title, '云海巡游');
  assert.match(spec.winCondition, /6/);
  assert.match(spec.loseCondition, /3/);
  assert.equal(spec.testActions.at(-1).kind, 'expect_score');
  assert.ok(validateEditable(files).passed);
  assert.deepEqual(readLevel(files).settings.motifs, ['mist']);
  assert.equal(requested('collector', '控制潜水艇，收集十颗珍珠，避开水母。').player, 'submarine');
  assert.equal(requested('shooter', '驾驶战机，击落十二架无人机，放过两架失败。').goal, 12);
  assert.equal(requested('shooter', '驾驶战机，击落十二架无人机，放过两架失败。').lives, 2);
  assert.equal(requested('targets', '点错扣两秒，倒计时三十秒。').duration, 30);
});

test('同一版本仅能修改其支持的参数，校验无效时保留源码和测试操作', async () => {
  const { files, spec } = await game();
  const original = files.get('game.js');
  const { workshop } = readLevel(files);
  assert.equal(
    controlsFor(workshop).some((c) => c.key === 'duration'),
    false,
  );
  for (const changes of [
    { goal: 6 },
    { goal: 101 },
    { lives: -1 },
    { prize: 'fighter' },
    { world: 'unknown' },
    { waves: 4 },
    { title: ' ' },
    { title: '两\n行' },
    { title: '过长'.repeat(13) },
    { title: '尾部空格 ' },
  ]) {
    assert.throws(() => tune(files, spec, changes), { code: 'invalid_dials' });
    assert.equal(original, files.get('game.js'));
  }
  const updated = tune(files, spec, { world: 'meadow', look: 'pixel', goal: 9, lives: 4, player: 'bunny' });
  assert.match(updated.winCondition, /9/);
  assert.deepEqual(spec.testActions, updated.testActions);
  assert.equal(readLevel(files).settings.player, 'bunny');
  assert.equal(readLevel(files).settings.goal, 9);
  const renamed = tune(files, updated, { title: '云海 · “星”旅行' });
  assert.equal(renamed.title, '云海 · “星”旅行');
  assert.equal(readLevel(files).settings.title, renamed.title);
  assert.ok(validateEditable(files, { checkSceneControls: true }).passed);
  files.set(
    'game.js',
    Buffer.from(original.toString().replace('"player": "fighter"', '"player": (()=>{throw Error()})()')),
  );
  assert.equal(readLevel(files), undefined);
});

test('限时收集保存前实走整条路线，拒绝三秒收集百颗的调整', async () => {
  const { files, spec } = await game('控制潜艇，35 秒内收集七颗珍珠，避开水母。');
  const before = files.get('game.js');
  assert.throws(() => tune(files, spec, { duration: 3, goal: 100 }), { code: 'route_timeout' });
  assert.equal(files.get('game.js'), before);
  const after = tune(files, spec, { duration: 40 });
  assert.match(after.loseCondition, /40/);
  assert.equal(readLevel(files).settings.duration, 40);
});

test('射击关卡设计和调参均检查弹药吞吐，拒绝首击成功但后续必败的参数', async () => {
  const data = {
    title: '飞行训练',
    summary: '拦截敌机',
    artDirection: '星海',
    viewport: { width: 800, height: 600 },
    player: 'fighter',
    enemy: 'drone',
    speed: 300,
    cadence: 0.35,
    goal: 20,
    lives: 2,
    motion: 'straight',
  };
  const result = await planTool(
    'shooter',
    () => assert.fail('这组参数应在设计阶段被拦下'),
    undefined,
    '每秒两发',
  ).invoke(data);
  assert.equal(result.code, 'shot_budget');
  const { files, spec } = await game('击落二十架无人机', 'shooter', data);
  const original = files.get('game.js');
  assert.throws(() => tune(files, spec, { rate: 2 }), { code: 'shot_budget' });
  assert.equal(files.get('game.js'), original);
  tune(files, spec, { speed: 100, rate: 2, lives: 5 });
  assert.equal(readLevel(files).settings.rate, 2);
});

test('改动限时点选的命中分数同步刷新公开操作文案和试玩断言', async () => {
  const { files, spec } = await game('点中青蛙得分', 'pop', {
    title: '荷叶',
    summary: '点中青蛙',
    artDirection: '池塘',
    viewport: { width: 800, height: 600 },
    object: 'frog',
    duration: 30,
    appearMs: 720,
    targetScore: 100,
    pointsPerHit: 10,
    missCost: 5,
  });
  const updated = tune(files, spec, { pointsPerHit: 25 });
  assert.match(updated.controls[0].hint, /\+25 分/);
  assert.match(spec.controls[0].hint, /\+10 分/);
  assert.deepEqual(updated.testActions[1], { kind: 'expect_score', minimum: 25 });
});

test('保留地图首步与可达性，补齐模型少给的一格空地', async () => {
  const { files, spec } = await game('像素风格，方向键移动小兔，吃到五根胡萝卜。', 'board', {
    title: '牧场',
    summary: '采集胡萝卜',
    viewport: { width: 800, height: 540 },
    artDirection: '像素草地',
    player: 'bunny',
    prize: 'carrot',
    hazard: 'pit',
    goal: 4,
    opening: 'ArrowRight',
    rows: ['@*..!.', '......!', '.!.....', '....*..', '......!', '....*..'],
  });
  const { settings } = readLevel(files);
  assert.ok(settings.rows.every((row) => row.length === 7));
  assert.equal(settings.rows.join('').split('*').length - 1, 5);
  assert.equal(spec.testActions[0].key, 'ArrowRight');
  assert.equal(settings.look, 'pixel');
});

test('3D 任务使用原创建模和战斗模块，切换战场不改写共享资源', async () => {
  const prompt = '3D 第一人称射击《寒霜哨站》，雪谷两波无人机，每波四架，初始装甲120点，每秒八发，新手难度。';
  assert.ok(wantsArena(prompt));
  assert.equal(wantsArena('横版飞行射击，3D风格'), false);
  assert.equal(wantsArena('做一款 60 FPS 的打砖块游戏'), false);
  assert.equal(wantsArena('3D 打砖块，帧率 FPS:60'), false);
  assert.equal(wantsArena('FPS 游戏，雪谷作战，要求 60 fps'), true);
  assert.ok(fitsArena(prompt));
  assert.ok(fitsArena('3D 射击，每波一架无人机'));
  assert.equal(fitsArena('3D 射击，每波八架无人机'), false);
  assert.equal(fitsArena('3D 射击，六波进攻'), false);
  const original = await buildArena();
  let mission;
  const plan = missionTool(prompt, (value) => {
    mission = value;
  });
  const outcome = await plan.invoke({
    title: '战场',
    region: 'canyon',
    waves: 3,
    troops: 'mixed',
    squad: 0,
    difficulty: 'hard',
    armor: 90,
    rate: 10,
  });
  assert.ok(outcome.ok, outcome.summary);
  const { files, spec } = await buildArena(mission);
  assert.deepEqual(readLevel(files).workshop.values, {
    title: '寒霜哨站',
    waves: 2,
    squad: 4,
    armor: 120,
    rate: 8,
    difficulty: 'relaxed',
    region: 'glacier',
    troops: 'drones',
  });
  assert.equal(files.size, 8);
  assert.equal(spec.title, '寒霜哨站');
  assert.match(spec.winCondition, /2 波共 8/);
  assert.ok(validateEditable(files).passed);
  assert.match(
    tune(files, spec, { waves: 3, squad: 5, region: 'nocturne', troops: 'walkers' }).summary,
    /夜色基地.*15 台步行机甲/,
  );
  assert.ok(validateEditable(files).passed);
  assert.equal(readLevel(original.files).settings.region, 'canyon');
  assert.equal((await buildArena()).spec.winCondition, original.spec.winCondition);
  const single = missionTool('3D 射击，一波，每波一架无人机', (value) => {
    mission = value;
  });
  assert.ok((await single.invoke(mission)).ok);
  assert.equal(mission.squad, 1);
  assert.match((await buildArena(mission)).spec.winCondition, /1 波共 1 台/);
});

test('改编限定公开游戏和版本，信息来自清单，不携带附件用途或创作上下文', () => {
  const id = randomUUID(),
    v = randomUUID(),
    asset = randomUUID();
  const studio = { mode: 'remix', sourceId: id, sourceVersionId: v };
  const input = { clientRequestId: randomUUID(), studio, message: '', assets: [] };
  assert.ok(jobRequestSchema.safeParse(input).success);
  for (const extra of [
    { gameId: id },
    { historyFrom: { mode: 'continue', messageId: id } },
    { retryOfJobId: v },
    { message: '另一条命令' },
    { assets: [{ assetId: asset, usage: '贴图' }] },
    { studio: { ...studio, sourceVersionId: undefined } },
  ])
    assert.equal(jobRequestSchema.safeParse({ ...input, ...extra }).success, false);
  const adjustment = { ...input, gameId: id, baseVersionId: v, studio: { mode: 'tune', changes: { rate: 12 } } };
  assert.ok(jobRequestSchema.safeParse(adjustment).success);
  assert.equal(jobRequestSchema.safeParse({ ...adjustment, baseVersionId: undefined }).success, false);
  assert.equal(validChanges({ kind: 'arena', values: { rate: 12 } }, { speed: 15 }), false);
  const publicSpec = copySpec(
    '新星',
    '试玩说明',
    {
      viewport: { width: 800, height: 400 },
      controls: [{ kind: 'pointer', hint: '点击' }],
      assets: [{ id: asset, path: 'assets/gem.png', usage: '私稿' }],
      private: '私稿',
    },
    [
      { kind: 'pointer_click', x: 180, y: 210 },
      { kind: 'expect_score', minimum: 1 },
    ],
  );
  assert.doesNotMatch(JSON.stringify(publicSpec), /私稿/);
  assert.equal(publicSpec.assetBindings[0].targetPath, 'assets/gem.png');
});
