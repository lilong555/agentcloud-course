import { z } from 'zod';
import { gameSpecSchema, gameplayTestSchema } from '@arcadeforge/contracts';
import type { AgentToolResult, GameSpec, TestAction } from '@arcadeforge/contracts';
import { bad, designTool, tool } from './tools.js';
import type { Tool } from './tools.js';

export const interactionGuide = `优先匹配玩法，题材、装饰、背景动效、画风、尺寸可自由发挥。
targets：限时点击固定目标，如点亮灯塔、信标，每个命中得 1 分，错点保留进度或扣时间。
memory：先看闪光，再按记忆复现，序列逐轮延长，错序失败。
board：单个角色逐格手动收集固定物品，避开致命陷阱。
trail：持续前进，转向吃食物长尾，撞墙或自己失败。
shooter：左右移动射击下落敌人，漏掉扣命。
collector：自由移动寻物，躲避巡逻物体。
lights：翻转自己与相邻格子，点亮全部。
runner：跳跃越障并收集。
survival：限时躲避落物，收集得分并坚持到时间结束。
custom：以上玩法之外的规则，例如随机冒头、物理反弹、组合玩法或特殊计分。`;

export const interaction = z
  .enum(['targets', 'memory', 'board', 'trail', 'shooter', 'collector', 'runner', 'lights', 'survival', 'custom'])
  .describe(
    'Select by controls and objectives, independent of visual theme. Use custom for games with unsupported rules.',
  );
export type Interaction = Exclude<z.infer<typeof interaction>, 'custom'>;
export interface Plan {
  rule: Interaction;
  settings: Record<string, unknown>;
}

// Custom mechanics need a concrete opening shared by the designer and builder. Keep
// this planning detail in the current job, outside the versioned game and its code.
export function customPlanTool(submit: (spec: GameSpec, opening: string) => AgentToolResult) {
  const schema = z.strictObject({
    opening: z
      .string()
      .trim()
      .min(10)
      .max(360)
      .describe(
        'Playable opening: initial positions in pixels or cells, movement speed, and when the first reward is reachable. Use a fixed first target. Randomize later spawns only.',
      ),
    game: gameSpecSchema,
  });
  return tool(
    'submit_design',
    'Design a custom game. Match testActions to the actual opening above. Start after Enter; make an ordinary move and expect earned points or win. Keep the opening playable for every restart.',
    schema,
    ({ opening, game }) => designTool((spec) => submit(spec, opening)).invoke(game),
  );
}
const sprite = z.enum([
  'fighter',
  'drone',
  'beacon',
  'star',
  'coin',
  'gem',
  'pearl',
  'submarine',
  'jellyfish',
  'planet',
  'bunny',
  'carrot',
  'asteroid',
  'lantern',
  'cloud',
]);
const common = {
  title: z.string().trim().min(1).max(80),
  summary: z.string().trim().min(1).max(240).describe('Short description of the core rules in the creator language.'),
  artDirection: z.string().trim().min(1).max(280),
  viewport: z.strictObject({ width: z.int().min(320).max(1920), height: z.int().min(240).max(1080) }),
};
const goal = z.int().min(1).max(100);
const lives = z.int().min(1).max(20);
const speed = z.int().min(40).max(650).describe('Pixels per second');
const point = z.strictObject({ x: z.number().nonnegative(), y: z.number().nonnegative() });
const targetSchema = z.strictObject({
  ...common,
  object: sprite.describe(
    'Match the target itself. beacon = 灯塔/信标塔 (lighthouse with light beam); lantern = 花灯/灯笼.',
  ),
  duration: z.int().min(3).max(600),
  penalty: z.int().min(0).max(10).describe('Seconds lost on a miss. Default 0.'),
  order: z.enum(['sequence', 'any']),
  points: z.array(point).min(1).max(24).describe('Target centers in order, in logical pixels.'),
});
const memorySchema = z.strictObject({
  ...common,
  pads: z.int().min(2).max(6).describe('Number of different colored symbols, numbered from left to right.'),
  rounds: z.int().min(1).max(18).describe('Total rounds to win, e.g. 五轮获胜 = 5.'),
  sequence: z
    .array(z.int().min(1).max(6))
    .min(1)
    .max(18)
    .describe(
      'Final pattern only, length = rounds. First round flashes the first number only. 1 = leftmost. Use only existing pads. Vary the numbers.',
    ),
  beatMs: z.int().min(360).max(800).describe('Milliseconds per flash, including a short dark pause.'),
});
const boardSchema = z.strictObject({
  ...common,
  player: sprite,
  prize: sprite,
  hazard: z.enum(['pit', ...sprite.options]),
  goal,
  opening: z
    .enum(['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'any'])
    .describe('Direction of the first adjacent pickup if requested, otherwise any.'),
  rows: z
    .array(z.string().regex(/^[.@*#!]{3,14}$/))
    .min(3)
    .max(14)
    .describe(
      'Equal-width rows. @ player, * pickup, . floor, ! lethal trap, # wall. Place exactly goal pickups. Use @* for pickup immediately right of player.',
    ),
});
const trailSchema = z.strictObject({
  ...common,
  prize: z.enum(['apple', 'star', 'carrot', 'gem', 'coin', 'pearl']),
  goal,
  columns: z.int().min(8).max(24),
  rowsCount: z.int().min(8).max(24),
  stepMs: z.int().min(100).max(420).describe('Milliseconds per cell.'),
  firstTurn: z.enum(['ArrowUp', 'ArrowDown']).describe('Turn to reach the first item, starting towards the right.'),
  color: z.enum(['mint', 'coral', 'sky', 'gold']),
});
const shooterSchema = z.strictObject({
  ...common,
  player: sprite,
  enemy: sprite,
  goal,
  lives,
  speed,
  cadence: z.number().min(0.35).max(3).describe('Seconds between enemies'),
  motion: z.enum(['straight', 'sine']),
});
const collectorSchema = z.strictObject({
  ...common,
  player: sprite,
  prize: sprite,
  hazard: sprite,
  goal,
  lives,
  duration: z
    .int()
    .min(0)
    .max(600)
    .describe('Time limit in seconds. Use 0 when the creator has not asked for a timer.'),
  speed,
  start: point.describe('Player start center, pixels'),
  first: point.describe('First pickup center, within one second of movement from start'),
});
const runnerSchema = z.strictObject({
  ...common,
  player: sprite.describe('A jumping hero distinct from collectibles and obstacles, e.g. bunny.'),
  prize: sprite,
  hazard: sprite,
  goal,
  lives,
  interval: z.number().min(1.15).max(3).describe('Seconds between successive jumps'),
});
const lightsSchema = z.strictObject({
  ...common,
  object: sprite,
  size: z.int().min(3).max(6),
  moves: z.int().min(1).max(60),
  difficulty: z.int().min(1).max(10).describe('Number of switches for a known solution'),
});
const survivalSchema = z.strictObject({
  ...common,
  player: sprite,
  prize: sprite,
  hazard: sprite,
  lives,
  duration: z.int().min(3).max(600),
  cadence: z.number().min(0.35).max(2.5),
});

// Traverse walkable neighbors only; every collectible and at least one loss tile must be reachable.
export function layout(rows: string[], count: number, opening: string) {
  const w = rows[0].length,
    map = rows.join('');
  if (rows.some((row) => row.length !== w) || map.split('@').length !== 2) return;
  const open = new Map([[map.indexOf('@'), [] as string[]]]);
  let danger = false;
  for (const [i, route] of open) {
    for (const [key, j] of Object.entries({
      ArrowRight: i + 1,
      ArrowDown: i + w,
      ArrowLeft: i - 1,
      ArrowUp: i - w,
    })) {
      if (!map[j] || Math.abs((j % w) - (i % w)) > 1 || map[j] === '#' || open.has(j)) continue;
      if (map[j] === '!') danger = true;
      else open.set(j, [...route, key]);
    }
  }
  if (!danger || [...map].some((cell, i) => cell === '*' && !open.has(i))) return;
  const cells = [...open.keys()].slice(1);
  const first = cells.find((i) => open.get(i)!.length === 1 && open.get(i)![0] === opening);
  if (count > cells.length || (opening !== 'any' && first === undefined)) return;
  // The requested count is authoritative. Preserve reachable authored positions and
  // spread missing pickups across free cells, keeping the requested first move.
  const picked = new Set<number>();
  if (first !== undefined) picked.add(first);
  for (const i of cells) if (map[i] === '*' && picked.size < count) picked.add(i);
  if (picked.size === 0) picked.add(cells[0]);
  while (picked.size < count) {
    let best = -1,
      distance = -1;
    for (const i of cells) {
      if (picked.has(i)) continue;
      const gap = Math.min(
        ...[...picked].map((j) => Math.abs((i % w) - (j % w)) + Math.abs(Math.floor(i / w) - Math.floor(j / w))),
      );
      if (gap > distance) {
        best = i;
        distance = gap;
      }
    }
    picked.add(best);
  }
  const path = open.get(first ?? cells.find((i) => picked.has(i))!)!;
  const fixed = rows.map((row, y) =>
    [...row].map((v, x) => (picked.has(y * w + x) ? '*' : v === '*' ? '.' : v)).join(''),
  );
  return { path, rows: fixed };
}

type Draft =
  | z.infer<typeof targetSchema>
  | z.infer<typeof memorySchema>
  | z.infer<typeof trailSchema>
  | z.infer<typeof boardSchema>
  | z.infer<typeof shooterSchema>
  | z.infer<typeof collectorSchema>
  | z.infer<typeof lightsSchema>
  | z.infer<typeof runnerSchema>
  | z.infer<typeof survivalSchema>;
export function planTool(rule: Interaction, submit: (spec: GameSpec, plan: Plan) => AgentToolResult): Tool {
  function design(data: Draft) {
    const { title, summary, artDirection, viewport, ...values } = data;
    const settings: Record<string, unknown> = values;
    const { width, height } = viewport,
      u = Math.min(width, height);
    const outside = ({ x, y }: z.infer<typeof point>) =>
      x < u * 0.057 || x > width - u * 0.057 || y < height * 0.14 || y > height * 0.915;
    const testActions: TestAction[] = [];
    let keys: string[] = [],
      winCondition,
      loseCondition,
      genre,
      hint;
    if ('prize' in data && 'hazard' in data) {
      const distinct = (...options: string[]) => options.find((name) => name !== data.prize && name !== data.hazard);
      if (data.player === data.prize || data.player === data.hazard) {
        settings.player =
          rule === 'runner' || rule === 'board'
            ? distinct('bunny', 'fighter', 'submarine')
            : distinct('fighter', 'submarine', 'bunny');
      }
      if (data.prize === data.hazard) {
        settings.hazard = ['asteroid', 'drone', 'jellyfish'].find(
          (name) => name !== data.prize && name !== settings.player,
        );
      }
    }
    if ('points' in data) {
      if (
        data.points.some(outside) ||
        data.points.some((a, i) => data.points.some((b, j) => j < i && Math.hypot(a.x - b.x, a.y - b.y) < u * 0.12))
      ) {
        return bad('target_layout', '请在画布中间 15% 至 90% 高度安排目标，中心间距至少为短边的 12%。');
      }
      for (const p of data.points.slice(0, 11)) testActions.push({ kind: 'pointer_click', ...p });
      if (data.points.length <= 11) testActions.push({ kind: 'expect_game_over', outcome: 'win' });
      genre = '点击';
      winCondition = '激活全部 ' + data.points.length + ' 个目标';
      loseCondition = data.duration + ' 秒内未完成';
      hint = data.order === 'sequence' ? '按顺序点亮目标' : '点击目标';
    } else if ('sequence' in data) {
      const { pads, rounds, beatMs } = data;
      if (data.sequence.length < rounds) return bad('missing_beat', '最终序列需要 ' + rounds + ' 个编号。');
      const sequence = data.sequence.slice(0, rounds);
      settings.sequence = sequence;
      delete settings.rounds;
      if (sequence.some((n) => n > pads)) return bad('pad_index', '序列里的编号应在 1 到 ' + pads + ' 之间。');
      const points = Array.from({ length: pads }, (_, i) => ({
        x: (width * (i + 0.5)) / pads,
        y: Math.round(height * 0.56),
      }));
      settings.points = points;
      // Observe the presentation phase, then reproduce the opening round by touching a symbol.
      testActions.push(
        { kind: 'wait', durationMs: beatMs + 480 },
        { kind: 'pointer_click', ...points[sequence[0] - 1] },
      );
      if (sequence.length === 1) testActions.push({ kind: 'expect_game_over', outcome: 'win' });
      genre = '节奏记忆';
      winCondition = '依次复现 ' + sequence.length + ' 轮闪光序列';
      loseCondition = '复现时点错符号';
      hint = '记住闪光顺序，提示出现后依次点击或按对应数字键';
      keys = points.map((_, i) => String(i + 1));
    } else if ('firstTurn' in data) {
      if (data.goal > data.columns * data.rowsCount - 3)
        return bad('trail_capacity', '请增大场地，给所有食物和初始身体留出空间。');
      genre = '长尾收集';
      winCondition = '吃到 ' + data.goal + ' 个食物';
      loseCondition = '撞墙或撞到自身';
      hint = '方向键或滑动转向，吃食物长大';
      keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      testActions.push({ kind: 'key_press', key: data.firstTurn }, { kind: 'wait', durationMs: 2 * data.stepMs + 45 });
    } else if ('rows' in data) {
      const map = layout(data.rows, data.goal, data.opening);
      if (!map || map.path.length > 11)
        return bad(
          'board_layout',
          '地图每行等宽，@ 恰好一个，! 可接触。起点指定方向可以移动。全部物品可达，首件在 11 步内。',
        );
      settings.rows = map.rows;
      testActions.push(...map.path.map((key) => ({ kind: 'key_press' as const, key })));
      genre = '格子收集';
      winCondition = '收集全部 ' + data.goal + ' 个物品';
      loseCondition = '走到危险格';
      hint = '方向键或点击相邻格移动';
      keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    } else if ('enemy' in data) {
      if (data.player === data.enemy) settings.enemy = data.player === 'drone' ? 'fighter' : 'drone';
      genre = '街机射击';
      winCondition = '击毁 ' + data.goal + ' 个敌人';
      loseCondition = '漏掉 ' + data.lives + ' 个敌人';
      hint = '左右方向键移动，空格射击，按住拖动也能开火';
      keys = ['ArrowLeft', 'ArrowRight', ' '];
      testActions.push({ kind: 'key_hold', key: 'Space', durationMs: 900 });
    } else if ('moves' in data) {
      const size = data.size;
      let initial = Array<boolean>(size * size).fill(true);
      const unit = Math.min(width * 0.88, height * 0.73) / size;
      for (let i = 0; i < Math.min(data.moves, data.difficulty, initial.length); i++) {
        const index = (Math.floor((size * size) / 2) + i * (size + 1)) % (size * size);
        const next = initial.slice();
        for (const j of [index, index + 1, index - 1, index - size, index + size]) {
          if (j >= 0 && j < initial.length && Math.abs((j % size) - (index % size)) <= 1) next[j] = !next[j];
        }
        if (next.every(Boolean)) break;
        initial = next;
        testActions.push({
          kind: 'pointer_click',
          x: width / 2 + ((index % size) + 0.5 - size / 2) * unit,
          y: height * 0.55 + (Math.floor(index / size) + 0.5 - size / 2) * unit,
        });
      }
      settings.initial = initial;
      testActions.push({ kind: 'expect_game_over', outcome: 'win' });
      genre = '翻转解谜';
      winCondition = '点亮所有格子';
      loseCondition = '用完 ' + data.moves + ' 步仍有暗格';
      hint = '点击格子，同时翻转自己和上下左右的邻居';
    } else if ('interval' in data) {
      genre = '跳跃';
      winCondition = '收集 ' + data.goal + ' 个物品';
      loseCondition = '撞到障碍 ' + data.lives + ' 次';
      hint = '点击或按空格跳跃';
      keys = [' '];
      testActions.push({ kind: 'key_press', key: 'Space' }, { kind: 'wait', durationMs: 700 });
    } else if ('cadence' in data) {
      genre = '生存';
      winCondition = '坚持 ' + data.duration + ' 秒';
      loseCondition = '耗尽 ' + data.lives + ' 点生命';
      hint = '方向键或拖动移动，躲开危险并收集物品';
      keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      testActions.push({ kind: 'key_hold', key: 'ArrowRight', durationMs: 460 });
    } else {
      const gap = Math.hypot(data.first.x - data.start.x, data.first.y - data.start.y);
      if (outside(data.start) || outside(data.first) || gap < 0.09 * u || gap > data.speed * 1.4) {
        return bad('spawn_layout', '初始位置和第一件物品要在场内，相距至少短边的 9%，用当前速度能在 1.4 秒内抵达。');
      }
      genre = '移动收集';
      winCondition = '收集 ' + data.goal + ' 个物品';
      loseCondition = '耗尽 ' + data.lives + ' 点生命' + (data.duration ? ' 或超过 ' + data.duration + ' 秒' : '');
      hint = '方向键移动，点击目的地或拖动转向';
      keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      testActions.push(
        { kind: 'pointer_click', ...data.first },
        { kind: 'wait', durationMs: Math.ceil((gap / data.speed) * 1000) + 150 },
      );
    }
    if (!testActions.some((a) => a.kind === 'expect_game_over')) testActions.push({ kind: 'expect_score', minimum: 1 });
    const candidate = gameSpecSchema.safeParse({
      title,
      summary,
      artDirection,
      viewport,
      genre,
      objective: winCondition,
      gameplayLoop: summary,
      winCondition,
      loseCondition,
      controls: [...(keys.length ? [{ kind: 'keyboard', keys, hint }] : []), { kind: 'pointer', hint }],
      palette: ['#142645', '#77f8df', '#ffcc54', '#ff6077'],
      assetBindings: [],
      testActions,
    });
    if (!candidate.success || !gameplayTestSchema.safeParse(testActions).success)
      return bad('layout_invalid', '请检查画布尺寸、位置和可达性。');
    return submit(candidate.data, { rule, settings });
  }
  const description =
    'Design the playable level and original theme. Honor all requested numbers, layout, order and controls. The studio derives normal browser inputs from these positions and rules before artwork is built.';
  switch (rule) {
    case 'targets':
      return tool('plan_targets', description, targetSchema, design);
    case 'memory':
      return tool('plan_memory', description, memorySchema, design);
    case 'board':
      return tool('plan_board', description, boardSchema, design);
    case 'trail':
      return tool('plan_trail', description, trailSchema, design);
    case 'shooter':
      return tool('plan_shooter', description, shooterSchema, design);
    case 'collector':
      return tool('plan_collector', description, collectorSchema, design);
    case 'lights':
      return tool('plan_lights', description, lightsSchema, design);
    case 'runner':
      return tool('plan_runner', description, runnerSchema, design);
    case 'survival':
      return tool('plan_survival', description, survivalSchema, design);
  }
}
