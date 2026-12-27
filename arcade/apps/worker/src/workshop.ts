import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import {
  controlsFor,
  dialLabel,
  dialSchema,
  gameSpecSchema,
  levelTypes,
  looks,
  openingTitle,
  regions,
  validChanges,
  worlds,
} from '@arcadeforge/contracts';
import type {
  DialKey,
  DialValues,
  GameManifest,
  GameSpec,
  LevelType,
  RequirementCheck,
  Workshop,
} from '@arcadeforge/contracts';
import { WorkError } from './model.js';
import { collectorSchema, enoughShots, shotBudgetHint, timedRoute } from './studio-plan.js';
import { checklist, requested, requireFields } from './intent.js';
import { bad, ok, tool } from './tools.js';

type Files = Map<string, Buffer>;
type Values = Record<string, unknown>;
type Source = { source: string; offset: number; length: number; settings: Values; workshop: Workshop };
export interface LevelInfo {
  workshop?: Workshop;
  requirements: RequirementCheck[];
}
const marker = '  const settings = ';
const endMarker = ';\n  const tuned = { ...settings, ...sdk.tuning };';

// Only inspect the generated JSON block. Game modules run exclusively in the browser sandbox.
export function readLevel(files: ReadonlyMap<string, Buffer>): Source | undefined {
  const source = files.get('game.js')?.toString('utf8');
  if (!source) return;
  const prefix = 'export function createGame(sdk) {\n' + marker;
  const at = source.indexOf(prefix);
  if (at < 0 || source.lastIndexOf(prefix) !== at) return;
  const offset = at + prefix.length;
  const end = source.indexOf(endMarker, offset);
  if (end < 0 || end - offset > 24000) return;
  let settings: Values;
  try {
    settings = JSON.parse(source.slice(offset, end));
  } catch {
    return;
  }
  if (!settings || typeof settings.kind !== 'string' || !Object.hasOwn(levelTypes, settings.kind)) return;
  const kind = settings.kind as LevelType;
  if (kind === 'arena') {
    if (!files.has('src/combat.js') || !source.includes('world(tuned.region)')) return;
  } else if (
    !files.has('src/rules.js') ||
    !source.includes('const play = ' + kind + '(kit, tuned);') ||
    !source.includes('import { ' + kind + " } from './src/rules.js';")
  )
    return;
  const selected: Values = {};
  for (const key of Object.keys(dialSchema.shape)) {
    const value = settings[key];
    if (
      value === undefined ||
      (key === 'title' && !openingTitle.safeParse(value).success) ||
      (key === 'duration' && value === 0) ||
      (key === 'object' && value === 'uploaded') ||
      (key === 'hazard' && value === 'pit') ||
      (key === 'difficulty' && kind !== 'arena')
    )
      continue;
    selected[key] = value;
  }
  const allowed = dialSchema.safeParse(selected);
  if (!allowed.success) return;
  const workshop: Workshop = { kind, values: allowed.data };
  workshop.values = Object.fromEntries(controlsFor(workshop).map((c) => [c.key, workshop.values[c.key]]));
  if (!controlsFor(workshop).length || !validChanges(workshop, {})) return;
  return { source, offset, length: end - offset, settings, workshop };
}

export function describeLevel(
  files: ReadonlyMap<string, Buffer>,
  adjusted: string[] = [],
  wanted: Values = {},
): LevelInfo {
  const inspected = readLevel(files);
  if (!inspected) return { requirements: [{ label: '自定义游戏', detail: '请试玩核对角色与规则', state: 'review' }] };
  const { settings, workshop } = inspected;
  return { workshop, requirements: checklist(workshop.kind, settings, adjusted, wanted) };
}

function replaceSettings(files: Files, block: Source, values: Values) {
  const { source, offset, length } = block;
  files.set(
    'game.js',
    Buffer.from(source.slice(0, offset) + JSON.stringify(values, null, 2) + source.slice(offset + length)),
  );
}

const arenaSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .describe('Original short mission title, preferably 4 to 8 Chinese characters'),
  region: z.enum(['canyon', 'nocturne', 'glacier']).describe('canyon 沙漠, nocturne 霓虹夜城, glacier 雪谷'),
  troops: z.enum(['mixed', 'drones', 'walkers']).describe('mixed 混编, drones 无人机, walkers 步行机甲'),
  difficulty: z.enum(['relaxed', 'normal', 'hard']),
  waves: z.int().min(1).max(5),
  squad: z.int().min(0).max(6).describe('Enemies per wave, 1 to 6. Use 0 for 4,5,5 default campaign.'),
  armor: z.int().min(50).max(200).describe('Initial armor. Default 100.'),
  rate: z.int().min(2).max(15).describe('Rifle rounds per second. Default 9.'),
});
export type Mission = z.infer<typeof arenaSchema>;
export function fitsArena(message: string) {
  const fields = requested('arena', message);
  return fields.squad !== 0 && arenaSchema.partial().safeParse(fields).success;
}
export function missionTool(message: string, submit: (mission: Mission, adjusted: string[]) => void) {
  const wanted = requested('arena', message);
  return tool(
    'plan_arena',
    'Design one 3D arena mission. Match the requested title, environment, opponent type, number of waves and squad size. Balance health and fire rate for the requested difficulty.',
    arenaSchema,
    (mission) => {
      const adjusted = requireFields(mission, wanted, Object.keys(mission));
      if (!arenaSchema.safeParse(mission).success)
        return bad(
          'invalid_campaign',
          '请使用 1 至 5 波、每波 1 至 6 台或默认编队、装甲 50 至 200、射速每秒 2 至 15 发。',
        );
      submit(mission, adjusted);
      return ok('战场与敌方编队已确定');
    },
  );
}
const arenaRoot = new URL('../../../examples/red-dune/', import.meta.url);
const modules = [
  'game.js',
  'src/arena.js',
  'src/geometry.js',
  'src/combat.js',
  'src/hud.js',
  'src/renderer.js',
  'src/models.js',
  'src/controls.js',
];
let cached: Promise<[string, Buffer][]> | undefined;
async function loadArena() {
  cached ??= Promise.all(
    modules.map(async (path): Promise<[string, Buffer]> => [path, await readFile(new URL(path, arenaRoot))]),
  ).catch((error) => {
    cached = undefined;
    throw error;
  });
  return new Map((await cached).map(([k, v]) => [k, Buffer.from(v)]));
}

function arenaSpec(input: Values): GameSpec {
  const { title, region, troops, waves, squad, difficulty, armor, rate } = arenaSchema.strip().parse(input);
  const total = squad ? squad * waves : 4 + 5 * (waves - 1);
  const summary =
    '在' +
    regions[region] +
    '中抵御 ' +
    waves +
    ' 波进攻，摧毁 ' +
    total +
    (troops === 'drones' ? ' 架' : ' 台') +
    dialLabel('troops', troops) +
    (troops === 'mixed' ? '敌机' : '') +
    '。初始装甲 ' +
    armor +
    ' 点，脉冲步枪每秒 ' +
    rate +
    ' 发。';
  const goal = '消灭 ' + waves + ' 波共 ' + total + ' 台敌机';
  return gameSpecSchema.parse({
    title,
    summary,
    genre: '第一人称射击',
    viewport: { width: 1280, height: 720 },
    gameplayLoop: '借助掩体闪避、瞄准核心、切换武器和拾取补给。' + dialLabel('difficulty', difficulty) + '难度。',
    objective: goal,
    winCondition: goal,
    loseCondition: '装甲降至零',
    artDirection: regions[region] + '中的低多边形前哨与机甲',
    palette:
      region === 'glacier'
        ? ['#345092', '#94bedd', '#e5fcff']
        : region === 'nocturne'
          ? ['#150d33', '#db378e', '#5be6ff']
          : ['#10243a', '#55f9ed', '#fbb552'],
    controls: [
      {
        kind: 'keyboard',
        keys: ['Enter', 'w', 'a', 's', 'd', 'q', 'r', 'p', ' ', 'ArrowLeft', 'ArrowRight'],
        hint: 'WASD 移动，Q 切枪，R 换弹，P 暂停',
      },
      { kind: 'pointer', hint: '按住目标射击，移到边缘转向。手机横屏用左侧摇杆移动' },
    ],
    assetBindings: [],
    testActions: [
      { kind: 'pointer_click', x: 640, y: 360 },
      { kind: 'expect_score', minimum: 10 },
    ],
  });
}

export async function buildArena(mission?: Mission) {
  const files = await loadArena();
  const block = readLevel(files);
  if (!block) throw new WorkError('template_missing', '战场数据暂时不可用，请稍后重试。');
  const data = { ...block.settings, ...mission };
  if (mission) replaceSettings(files, block, data);
  return { files, spec: arenaSpec(data) };
}

export function tune(files: Files, spec: GameSpec, changes: DialValues): GameSpec {
  const block = readLevel(files);
  if (
    !block ||
    !validChanges(block.workshop, changes) ||
    !Object.entries(changes).some(([k, v]) => block.settings[k] !== v)
  )
    throw new WorkError('invalid_dials', '请从当前版本选择有效调整，并保持主角、目标和障碍外观各不相同。');
  const { kind } = block.workshop;
  const data: Values = { ...block.settings, ...changes, retuned: true };
  let { winCondition, loseCondition } = spec;
  if (kind === 'arena') {
    const mission = arenaSpec(data);
    replaceSettings(files, block, data);
    return mission;
  }
  if (kind === 'collector' && data.duration) {
    const level = collectorSchema.strip().safeParse({
      ...spec,
      ...data,
      viewport: spec.viewport,
      summary: spec.summary.slice(0, 240),
      artDirection: spec.artDirection.slice(0, 280),
    });
    if (!level.success || !timedRoute(level.data))
      throw new WorkError('route_timeout', '按这组参数试走超时，请延长时限、减少目标数量或增加容错。');
  }
  if (kind === 'targets') loseCondition = data.duration + ' 秒内未完成';
  if (kind === 'memory') {
    spec = {
      ...spec,
      testActions: spec.testActions.map((a, i) =>
        !i && a.kind === 'wait' ? { ...a, durationMs: Number(data.beatMs) + 480 } : a,
      ),
    };
  }
  if (kind === 'bricks') loseCondition = '漏接 ' + data.lives + ' 次';
  if (kind === 'pop') {
    const target = Number(data.targetScore),
      hit = Number(data.pointsPerHit);
    if (target > Number(data.duration) * 3 * hit)
      throw new WorkError('pop_score', '需要每秒命中超过三次。请降低目标分数或延长挑战时间。');
    winCondition = '得到 ' + target + ' 分';
    loseCondition = data.duration + ' 秒内未达目标';
    spec = {
      ...spec,
      controls: spec.controls.map((c) =>
        c.kind === 'pointer' ? { ...c, hint: '点中冒出的目标，每次 +' + hit + ' 分' } : c,
      ),
      testActions: [
        spec.testActions[0],
        hit >= target ? { kind: 'expect_game_over', outcome: 'win' } : { kind: 'expect_score', minimum: hit },
      ],
    };
  }
  if (kind === 'shooter') {
    if (!enoughShots({ ...data, viewport: spec.viewport })) throw new WorkError('shot_budget', shotBudgetHint);
    winCondition = '击毁 ' + data.goal + ' 架敌机';
    loseCondition = '漏掉 ' + data.lives + ' 架敌机';
  }
  if (kind === 'survival') winCondition = '坚持 ' + data.duration + ' 秒';
  if (kind === 'runner' || kind === 'collector') winCondition = '收集 ' + data.goal + ' 个物品';
  if (kind === 'runner') loseCondition = '撞到障碍 ' + data.lives + ' 次';
  if (kind === 'survival' || kind === 'collector')
    loseCondition =
      '耗尽 ' +
      data.lives +
      ' 点生命' +
      (kind === 'collector' && data.duration ? '或超过 ' + data.duration + ' 秒' : '');
  const artDirection =
    looks[data.look as keyof typeof looks] + '风格，' + worlds[data.world as keyof typeof worlds] + '场景';
  const actors = ['player', 'prize', 'hazard', 'enemy', 'object'].flatMap((k) =>
    typeof data[k] === 'string' && data[k] !== 'pit' && data[k] !== 'uploaded'
      ? [dialLabel(k as DialKey, String(data[k]))]
      : [],
  );
  const summary =
    artDirection +
    (actors.length ? ' · ' + actors.join(' / ') : '') +
    '。' +
    winCondition +
    '获胜，' +
    loseCondition +
    '。';
  const next = gameSpecSchema.parse({
    ...spec,
    title: changes.title ?? spec.title,
    winCondition,
    loseCondition,
    summary,
    gameplayLoop: summary,
    objective: winCondition,
    artDirection,
  });
  replaceSettings(files, block, data);
  return next;
}

// Materialize a new spec from public fields. Only the executable controls and assertions
// travel with an authorized copy. The creator's prompts, usage notes and design text stay private.
export function copySpec(title: string, description: string, manifest: GameManifest, actions: unknown): GameSpec {
  return gameSpecSchema.parse({
    title: title.slice(0, 92).replace(/[\ud800-\udbff]$/u, '') + ' · 我的版本',
    summary: description,
    objective: description,
    gameplayLoop: description,
    genre: '改编作品',
    viewport: manifest.viewport,
    controls: manifest.controls,
    winCondition: '按游戏内目标完成挑战',
    loseCondition: '以游戏内规则为准',
    artDirection: '沿用原作的公开画面',
    palette: ['#15223b'],
    testActions: actions,
    assetBindings: manifest.assets.map((asset) => ({ assetId: asset.id, targetPath: asset.path, usage: '游戏内贴图' })),
  });
}
