import { z } from 'zod';
import { gameSpecSchema, gameplayTestSchema } from '@arcadeforge/contracts';
import type { AgentToolResult, GameSpec, TestAction } from '@arcadeforge/contracts';
import { bad, designTool, tool } from './tools.js';
import type { Tool } from './tools.js';
import { collector } from '../../../examples/studio/rules/collector.js';
import { requested, requireFields, targetLabels } from './intent.js';

export const interactionGuide = `优先匹配玩法，题材、装饰、背景动效、画风、尺寸可自由发挥。
targets：限时点击固定目标，如点亮灯塔、信标，每个命中得 1 分，错点保留进度或扣时间。
memory：先看闪光，再按记忆复现，序列逐轮延长，错序失败。
board：单个角色逐格手动收集固定物品，避开致命陷阱。
alignment：双人同屏轮流在空格落子连线，如井字棋或五子棋。每手一分，支持横竖和可选斜线。电脑对手、重力落子选 custom。
trail：持续前进，转向吃食物长尾，撞墙或自己失败。
shooter：左右移动射击下落敌人，漏掉扣命。
collector：自由移动寻物，躲避巡逻物体。
lights：翻转自己与相邻格子，点亮全部。
runner：跳跃越障并收集。
survival：限时躲避落物，收集得分并坚持到时间结束。
bricks：底部移动挡板，发射弹球反弹消除砖块，每块加一分。
pop：目标随机冒头，限时点击计分，支持点空扣分、达到总分获胜。
custom：以上玩法之外的规则，例如组合玩法或特殊计分。`;

export const interaction = z
  .enum([
    'targets',
    'memory',
    'board',
    'alignment',
    'trail',
    'shooter',
    'collector',
    'runner',
    'lights',
    'survival',
    'bricks',
    'pop',
    'custom',
  ])
  .describe(
    'Select by controls and objectives, independent of visual theme. Use custom for games with unsupported rules.',
  );
export const imageInteraction = z.enum(['targets', 'custom']);
export const imageInteractionGuide =
  '只有作者明确要求把所附图片本身用作限时点击目标时选 targets，命中得一分，可按顺序点或点中后换位置。图片仅供参考、作为背景或其他玩法都选 custom。';
export type Interaction = Exclude<z.infer<typeof interaction>, 'custom'>;
export interface Plan {
  rule: Interaction;
  settings: Record<string, unknown>;
  adjusted?: string[];
  wanted?: Record<string, unknown>;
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
        'Playable opening: positions in pixels or cells, movement speed and time to first reward. Start the first target on screen immediately unless a delay is requested. Randomize only after the designed sequence.',
      ),
    firstInputMs: z
      .int()
      .min(0)
      .max(2000)
      .describe(
        'When should the first player input occur after Enter? Use 0 for immediate controls. If a target appears after 1s, use 1200. Omit that initial wait from game.testActions.',
      ),
    game: gameSpecSchema,
  });
  return tool(
    'submit_design',
    'Design a custom game. Match testActions to the actual opening above. Start after Enter; make an ordinary move and expect earned points or win. Keep the opening playable for every restart.',
    schema,
    ({ opening, game, firstInputMs }) => {
      // The browser already starts the scene. Align the first input with the
      // authored reveal time before validating and freezing the entire action list.
      const actions = game.testActions.slice();
      if (actions[0]?.kind === 'key_press' && actions[0].key === 'Enter') actions.shift();
      if (firstInputMs) {
        if (actions[0]?.kind === 'wait')
          actions[0] = { kind: 'wait', durationMs: Math.max(firstInputMs, actions[0].durationMs) };
        else actions.unshift({ kind: 'wait', durationMs: Math.max(50, firstInputMs) });
      }
      return designTool((spec) => submit(spec, opening)).invoke({ ...game, testActions: actions });
    },
  );
}
const directions = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'];
const sprite = z.enum([
  'frog',
  'cat',
  'rocket',
  'fox',
  'fish',
  'heart',
  'apple',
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
const minTargetGap = 0.12;
const bricksSchema = z.strictObject({
  ...common,
  rowsCount: z.int().min(1).max(7),
  columns: z.int().min(2).max(12),
  ballSpeed: z.int().min(55).max(135).describe('Percent of board height per second'),
  paddle: z.int().min(12).max(38).describe('Percentage of board width'),
  lives: lives.describe('Number of dropped balls to lose. Default 1.'),
});
const popSchema = z.strictObject({
  ...common,
  object: sprite,
  duration: z.int().min(3).max(600),
  targetScore: z.int().min(1).max(500),
  pointsPerHit: z.int().min(1).max(50),
  missCost: z.int().min(0).max(50),
  appearMs: z.int().min(420).max(2400).describe('How long a target remains visible, milliseconds.'),
});
const targetSchema = z.strictObject({
  ...common,
  object: sprite.describe(
    'Match the target itself. beacon = 灯塔/信标塔 (lighthouse with light beam); lantern = 花灯/灯笼.',
  ),
  duration: z.int().min(3).max(600),
  penalty: z.int().min(0).max(10).describe('Seconds lost on a miss. Default 0.'),
  order: z
    .enum(['sequence', 'any', 'relay'])
    .describe(
      'sequence = all visible in order, any = any order, relay = only one visible target which moves to the next position after each hit.',
    ),
  points: z.array(point).min(1).max(24).describe('Target centers in order, in logical pixels.'),
});
// One uploaded sprite may appear at more than one position. Count interactions
// separately from the number of images, and require a complete authored route.
const imageTargetSchema = targetSchema.omit({ object: true, order: true, points: true }).extend({
  requiredHits: z
    .int()
    .min(1)
    .max(24)
    .describe(
      'Total number of successful hits to win. Count all hits, including repeated clicks on a relocated image.',
    ),
  display: z
    .enum(['move_after_hit', 'show_all_in_order', 'show_all_any_order'])
    .describe('Use move_after_hit when the same image reappears in a new position after a click.'),
  positions: z
    .array(point)
    .min(1)
    .max(24)
    .describe('One distinct center per hit, in order, including all future locations. Length must equal requiredHits.'),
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
const mark = z.enum(['circle', 'cross', 'moon', 'star', 'black', 'white']);
const alignmentSchema = z.strictObject({
  ...common,
  size: z.int().min(3).max(15).describe('Square board side. Tic-tac-toe: 3.'),
  connect: z.int().min(3).max(6).describe('Consecutive marks of the same player required to win, at most size.'),
  diagonals: z.boolean().describe('Allow diagonal lines unless the creator asks for rows and columns only.'),
  firstMark: mark.describe('First player. circle = orange O, cross = cyan X.'),
  secondMark: mark.describe('Second player. Choose a different mark.'),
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
const shotBudget = shooterSchema
  .pick({ viewport: true, goal: true, lives: true, speed: true, cadence: true })
  .extend({ rate: z.int().min(2).max(15).default(7) });

// Even perfect aim needs one round per enemy. By the time goal + lives - 1
// enemies have left the screen, either the player has won or all lives are gone.
export function enoughShots(input: unknown) {
  const parsed = shotBudget.strip().safeParse(input);
  if (!parsed.success) return false;
  const {
    viewport: { width, height },
    goal,
    lives,
    speed,
    cadence,
    rate,
  } = parsed.data;
  const size = Math.min(width * 0.12, height * 0.087);
  const lastSpawn = (goal + lives - 2) * cadence;
  const flight = (height + size * 0.7) / speed;
  return (goal - 1) / rate <= lastSpawn + flight;
}
export const shotBudgetHint = '即使每发都命中，射速也赶不上敌机。请提高射速、减慢敌机、降低目标或增加容错。';
export const collectorSchema = z.strictObject({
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

// Only the bundled, trusted rule is simulated here, before any game source is written.
// A timed level needs a complete playable route, including its moving hazards and new spawns.
export function timedRoute(level: z.infer<typeof collectorSchema>) {
  const { width: W, height: H } = level.viewport;
  const keys = new Set<string>();
  const dt = 1 / 30;
  for (const pause of [0.18, 0.28, 0, 0.4]) {
    let outcome: boolean | undefined;
    let hits = 0;
    const game = collector(
      {
        W,
        H,
        setStatus() {},
        burst() {},
        setScore(n) {
          hits = n;
        },
        end(win) {
          outcome = win;
        },
      },
      level,
    );
    let goal = level.first;
    let nextMove = pause;
    let previous = 0;
    const route: { at: number; x: number; y: number }[] = [];
    for (let frame = 0; frame < level.duration * 30 && outcome === undefined; frame++) {
      const t = frame * dt;
      if (hits !== previous) {
        nextMove = t + pause;
        previous = hits;
      }
      const clicked = t >= nextMove;
      if (clicked) {
        if (hits) {
          const { x, y } = game.position;
          const distance = (p: typeof goal) => Math.hypot(p.x - x, p.y - y);
          const [first] = [...game.pickups].sort((a, b) => distance(a) - distance(b));
          if (!first) break;
          goal = first;
        }
        route.push({ at: frame, ...goal });
        nextMove = Infinity;
      }
      game.update(dt, { keysPressed: keys, keysDown: keys, pointer: { ...goal, clicked, down: false } });
    }
    if (outcome && hits === level.goal) return route;
  }
}

type Draft =
  | z.infer<typeof bricksSchema>
  | z.infer<typeof popSchema>
  | z.infer<typeof targetSchema>
  | (Omit<z.infer<typeof targetSchema>, 'object'> & { object: 'uploaded' })
  | z.infer<typeof memorySchema>
  | z.infer<typeof trailSchema>
  | z.infer<typeof boardSchema>
  | z.infer<typeof alignmentSchema>
  | z.infer<typeof shooterSchema>
  | z.infer<typeof collectorSchema>
  | z.infer<typeof lightsSchema>
  | z.infer<typeof runnerSchema>
  | z.infer<typeof survivalSchema>;
export function planTool(
  rule: Interaction,
  submit: (spec: GameSpec, plan: Plan) => AgentToolResult,
  imageId?: string,
  request = '',
): Tool {
  const wanted = requested(rule, request);
  function design(data: Draft) {
    const adjusted = requireFields(data, wanted, Object.keys(data));
    if ('points' in data && wanted.hits && data.points.length !== wanted.hits)
      return bad('target_count', '请按要求安排 ' + wanted.hits + ' 个目标位置。');
    if ('points' in data && wanted.firstAtCenter) {
      const x = data.viewport.width / 2,
        y = data.viewport.height / 2;
      const gap = Math.min(data.viewport.width, data.viewport.height) * minTargetGap;
      // Keep an existing center target and move the displaced target to its old slot.
      const existing = data.points.findIndex((p) => Math.hypot(p.x - x, p.y - y) < gap);
      if (existing > 0) data.points[existing] = data.points[0];
      data.points[0] = { x, y };
    }
    if (
      ('points' in data && (data.penalty > 10 || data.duration < 3 || data.duration > 600)) ||
      ('goal' in data && (data.goal < 1 || data.goal > 100)) ||
      ('lives' in data && (data.lives < 1 || data.lives > 20)) ||
      ('duration' in data && (data.duration > 600 || data.duration < ('start' in data ? 0 : 3))) ||
      ('rounds' in data && (data.rounds < 1 || data.rounds > 18)) ||
      ('moves' in data && (data.moves < 1 || data.moves > 60)) ||
      (rule === 'shooter' && typeof wanted.rate === 'number' && (wanted.rate < 2 || wanted.rate > 15))
    )
      return bad('rule_range', '要求超出当前规则的范围，请使用自定义玩法保留原要求。');
    const vertical = wanted.orientation === 'portrait';
    if (
      wanted.orientation &&
      (vertical ? data.viewport.width >= data.viewport.height : data.viewport.height >= data.viewport.width)
    )
      return bad('orientation', vertical ? '请提供竖版画布和匹配的布局。' : '请提供横版画布和匹配的布局。');
    const { title, summary, artDirection, viewport, ...values } = data;
    const settings: Record<string, unknown> = values;
    if (wanted.look) settings.look = wanted.look;
    if (rule === 'shooter' && wanted.rate) settings.rate = wanted.rate;
    const { width, height } = viewport,
      u = Math.min(width, height);
    const outside = ({ x, y }: z.infer<typeof point>) =>
      x < u * 0.057 || x > width - u * 0.057 || y < height * 0.14 || y > height * 0.915;
    const testActions: TestAction[] = [];
    let keys: string[] = [],
      winCondition,
      loseCondition,
      genre,
      keyboardHint = '',
      hint;
    if ('prize' in data && 'hazard' in data) {
      const distinct = {
        player:
          rule === 'runner' || rule === 'board' ? ['bunny', 'fighter', 'submarine'] : ['fighter', 'submarine', 'bunny'],
        prize: ['gem', 'star', 'coin'],
        hazard: ['asteroid', 'drone', 'jellyfish'],
      };
      for (const key of ['player', 'hazard', 'prize'] as const) {
        const used = Object.keys(distinct)
          .filter((k) => k !== key)
          .map((k) => settings[k]);
        if (wanted[key] === undefined && used.includes(settings[key])) {
          settings[key] = distinct[key].find((name) => !used.includes(name));
          adjusted.push(key);
        }
      }
      if (new Set([settings.player, settings.prize, settings.hazard]).size < 3)
        return bad('ambiguous_actor', '主角、收集物和障碍物需要清晰区分。');
    }
    if ('ballSpeed' in data) {
      if (!bricksSchema.safeParse(data).success) return bad('brick_layout', '砖块应为 1 至 7 排、每排 2 至 12 块。');
      genre = '弹球消砖';
      winCondition = '清空 ' + data.rowsCount + ' 排共 ' + data.rowsCount * data.columns + ' 块砖';
      loseCondition = '漏接 ' + data.lives + ' 次';
      keys = ['ArrowLeft', 'ArrowRight', 'a', 'd', ' '];
      keyboardHint = '空格发球，左右键移动挡板';
      hint = '点击发球，拖动挡板接球';
      testActions.push({ kind: 'key_press', key: 'Space' }, { kind: 'wait', durationMs: 1080 });
    } else if ('targetScore' in data) {
      if (!popSchema.safeParse(data).success || data.targetScore > data.duration * 3 * data.pointsPerHit)
        return bad('pop_score', '请平衡目标总分、命中得分和时限。');
      genre = '限时点选';
      winCondition = '得到 ' + data.targetScore + ' 分';
      loseCondition = data.duration + ' 秒内未达目标';
      hint = '点中冒出的目标，每次 +' + data.pointsPerHit + ' 分';
      testActions.push(
        { kind: 'pointer_click', x: width / 2, y: height * 0.53 },
        data.pointsPerHit >= data.targetScore
          ? { kind: 'expect_game_over', outcome: 'win' }
          : { kind: 'expect_score', minimum: data.pointsPerHit },
      );
    } else if ('points' in data) {
      if (
        data.points.some(outside) ||
        data.points.some((a, i) =>
          data.points.some((b, j) => j < i && Math.hypot(a.x - b.x, a.y - b.y) < u * minTargetGap),
        )
      ) {
        return bad('target_layout', '请在画布中间 15% 至 90% 高度安排目标，中心间距至少为短边的 12%。');
      }
      for (const p of data.points.slice(0, 11)) testActions.push({ kind: 'pointer_click', ...p });
      if (data.points.length <= 11) testActions.push({ kind: 'expect_game_over', outcome: 'win' });
      genre = '点击';
      winCondition = '激活全部 ' + data.points.length + ' 个目标';
      loseCondition = data.duration + ' 秒内未完成';
      hint = targetLabels[data.order];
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
      keyboardHint = '按数字键复现闪光顺序';
      hint = '按闪光顺序点击符号';
      keys = points.map((_, i) => String(i + 1));
    } else if ('connect' in data) {
      const { size, connect, diagonals, firstMark, secondMark } = data;
      if (connect > size || firstMark === secondMark)
        return bad('alignment_layout', '双方棋子须不同，连线长度须在棋盘边长以内。');
      const unit = Math.min(width * 0.88, height * 0.7) / size;
      // Alternate in adjacent rows. The first player completes a line in 2K-1 legal moves.
      for (let i = 0; i < connect * 2 - 1; i++) {
        testActions.push({
          kind: 'pointer_click',
          x: width / 2 + (Math.floor(i / 2) + 0.5 - size / 2) * unit,
          y: height * 0.53 + ((i % 2) + 0.5 - size / 2) * unit,
        });
      }
      testActions.push({ kind: 'expect_game_over', outcome: 'win' });
      genre = '双人连线';
      winCondition = '先在' + (diagonals ? '横、竖或斜线' : '横线或竖线') + '连成 ' + connect + ' 子';
      loseCondition = '对方先连线。棋盘下满仍未连线则平局';
      keyboardHint = '方向键移动，空格落子';
      hint = '双方轮流点空格落子';
      keys = [...directions, ' ', 'Enter'];
    } else if ('firstTurn' in data) {
      if (data.goal > data.columns * data.rowsCount - 3)
        return bad('trail_capacity', '请增大场地，给所有食物和初始身体留出空间。');
      genre = '长尾收集';
      winCondition = '吃到 ' + data.goal + ' 个食物';
      loseCondition = '撞墙或撞到自身';
      keyboardHint = '方向键转向';
      hint = '滑动转向';
      keys = directions;
      testActions.push({ kind: 'key_press', key: data.firstTurn }, { kind: 'wait', durationMs: 2 * data.stepMs + 45 });
    } else if ('rows' in data) {
      // A short line in an otherwise valid map is empty at the right edge.
      // Check the resulting rectangle with the same reachability rules.
      const widthInCells = Math.max(...data.rows.map((r) => r.length));
      const rows = data.rows.map((r) => r.padEnd(widthInCells, '.'));
      const map = layout(rows, data.goal, data.opening);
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
      keyboardHint = '方向键移动';
      hint = '点击相邻格移动';
      keys = directions;
    } else if ('enemy' in data) {
      if (!enoughShots({ ...settings, viewport })) return bad('shot_budget', shotBudgetHint + '也可加大敌机出现间隔。');
      if (data.player === data.enemy) {
        if (wanted.enemy && wanted.player) return bad('ambiguous_actor', '请区分主角与敌机。');
        const key = wanted.enemy ? 'player' : 'enemy';
        settings[key] = data.player === 'drone' ? 'fighter' : 'drone';
        adjusted.push(key);
      }
      genre = '街机射击';
      winCondition = '击毁 ' + data.goal + ' 个敌人';
      loseCondition = '漏掉 ' + data.lives + ' 个敌人';
      keyboardHint = '左右键移动，空格射击';
      hint = '按住并拖动射击';
      keys = ['ArrowLeft', 'ArrowRight', 'a', 'd', ' '];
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
      keyboardHint = '空格跳跃';
      hint = '点击跳跃';
      keys = [' '];
      testActions.push({ kind: 'key_press', key: 'Space' }, { kind: 'wait', durationMs: 700 });
    } else if ('cadence' in data) {
      genre = '生存';
      winCondition = '坚持 ' + data.duration + ' 秒';
      loseCondition = '耗尽 ' + data.lives + ' 点生命';
      keyboardHint = '方向键移动';
      hint = '按住拖动，躲避并收集物品';
      keys = directions;
      testActions.push({ kind: 'key_hold', key: 'ArrowRight', durationMs: 460 });
    } else {
      const gap = Math.hypot(data.first.x - data.start.x, data.first.y - data.start.y);
      if (outside(data.start) || outside(data.first) || gap < 0.09 * u || gap > data.speed * 1.4) {
        return bad('spawn_layout', '初始位置和第一件物品要在场内，相距至少短边的 9%，用当前速度能在 1.4 秒内抵达。');
      }
      if (data.duration && !timedRoute(data))
        return bad('route_timeout', '实走完整收集路线未能通关。请保留用户明确的目标和时限，调整移动速度、画布或起点。');
      genre = '移动收集';
      winCondition = '收集 ' + data.goal + ' 个物品';
      loseCondition = '耗尽 ' + data.lives + ' 点生命' + (data.duration ? ' 或超过 ' + data.duration + ' 秒' : '');
      keyboardHint = '方向键移动';
      hint = '点击目的地或拖动转向';
      keys = directions;
      testActions.push(
        { kind: 'pointer_click', ...data.first },
        { kind: 'wait', durationMs: Math.ceil((gap / data.speed) * 1000) + 150 },
      );
    }
    if (!testActions.some((a) => a.kind === 'expect_game_over')) testActions.push({ kind: 'expect_score', minimum: 1 });
    const resolvedSummary =
      'points' in data && adjusted.includes('order')
        ? hint + '，' + data.duration + ' 秒内激活全部 ' + data.points.length + ' 个目标获胜。'
        : summary;
    const candidate = gameSpecSchema.safeParse({
      title,
      summary: resolvedSummary,
      artDirection,
      viewport,
      genre,
      objective: winCondition,
      gameplayLoop: resolvedSummary,
      winCondition,
      loseCondition,
      controls: [...(keys.length ? [{ kind: 'keyboard', keys, hint: keyboardHint }] : []), { kind: 'pointer', hint }],
      palette: ['#142645', '#77f8df', '#ffcc54', '#ff6077'],
      assetBindings:
        imageId && rule === 'targets' ? [{ assetId: imageId, targetPath: 'assets/target.png', usage: '点击目标' }] : [],
      testActions,
    });
    if (!candidate.success || !gameplayTestSchema.safeParse(testActions).success)
      return bad('layout_invalid', '请检查画布尺寸、位置和可达性。');
    return submit(candidate.data, { rule, settings, ...(request ? { wanted, adjusted } : {}) });
  }
  const description =
    'Design the playable level and original theme. Honor all requested numbers, layout, order and controls. The studio derives normal browser inputs from these positions and rules before artwork is built.';
  switch (rule) {
    case 'bricks':
      return tool('plan_bricks', description, bricksSchema, design);
    case 'pop':
      return tool('plan_pop', description, popSchema, design);
    case 'targets':
      if (imageId)
        return tool(
          'plan_targets',
          description,
          imageTargetSchema,
          ({ requiredHits, positions, display, ...level }) => {
            if (positions.length !== requiredHits)
              return bad('target_count', '每次命中都要有一个中心坐标，请为全部 ' + requiredHits + ' 次命中提供位置。');
            const order = display === 'move_after_hit' ? 'relay' : display === 'show_all_in_order' ? 'sequence' : 'any';
            return design({ ...level, object: 'uploaded', points: positions, order });
          },
        );
      return tool('plan_targets', description, targetSchema, design);
    case 'memory':
      return tool('plan_memory', description, memorySchema, design);
    case 'board':
      return tool('plan_board', description, boardSchema, design);
    case 'alignment':
      return tool('plan_alignment', description, alignmentSchema, design);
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
