import { z } from 'zod';

export const looks = {
  classic: '原画',
  pixel: '像素',
  candy: '糖果',
  neon: '霓虹',
  ink: '水墨',
  facets: '低多边形',
} as const;
export const worlds = {
  harbor: '星港',
  cosmos: '太空',
  meadow: '牧场',
  reef: '深海',
  sky: '云海',
  city: '都市',
  dunes: '沙丘',
  plain: '暮色',
  pond: '荷塘',
  valley: '月谷',
} as const;
export const regions = { canyon: '赤砂峡谷', glacier: '极地雪谷', nocturne: '夜色基地' } as const;
export const actors = {
  fighter: '飞船',
  submarine: '潜艇',
  bunny: '小兔',
  drone: '无人机',
  star: '星星',
  gem: '水晶',
  pearl: '珍珠',
  frog: '青蛙',
  cat: '小猫',
  rocket: '火箭',
  fox: '狐狸',
  fish: '小鱼',
  heart: '爱心',
  coin: '金币',
  lantern: '花灯',
  beacon: '灯塔',
  asteroid: '陨石',
  carrot: '胡萝卜',
  planet: '星球',
  jellyfish: '水母',
  cloud: '云朵',
  apple: '苹果',
} as const;
export const levelTypes = {
  targets: '点选挑战',
  memory: '闪光记忆',
  board: '格子寻物',
  trail: '长尾收集',
  shooter: '街机射击',
  collector: '自由收集',
  runner: '跳跃闯关',
  lights: '翻灯解谜',
  survival: '限时生存',
  alignment: '双人连线',
  arena: '3D 射击',
  bricks: '弹球消砖',
  pop: '限时点选',
} as const;

const number = (low: number, high: number) => z.int().min(low).max(high);
export const openingTitle = z
  .string()
  .min(1)
  .max(24)
  .regex(/^[^\p{Cc}\p{Cs}\u2028\u2029]+$/u)
  .refine((s) => s.trim() === s, '请去掉标题首尾的空格');
export const dialSchema = z
  .strictObject({
    title: openingTitle,
    look: z.enum(looksKeys(looks)),
    world: z.enum(looksKeys(worlds)),
    region: z.enum(looksKeys(regions)),
    goal: number(1, 100),
    lives: number(1, 20),
    duration: number(3, 600),
    speed: number(40, 650),
    waves: number(1, 5),
    squad: number(0, 6),
    armor: number(50, 200),
    rate: number(2, 15),
    player: z.enum(looksKeys(actors)),
    enemy: z.enum(looksKeys(actors)),
    prize: z.enum(looksKeys(actors)),
    hazard: z.enum(looksKeys(actors)),
    object: z.enum(looksKeys(actors)),
    penalty: number(0, 10),
    difficulty: z.enum(['relaxed', 'normal', 'hard']),
    ballSpeed: number(55, 135),
    paddle: number(12, 38),
    appearMs: number(420, 2400),
    pointsPerHit: number(1, 50),
    missCost: number(0, 50),
    targetScore: number(1, 500),
    beatMs: number(360, 800),
    troops: z.enum(['mixed', 'drones', 'walkers']),
  })
  .partial();
function looksKeys<T extends Record<string, string>>(value: T) {
  return Object.keys(value) as [keyof T & string, ...(keyof T & string)[]];
}
export type DialValues = z.infer<typeof dialSchema>;
export type DialKey = keyof DialValues;
export type LevelType = keyof typeof levelTypes;
export interface Workshop {
  kind: LevelType;
  values: DialValues;
}
export interface RequirementCheck {
  label: string;
  detail: string;
  state: 'matched' | 'adjusted' | 'review';
}
export type SourceLink = { gameId: string; versionId: string; title: string; author: string };
export type StudioAction =
  | { mode: 'remix'; sourceId: string; sourceVersionId: string }
  | { mode: 'tune'; changes: DialValues };
export const studioActionSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('remix'), sourceId: z.uuid(), sourceVersionId: z.uuid() }),
  z.strictObject({
    mode: z.literal('tune'),
    changes: dialSchema.refine((data) => Object.keys(data).length > 0, '请选择要保存的修改'),
  }),
]);

export type Dial = { label: string; key: DialKey } & (
  | { choices: Readonly<Record<string, string>> }
  | { text: true }
  | { min: number; max: number; unit: string; step: number }
);
const range = (key: DialKey, label: string, min: number, max: number, unit: string, step = 1): Dial => ({
  key,
  label,
  min,
  max,
  unit,
  step,
});
const choice = (key: DialKey, label: string, choices: Readonly<Record<string, string>>): Dial => ({
  key,
  label,
  choices,
});
const title: Dial = { key: 'title', label: '开场标题', text: true };
const visual = [choice('look', '画风', looks), choice('world', '场景', worlds)];
const time = range('duration', '限时', 3, 600, '秒');
const count = range('goal', '目标', 1, 100, '个');
const lives = range('lives', '容错', 1, 20, '次');
const rate = range('rate', '射速', 2, 15, '发 / 秒');
const player = choice('player', '主角', actors);
const prize = choice('prize', '收集物', actors);
const hazard = choice('hazard', '障碍物', actors);
const object = choice('object', '目标图案', actors);
const fields: Record<LevelType, Dial[]> = {
  arena: [
    choice('region', '战场', regions),
    choice('troops', '敌方阵容', { mixed: '混编', drones: '无人机', walkers: '步行机甲' }),
    choice('difficulty', '难度', { relaxed: '轻松', normal: '标准', hard: '硬核' }),
    range('waves', '进攻波数', 1, 5, '波'),
    choice('squad', '每波敌人', { 0: '原编队', 1: '1 台', 2: '2 台', 3: '3 台', 4: '4 台', 5: '5 台', 6: '6 台' }),
    rate,
    range('armor', '初始装甲', 50, 200, '点'),
  ],
  shooter: [
    count,
    lives,
    rate,
    range('speed', '敌机速度', 40, 650, '像素 / 秒'),
    player,
    choice('enemy', '敌机', actors),
  ],
  targets: [object, time, range('penalty', '点错扣时', 0, 10, '秒')],
  runner: [count, lives, player, prize, hazard],
  survival: [time, lives, player, prize, hazard],
  collector: [count, lives, time, player, prize, hazard],
  board: [player, prize, hazard],
  trail: [prize],
  lights: [object],
  memory: [range('beatMs', '闪光节拍', 360, 800, '毫秒')],
  alignment: [],
  bricks: [range('ballSpeed', '球速', 55, 135, '%'), range('paddle', '挡板宽度', 12, 38, '%'), lives],
  pop: [
    object,
    range('targetScore', '目标分数', 1, 500, '分'),
    time,
    range('pointsPerHit', '每次击中', 1, 50, '分'),
    range('missCost', '点空扣分', 0, 50, '分'),
    range('appearMs', '停留时间', 420, 2400, '毫秒', 10),
  ],
};
export function controlsFor(workshop: Workshop) {
  const { kind, values } = workshop;
  return [title, ...fields[kind], ...(kind === 'arena' ? [] : visual)].filter((c) => values[c.key] !== undefined);
}
export function dialLabel(key: DialKey, value: string | number) {
  const field = [...Object.values(fields).flat(), ...visual].find((f) => f.key === key);
  if (!field || 'text' in field) return String(value);
  return 'choices' in field ? (field.choices[value] ?? String(value)) : String(value) + ' ' + field.unit;
}
export function validChanges(base: Workshop, patch: DialValues) {
  if (!dialSchema.safeParse(patch).success) return false;
  const allowed = controlsFor(base);
  const next = { ...base.values, ...patch };
  const icons = [next.player, next.enemy, next.prize, next.hazard].filter(Boolean);
  if (new Set(icons).size !== icons.length) return false;
  return Object.entries(patch).every(([key, v]) =>
    allowed.some(
      (f) =>
        f.key === key &&
        ('text' in f
          ? typeof v === 'string'
          : 'choices' in f
            ? Object.hasOwn(f.choices, String(v))
            : typeof v === 'number' && v >= f.min && v <= f.max),
    ),
  );
}
