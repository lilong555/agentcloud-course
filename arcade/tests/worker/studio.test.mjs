import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { gameSpecSchema, gameplayTestSchema } from '@arcadeforge/contracts';
import { validateEditable } from '@arcadeforge/runtime';
import { customPlanTool, planTool, layout, timedRoute } from '../../apps/worker/dist/studio-plan.js';
import { studioTools } from '../../apps/worker/dist/studio.js';
import { describeLevel, readLevel } from '../../apps/worker/dist/workshop.js';
import { bad, ok, workspaceTools } from '../../apps/worker/dist/tools.js';
import * as rules from '../../examples/studio/rules.js';

const viewport = { width: 800, height: 520 };
const intro = { title: '星河之旅', summary: '探索星河，寻找能量', artDirection: '深蓝星空和星际轨道', viewport };
const cases = {
  bricks: { rowsCount: 3, columns: 5, lives: 1, paddle: 22, ballSpeed: 88 },
  pop: { object: 'frog', duration: 30, appearMs: 720, targetScore: 100, pointsPerHit: 10, missCost: 5 },
  alignment: { size: 3, connect: 3, diagonals: true, firstMark: 'circle', secondMark: 'cross' },
  targets: {
    object: 'star',
    duration: 10,
    penalty: 0,
    order: 'sequence',
    points: [
      { x: 400, y: 260 },
      { x: 200, y: 158 },
    ],
  },
  board: {
    player: 'bunny',
    prize: 'carrot',
    hazard: 'pit',
    goal: 4,
    opening: 'ArrowRight',
    rows: ['.@..', '.!..', '..*.'],
  },
  lights: { object: 'lantern', size: 4, moves: 10, difficulty: 6 },
  memory: { pads: 4, rounds: 5, sequence: [1, 3, 2, 4, 2, 3], beatMs: 500 },
  trail: { columns: 16, rowsCount: 12, goal: 8, stepMs: 200, firstTurn: 'ArrowUp', color: 'mint', prize: 'apple' },
  shooter: { player: 'fighter', enemy: 'fighter', goal: 6, lives: 3, speed: 170, cadence: 1, motion: 'sine' },
  runner: { player: 'bunny', prize: 'star', hazard: 'asteroid', goal: 4, lives: 3, interval: 1.38 },
  survival: { player: 'fighter', prize: 'star', hazard: 'asteroid', duration: 30, lives: 3, cadence: 1.1 },
  collector: {
    player: 'submarine',
    prize: 'pearl',
    hazard: 'jellyfish',
    goal: 4,
    lives: 2,
    duration: 20,
    speed: 200,
    start: { x: 230, y: 270 },
    first: { x: 380, y: 270 },
  },
};

async function planFor(rule, config = cases[rule]) {
  let result;
  const answer = await planTool(rule, (spec, plan) => {
    result = { spec, plan };
    return ok('已设计');
  }).invoke({ ...intro, ...config });
  assert.ok(answer.ok, answer.summary);
  return result;
}

function gameFor({ rule, settings }, dimensions = viewport, frameMs = 16, make = rules[rule]) {
  const state = { score: 0, won: undefined };
  const game = make(
    {
      W: dimensions.width,
      H: dimensions.height,
      burst() {},
      setStatus() {},
      setScore(value) {
        state.score = value;
      },
      end(won) {
        assert.equal(state.won, undefined);
        state.won = won;
      },
    },
    settings,
  );
  function step(action = {}, ms = 16) {
    const key = action.key === 'Space' ? ' ' : action.key;
    for (let t = 0; t < ms && state.won === undefined; t += frameMs) {
      game.update(frameMs / 1000, {
        keysPressed: new Set(t === 0 && key ? [key] : []),
        keysDown: new Set(action.kind === 'key_hold' ? [key] : []),
        pointer: {
          x: action.x ?? 0,
          y: action.y ?? 0,
          clicked: t === 0 && ['pointer_click', 'swipe_start'].includes(action.kind),
          down: action.kind === 'swipe_start' || action.kind === 'swipe_move',
        },
      });
    }
  }
  return { state, step };
}

test('附件指定每次只有一座待激活时，点击后序和已点亮的信标均不得分', async () => {
  const prompt = '点击六座信标。每次只有一座处于待激活状态。最先待激活的在正中心，点空不扣分。';
  const level = {
    ...intro,
    summary: '任意点击',
    object: 'beacon',
    duration: 20,
    penalty: 2,
    order: 'any',
    points: [
      { x: 200, y: 150 },
      { x: 400, y: 260 },
      { x: 600, y: 150 },
      { x: 200, y: 370 },
      { x: 600, y: 370 },
      { x: 400, y: 120 },
    ],
  };
  async function design(message) {
    let result;
    const answer = await planTool(
      'targets',
      (spec, plan) => {
        result = { spec, plan };
        return ok('完成');
      },
      undefined,
      message,
    ).invoke(level);
    assert.ok(answer.ok, answer.summary);
    return result;
  }
  const { spec, plan } = await design(prompt);
  assert.equal(plan.settings.order, 'sequence');
  assert.equal(plan.settings.penalty, 0);
  assert.deepEqual(plan.settings.points[0], { x: 400, y: 260 });
  assert.deepEqual(plan.settings.points[1], { x: 200, y: 150 });
  assert.match(spec.controls[0].hint, /依次/);
  assert.doesNotMatch(spec.summary, /任意/);
  const files = new Map();
  const [paint] = studioTools(files, spec, () => ok('完成'), plan);
  const result = await paint.invoke({ world: 'valley', hint: '任意点击', tint: 'night', motifs: ['moon'], detail: '' });
  assert.ok(result.ok, result.summary);
  const { settings } = readLevel(files);
  assert.match(settings.hint, /依次.*20 秒/);
  const checks = describeLevel(files, plan.adjusted, plan.wanted).requirements;
  assert.equal(checks.find((c) => c.label === '点击顺序').state, 'adjusted');
  for (let run = 0; run < 2; run++) {
    const { state, step } = gameFor({ rule: 'targets', settings });
    const click = (i) => step({ kind: 'pointer_click', ...settings.points[i] });
    click(1);
    assert.equal(state.score, 0);
    click(0);
    click(0);
    click(2);
    assert.equal(state.score, 1);
    for (let i = 1; i < 6; i++) click(i);
    assert.deepEqual(state, { score: 6, won: true });
  }
  const free = await design('六座信标，顺序不限。');
  const { state, step } = gameFor(free.plan);
  step({ kind: 'pointer_click', ...level.points[1] });
  assert.equal(state.score, 1);
  const relay = await design('每次只显示一个目标，点中后换位置。第一个目标在正中心，点中六次通关。');
  assert.equal(relay.plan.settings.order, 'relay');
  assert.equal(relay.plan.wanted.hits, 6);
  assert.deepEqual(relay.plan.settings.points[0], { x: 400, y: 260 });
  assert.equal((await design('点击一个目标，点中后换个位置，点中六次通关。')).plan.wanted.hits, 6);
  assert.equal((await design('只有六座信标，请逐个激活。')).plan.wanted.hits, 6);
  const untouched = await design('背景里只有一座山，只显示一颗月亮，点击六座信标。');
  assert.equal(untouched.plan.wanted.order, undefined);
});

test('射速和出场间隔匹配时，连续跟随敌机可以完成二十次击落', async () => {
  const { plan } = await planFor('shooter', {
    ...cases.shooter,
    goal: 20,
    lives: 2,
    cadence: 0.8,
    speed: 300,
    motion: 'straight',
  });
  const { state, step } = gameFor(plan);
  for (let i = 0; i < 20 && state.won === undefined; i++) {
    const lane = i === 0 ? 0.5 : 0.12 + 0.76 * ((i * 0.618033989) % 1);
    step({ kind: 'swipe_move', x: viewport.width * lane }, 800);
  }
  assert.deepEqual(state, { score: 20, won: true });
});

test('各玩法分别用设计阶段确定的输入，在两个新实例上得分或通关', async () => {
  for (const rule of Object.keys(cases)) {
    const { spec, plan } = await planFor(rule);
    assert.ok(gameSpecSchema.safeParse(spec).success);
    assert.equal(new Set(spec.controls.map((item) => item.hint)).size, spec.controls.length);
    assert.ok(gameplayTestSchema.safeParse(spec.testActions).success);
    if (rule === 'shooter') assert.notEqual(plan.settings.player, plan.settings.enemy);
    for (let i = 0; i < 2; i++) {
      const { state, step } = gameFor(plan);
      assert.equal(state.score, 0);
      for (const a of spec.testActions) {
        if (a.kind === 'expect_score') assert.ok(state.score >= a.minimum, rule);
        else if (a.kind === 'expect_game_over') assert.equal(state.won, a.outcome === 'win', rule);
        else step(a, a.durationMs);
      }
    }
  }
});

test('双人轮流落子，拒绝重复位置，区分双方胜利、斜线、平局与新一轮', async () => {
  const config = cases.alignment;
  const rejected = planTool('alignment', () => assert.fail());
  for (const change of [{ connect: 4 }, { secondMark: 'circle' }])
    assert.equal((await rejected.invoke({ ...intro, ...config, ...change })).code, 'alignment_layout');
  for (const [size, connect] of [
    [3, 3],
    [4, 4],
    [5, 5],
    [6, 6],
    [15, 5],
  ]) {
    const { spec, plan } = await planFor('alignment', {
      ...config,
      size,
      connect,
      viewport: { width: 390, height: 844 },
    });
    assert.equal(spec.testActions.length, 2 * connect);
    const run = gameFor(plan, spec.viewport);
    for (const step of spec.testActions.slice(0, -1)) run.step(step);
    assert.deepEqual(run.state, { score: 2 * connect - 1, won: true });
  }
  const side = 300;
  function play(moves, diagonals = true) {
    const state = { score: 0, turn: '', winner: '' };
    const game = rules.alignment(
      {
        W: side,
        H: side,
        setScore: (n) => (state.score = n),
        setStatus: (value) => (state.turn = value),
        end: (won, value) => {
          assert.equal(won, true);
          assert.equal(state.winner, '');
          state.winner = value;
        },
      },
      { ...config, diagonals },
    );
    for (const move of moves) {
      const input = { pointer: { clicked: false }, keysPressed: new Set() };
      if (typeof move === 'string') input.keysPressed.add(move);
      else input.pointer = { clicked: true, x: 80 + 70 * (move % 3), y: 89 + 70 * Math.floor(move / 3) };
      game.update(0.016, input);
    }
    return state;
  }
  assert.equal(play([0, 0, 9]).score, 1);
  assert.match(play([' ', ' ', 'ArrowRight', 'Enter']).turn, /圆环/);
  assert.equal(play([0, 3, 2, 4, 1]).winner, '圆环获胜');
  assert.equal(play([0, 1, 3, 4, 8, 7]).winner, '叉号获胜');
  for (const cells of [
    [0, 2, 8, 5, 4],
    [2, 0, 6, 3, 4],
  ]) {
    assert.equal(play(cells).winner, '圆环获胜');
    assert.equal(play(cells, false).winner, '');
  }
  assert.equal(play([2, 6, 3, 7, 4]).winner, '');
  const draw = [0, 1, 2, 4, 3, 5, 7, 6, 8];
  assert.match(play(draw).turn, /平局/);
  assert.equal(play(draw).winner, '');
  assert.deepEqual(play([...draw, 'Enter']), play([]));
  assert.deepEqual(play([...draw, 1, 0]), play([0]));
  assert.equal(play([0, 1, 2, 3, 4, 5, 7, 6, 8]).winner, '圆环获胜');
});

test('角色、奖励、危险物各自可辨，竖屏慢帧的高速子弹能命中横越路径的敌人', async () => {
  for (const rule of ['runner', 'board', 'collector', 'survival']) {
    const { plan } = await planFor(rule, { ...cases[rule], player: 'star', prize: 'star', hazard: 'star' });
    const { player, prize, hazard } = plan.settings;
    assert.equal(prize, 'star');
    assert.equal(new Set([player, prize, hazard]).size, 3);
  }
  const portrait = { width: 320, height: 920 };
  const { plan } = await planFor('shooter', { ...cases.shooter, viewport: portrait, goal: 1, speed: 650 });
  for (const ms of [16, 33, 50]) {
    const game = gameFor(plan, portrait, ms);
    game.step({ kind: 'key_press', key: 'Space' }, 650);
    assert.equal(game.state.won, true);
    assert.equal(game.state.score, 1);
  }
});

test('方向键与 WASD 单击和按住的移动效果一致，大小写均可操作', async () => {
  const base = { ...cases.collector, goal: 1, start: { x: 300, y: 260 }, duration: 0 };
  for (const [key, alias, dx, dy] of [
    ['ArrowUp', 'w', 0, -1],
    ['ArrowDown', 's', 0, 1],
    ['ArrowLeft', 'a', -1, 0],
    ['ArrowRight', 'd', 1, 0],
  ]) {
    const level = await planFor('collector', { ...base, first: { x: 300 + dx * 130, y: 260 + dy * 130 } });
    assert.ok(level.spec.controls[0].keys.includes(alias));
    for (const name of [key, alias, alias.toUpperCase()]) {
      const game = gameFor(level.plan);
      game.step({ kind: 'key_hold', key: name }, 680);
      assert.deepEqual(game.state, { score: 1, won: true });
    }
  }
  const board = gameFor((await planFor('board')).plan);
  board.step({ kind: 'key_press', key: 'D' });
  assert.equal(board.state.score, 1);
});

test('闪光记忆逐轮延长，播放期间忽略输入，支持触摸和键盘，错序立即失败', async () => {
  const { plan } = await planFor('memory');
  const { sequence, points, beatMs } = plan.settings;
  assert.equal(sequence.length, cases.memory.rounds);
  const bad = gameFor(plan);
  const good = gameFor(plan);
  const press = (n) => ({ kind: 'pointer_click', ...points[n - 1] });
  for (const game of [good, bad]) {
    game.step(press(2));
    assert.equal(game.state.won, undefined);
    assert.equal(game.state.score, 0);
  }
  bad.step({}, beatMs + 320);
  bad.step(press(2));
  assert.equal(bad.state.won, false);
  for (let round = 1; round <= sequence.length; round++) {
    good.step({}, beatMs * round + 650);
    for (let i = 0; i < round; i++) {
      assert.equal(good.state.score, round - 1);
      good.step(i % 2 ? { kind: 'key_press', key: String(sequence[i]) } : press(sequence[i]));
    }
    assert.equal(good.state.score, round);
    assert.equal(good.state.won, round === sequence.length ? true : undefined);
  }
  const invalid = planTool('memory', () => assert.fail('非法编号'));
  assert.equal((await invalid.invoke({ ...intro, ...cases.memory, pads: 2 })).code, 'pad_index');
});

test('长尾收集从静止开始，首个转向决定能否得分，触屏可转弯，反向和撞墙分别判定', async () => {
  for (const firstTurn of ['ArrowUp', 'ArrowDown']) {
    const { plan } = await planFor('trail', { ...cases.trail, firstTurn });
    const game = gameFor(plan);
    game.step({}, 4000);
    assert.deepEqual(game.state, { won: undefined, score: 0 });
    game.step({ kind: 'key_press', key: 'ArrowRight' }, 1800);
    assert.deepEqual(game.state, { won: false, score: 0 });
    const touch = gameFor(plan);
    touch.step({ kind: 'swipe_start', x: 340, y: 215 });
    touch.step({ kind: 'swipe_move', x: 340, y: firstTurn === 'ArrowUp' ? 156 : 272 }, 420);
    assert.equal(touch.state.score, 1);
    touch.step({ kind: 'key_press', key: firstTurn === 'ArrowUp' ? 'ArrowDown' : 'ArrowUp' }, 1300);
    assert.equal(touch.state.won, false);
    const win = gameFor((await planFor('trail', { ...cases.trail, goal: 1, firstTurn })).plan);
    win.step({ kind: 'key_press', key: firstTurn }, 500);
    assert.deepEqual(win.state, { won: true, score: 1 });
  }
});

test('每种灯阵尺寸和难度均有暗格，可在预算内点亮全部', async () => {
  for (let size = 3; size <= 6; size++) {
    for (let difficulty = 1; difficulty <= 10; difficulty++) {
      const { spec, plan } = await planFor('lights', { ...cases.lights, size, difficulty });
      assert.ok(plan.settings.initial.includes(false));
      const game = gameFor(plan);
      const inputs = spec.testActions.slice(0, -1);
      assert.ok(inputs.length <= difficulty);
      for (const action of inputs) game.step(action);
      assert.equal(game.state.won, true);
    }
  }
});

test('限时收集逐件走完路线，第一件可达但整局必败的场地需要重新规划', async () => {
  const data = {
    ...intro,
    ...cases.collector,
    viewport: { width: 800, height: 600 },
    goal: 2,
    duration: 5,
    speed: 80,
    start: { x: 680, y: 300 },
    first: { x: 740, y: 300 },
  };
  const tool = planTool('collector', () => assert.fail('不可在时限内完成'));
  assert.equal((await tool.invoke(data)).code, 'route_timeout');
  const level = { ...data, speed: 300, goal: 7, lives: 3, duration: 20 };
  const route = timedRoute(level);
  const { plan } = await planFor('collector', level);
  const game = gameFor(plan, level.viewport, 1000 / 30);
  assert.ok(route?.length);
  for (let i = 0; i < level.duration * 30 && game.state.won === undefined; i++) {
    const click = route.find(({ at }) => at === i);
    game.step(click ? { kind: 'pointer_click', ...click } : {}, 1);
  }
  assert.deepEqual(game.state, { score: 7, won: true });
});

test('地图布局保留入口方向和物品数量，拒绝孤岛、越界与堆叠', async () => {
  for (const n of [1, 3, 8]) {
    const map = layout(['.@..', '*!..', '.*.*'], n, 'ArrowRight');
    assert.deepEqual(map.path, ['ArrowRight']);
    assert.equal(map.rows[0].slice(1, 3), '@*');
    assert.equal(map.rows.join('').split('*').length, n + 1);
  }
  assert.equal(layout(['@#*', '!##', '...'], 1, 'any'), undefined);
  assert.equal(layout(['...', '@.', '..!*'], 1, 'any'), undefined);
  assert.equal(layout(['@.!', '...', '..*'], 1, 'ArrowLeft'), undefined);
  const tool = planTool('targets', () => assert.fail('不可提交无效坐标'));
  for (const x of [400, 801]) {
    const result = await tool.invoke({
      ...intro,
      ...cases.targets,
      points: [
        { x: 400, y: 260 },
        { x, y: 260 },
      ],
    });
    assert.equal(result.code, 'target_layout');
  }
});

test('计时目标点错保留进度，超时失败，格子陷阱与射击漏敌可触发失败', async () => {
  const { state, step } = gameFor((await planFor('targets')).plan);
  step({ kind: 'pointer_click', x: 200, y: 158 });
  assert.equal(state.score, 0);
  step({ kind: 'pointer_click', x: 400, y: 260 });
  assert.equal(state.score, 1);
  step({ kind: 'pointer_click', x: 400, y: 260 });
  assert.equal(state.score, 1);
  step({}, 11000);
  assert.equal(state.won, false);
  const board = gameFor((await planFor('board')).plan);
  board.step({ kind: 'key_press', key: 'ArrowDown' });
  assert.equal(board.state.won, false);
  for (const rule of ['runner', 'shooter', 'collector']) {
    const game = gameFor((await planFor(rule)).plan);
    game.step({}, 30000);
    assert.equal(game.state.won, false, rule);
  }
});

test('限时躲避的两侧都能出现障碍，抵达边缘后仍需移动', async () => {
  const wide = { width: 960, height: 480 };
  const { plan } = await planFor('survival', { ...cases.survival, viewport: wide, lives: 3, duration: 60 });
  for (const key of ['ArrowLeft', 'ArrowRight']) {
    const game = gameFor(plan, wide);
    game.step({ kind: 'key_hold', key }, 1200);
    game.step({}, 58000);
    assert.equal(game.state.won, false);
  }
});

test('多文件改稿一起变更开场提示和实际计分，复用原始通关路径', async (t) => {
  const { spec, plan } = await planFor('targets');
  const files = new Map();
  const [paint] = studioTools(files, spec, () => ok('提交'), plan);
  assert.ok((await paint.invoke({ world: 'harbor', hint: '每座一分', detail: '' })).ok);
  const edits = workspaceTools(
    files,
    new Map(),
    spec,
    () => {},
    'finish_build',
    () => ok('完成'),
  );
  const call = (name, data) => edits.find((item) => item.definition.name === name).invoke(data);
  const original = JSON.stringify(spec.testActions);
  for (const [path, oldText, newText] of [
    ['game.js', '每座一分', '每座十分'],
    ['src/rules.js', 'setScore(lit.size,', 'setScore(10 * lit.size,'],
  ]) {
    assert.ok((await call('read_file', { path })).ok);
    assert.ok((await call('patch_file', { path, edits: [{ oldText, newText }] })).ok);
  }
  assert.ok((await call('run_static_check', { scope: 'current' })).ok);
  assert.equal(JSON.stringify(spec.testActions), original);
  assert.match(files.get('game.js').toString(), /每座十分/);
  // Only the locally authored fixture and two literal test edits are used in this Node test.
  const dir = await mkdtemp(join(tmpdir(), 'arcade-rules-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'package.json'), '{"type":"module"}');
  for (const name of ['rules.js', 'input.js']) await writeFile(join(dir, name), files.get('src/' + name));
  const { targets } = await import(pathToFileURL(join(dir, 'rules.js')).href);
  const game = gameFor(plan, viewport, 16, targets);
  game.step(spec.testActions[0]);
  assert.deepEqual(game.state, { score: 10, won: undefined });
  game.step(spec.testActions[1]);
  assert.deepEqual(game.state, { score: 20, won: true });
});

test('场景工具仅提交校验过的完整文件，手写玩法、素材与改稿遵守原有路径限制', async () => {
  const { spec, plan } = await planFor('targets');
  const original = JSON.stringify(spec);
  const files = new Map();
  const [paint] = studioTools(files, spec, () => ok('提交'), plan);
  const theme = { world: 'harbor', hint: '依次点击目标', detail: 'sprite("star", 15, 15, 12);' };
  assert.equal((await paint.invoke({ ...theme, detail: 'fetch("/other");' })).code, 'scene_invalid');
  assert.equal(files.size, 0);
  assert.equal((await paint.invoke(theme)).ok, true);
  assert.equal(validateEditable(files).passed, true);
  assert.deepEqual([...files.keys()].sort(), [
    'game.js',
    'src/art.js',
    'src/input.js',
    'src/rules.js',
    'src/scene.js',
    'src/world.js',
  ]);
  const source = files.get('game.js').toString();
  assert.doesNotMatch(source, /testActions|expect_score|expect_game_over/);
  assert.equal((await paint.invoke(theme)).code, 'existing_workspace');
  const [custom] = studioTools(new Map(), spec, () => ok('完成'));
  const raw = {
    world: 'plain',
    hint: '点击得分',
    setup: 'const W=800,H=520;let x=0;',
    update: 'if(input.pointer.clicked)setScore(++x);',
    draw: 'label(x,W/2,H/2);',
  };
  const idle = await custom.invoke({ ...raw, update: '/* input.pointer */ setScore(++x);' });
  assert.equal(idle.code, 'scene_invalid');
  assert.match(idle.summary, /玩家输入/);
  assert.equal((await custom.invoke(raw)).ok, true);
  const empty = new Map();
  const [rejected] = studioTools(empty, spec, () => bad('closed', '未提交'), plan);
  assert.equal((await rejected.invoke(theme)).code, 'closed');
  assert.equal(empty.size, 0);
  const [withImage] = studioTools(empty, { ...spec, assetBindings: [{ assetId: 'bound' }] }, () => assert.fail(), plan);
  assert.equal((await withImage.invoke(theme)).code, 'existing_workspace');
  assert.equal(JSON.stringify(spec), original);
});

test('单张目标贴图必须来自本次授权，接力点选每次只接受当前坐标', async () => {
  const id = '1311c116-ef64-4f0e-93e3-76b0ca624163';
  let plan, spec;
  const tool = planTool(
    'targets',
    (game, layout) => {
      plan = layout;
      spec = game;
      return ok('提交');
    },
    id,
  );
  const config = {
    ...intro,
    duration: 30,
    penalty: 0,
    requiredHits: 2,
    display: 'move_after_hit',
    positions: cases.targets.points,
  };
  assert.equal((await tool.invoke({ ...config, positions: config.positions.slice(0, 1) })).code, 'target_count');
  assert.equal(spec, undefined);
  assert.ok((await tool.invoke(config)).ok);
  assert.equal(plan.settings.order, 'relay');
  assert.equal(spec.testActions.length, 3);
  const files = new Map();
  const materials = new Map();
  const [paint] = studioTools(files, spec, () => ok('生成'), plan, materials);
  const art = { world: 'reef', hint: '点击目标', detail: '' };
  assert.equal((await paint.invoke(art)).code, 'asset_not_allowed');
  const content = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  materials.set(id, { kind: 'document', assetId: id, content });
  assert.equal((await paint.invoke(art)).code, 'asset_not_allowed');
  assert.equal(files.size, 0);
  materials.set(id, { kind: 'image', assetId: id, content });
  assert.ok((await paint.invoke(art)).ok);
  assert.deepEqual(files.get('assets/target.png'), content);
  assert.ok(files.get('game.js').toString().includes(id));
  const game = gameFor(plan);
  const [first, second] = spec.testActions;
  game.step(second);
  assert.equal(game.state.score, 0);
  game.step(first);
  game.step(first);
  assert.equal(game.state.score, 1);
  game.step(second);
  assert.deepEqual(game.state, { score: 2, won: true });
});

test('自由玩法需要具体开局和真实试玩断言，开局说明只供本次制作使用', async () => {
  const { spec } = await planFor('collector');
  const opening = '起点在水面中央。第一件物品位于右边 150 像素，移动一秒内可达。';
  let submitted;
  const custom = customPlanTool((game, data) => {
    submitted = { game, data };
    return ok('已确定');
  });
  assert.equal((await custom.invoke({ game: spec })).code, 'invalid_arguments');
  assert.equal(
    (await custom.invoke({ game: { ...spec, testActions: [] }, opening, firstInputMs: 0 })).code,
    'missing_gameplay_test',
  );
  assert.equal(submitted, undefined);
  assert.equal((await custom.invoke({ game: spec, opening, firstInputMs: 0 })).ok, true);
  assert.deepEqual(submitted, { game: spec, data: opening });
  const delayed = { ...spec, testActions: [{ kind: 'key_press', key: 'Enter' }, ...spec.testActions] };
  assert.ok((await custom.invoke({ game: delayed, opening, firstInputMs: 1200 })).ok);
  assert.deepEqual(submitted.game.testActions, [{ kind: 'wait', durationMs: 1200 }, ...spec.testActions]);
  assert.ok((await custom.invoke({ game: submitted.game, opening, firstInputMs: 500 })).ok);
  assert.equal(submitted.game.testActions[0].durationMs, 1200);
});

test('内容相同的修复返回明确提示，文件和测试条件均保持原样', async () => {
  const { spec } = await planFor('shooter');
  const files = new Map([['game.js', Buffer.from('let time=12;')]]);
  const tools = workspaceTools(
    files,
    new Map(),
    spec,
    () => {},
    'finish_repair',
    () => ok('已修复'),
  );
  const invoke = (name, args) => tools.find((t) => t.definition.name === name).invoke({ path: 'game.js', ...args });
  assert.equal((await invoke('write_file', { content: 'let time=12;' })).code, 'no_change');
  assert.equal((await invoke('patch_file', { edits: [{ oldText: '12', newText: '12' }] })).code, 'no_change');
  assert.equal(files.get('game.js').toString(), 'let time=12;');
  assert.equal(
    tools.some((t) => t.definition.name === 'set_test_actions'),
    false,
  );
});

test('弹球消砖漏接判负，点击发球与空格发球都能真实反弹计分', async () => {
  for (const speed of [55, 80, 135]) {
    for (const view of [viewport, { width: 390, height: 844 }, { width: 1920, height: 240 }]) {
      const { plan, spec } = await planFor('bricks', { ...cases.bricks, viewport: view, columns: 4, ballSpeed: speed });
      const game = gameFor(plan, spec.viewport, 50);
      game.step({ kind: 'pointer_click', x: view.width / 2, y: view.height * 0.87 });
      game.step({ kind: 'swipe_move', x: 2, y: view.height * 0.78 }, 5500);
      assert.ok(game.state.score > 0);
      assert.equal(game.state.won, false);
    }
  }
});

test('限时点选首击、点空扣分、胜利和超时后重新开始', async () => {
  const { plan } = await planFor('pop');
  const first = { kind: 'pointer_click', x: viewport.width * 0.5, y: viewport.height * 0.53 };
  const a = gameFor(plan);
  a.step(first);
  a.step(first);
  assert.deepEqual(a.state, { score: 5, won: undefined });
  a.step({}, 31000);
  assert.equal(a.state.won, false);
  const b = gameFor((await planFor('pop', { ...cases.pop, targetScore: 10 })).plan);
  b.step(first);
  assert.deepEqual(b.state, { score: 10, won: true });
});
