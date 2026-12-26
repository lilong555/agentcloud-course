import assert from 'node:assert/strict';
import test from 'node:test';
import { gameSpecSchema, gameplayTestSchema } from '@arcadeforge/contracts';
import { validateEditable } from '@arcadeforge/runtime';
import { customPlanTool, planTool, layout } from '../../apps/worker/dist/studio-plan.js';
import { studioTools } from '../../apps/worker/dist/studio.js';
import { bad, ok, workspaceTools } from '../../apps/worker/dist/tools.js';
import * as rules from '../../examples/studio/rules.js';

const viewport = { width: 800, height: 520 };
const intro = { title: '星河之旅', summary: '探索星河，寻找能量', artDirection: '深蓝星空和星际轨道', viewport };
const cases = {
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

function gameFor({ rule, settings }, dimensions = viewport, frameMs = 16) {
  const state = { score: 0, won: undefined };
  const game = rules[rule](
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

test('各玩法分别用设计阶段确定的输入，在两个新实例上得分或通关', async () => {
  for (const rule of Object.keys(cases)) {
    const { spec, plan } = await planFor(rule);
    assert.ok(gameSpecSchema.safeParse(spec).success);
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

test('自由玩法需要具体开局和真实试玩断言，开局说明只供本次制作使用', async () => {
  const { spec } = await planFor('collector');
  const opening = '起点在水面中央。第一件物品位于右边 150 像素，移动一秒内可达。';
  let submitted;
  const custom = customPlanTool((game, data) => {
    submitted = { game, data };
    return ok('已确定');
  });
  assert.equal((await custom.invoke({ game: spec })).code, 'invalid_arguments');
  assert.equal((await custom.invoke({ game: { ...spec, testActions: [] }, opening })).code, 'missing_gameplay_test');
  assert.equal(submitted, undefined);
  assert.equal((await custom.invoke({ game: spec, opening })).ok, true);
  assert.deepEqual(submitted, { game: spec, data: opening });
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
