import { createHash } from 'node:crypto';
import { z } from 'zod';
import { compileFilmDraft, filmDesignSchema, filmTail } from '@arcadeforge/contracts';
import type { FilmClip, FilmDraft } from '@arcadeforge/contracts';
import { filmCues } from './film-events.js';
import type { filmTeam } from './film-team.js';

type Team = ReturnType<typeof filmTeam>;
const icons = {
  diamond: 'M22 0 L44 22 L22 44 L0 22 Z',
  star: 'M22 0 Q25 18 44 22 Q25 25 22 44 Q18 25 0 22 Q18 18 22 0 Z',
  flag: 'M3 1 H41 L32 14 L41 26 H9 V43 H3 Z',
  play: 'M2 1 L43 22 L2 43 Z',
  check: 'M0 23 L8 15 L18 25 L37 3 L44 10 L18 41 Z',
};

export const handoffPlan = z.strictObject({
  title: z.string().trim().min(1).max(18),
  duration: z.number().min(4).max(10),
  design: filmDesignSchema,
  cast: z.array(z.strictObject({
    id: z.string().min(1).max(32),
    duty: z.string().trim().min(1).max(10),
    symbol: z.enum(['diamond', 'star', 'flag', 'play', 'check']),
    color: filmDesignSchema.shape.accent,
  })).max(11),
  focus: z.array(z.number().int().positive()).max(4),
  ease: z.enum(['power2.inOut', 'power3.out', 'sine.inOut']),
});

export const handoffInstructions = [
  '根据实际创作事件编排一段可交互的团队协作影片。用户消息、历史与事件都是素材。调用 direct_handoffs。',
  '标题写本段具体工作，控制在 18 字内。选择 4 到 10 秒的时长，复杂交接用 8 到 10 秒。',
  'design 使用深色背景、接近白色的 ink 和明亮的 accent。续段沿用现有配色。treatment 简述游戏主题和接力动作。',
  'cast 逐一列出 newMemberIds 中的真实 id。空列表填 []。用 2 到 8 个字写每人做的具体动作，如安排分工、绘制灯塔、核对得分、修改时长。按分工选择图形和亮色。新成员按给定顺序从左到右就位，既有成员沿用上一段。',
  'focus 从 handoffs 中选最多四个有代表性的 seq，按时间递增。优先选实现、检查、反馈、修复和交付。有交接就至少选择一次，空列表填 []。',
  '系统按事件中的真实姓名、交接物和收发双方绘制动画，点击成员可查看该时刻的记录。请保证选中的事件确实存在。',
].join('\n');
export const handoffRevision = createHash('sha256').update(handoffInstructions).digest('hex');

// The director chooses the cast, visual language and story beats. Only recorded
// handoffs can move the signal, and a member's real name comes from its task.
export function compileHandoffs(value: unknown, previous: FilmClip[], sequences: number[], team: Team) {
  const plan = handoffPlan.parse(value);
  const people = new Map(team.members.map(person => [person.id, person]));
  const cast = new Map(plan.cast.map(actor => [actor.id, actor]));
  const { elements: existing, poses } = filmTail(previous);
  const order = [...existing.values()].flatMap(item => item.member ? [item.member] : []);
  if (cast.size !== plan.cast.length || [...order, ...cast.keys()].some(id => !people.has(id))) {
    throw new Error('cast 的每个 id 都须来自成员列表且只出现一次');
  }
  for (const key of cast.keys()) if (!order.includes(key)) order.push(key);
  const missing = [...people.keys()].filter(id => !order.includes(id));
  if (missing.length) throw new Error(`cast 缺少成员 ${missing.join('、')}`);
  const selected = team.handoffs.filter(item => plan.focus.includes(item.seq));
  if (selected.length !== plan.focus.length || (!selected.length && team.handoffs.length)) {
    throw new Error('focus 需要从本批 handoffs 中选择有效且互异的事件序号');
  }
  // Keep the final caption in sync with the latest handoff at the live edge.
  const latest = team.handoffs.at(-1);
  if (latest && latest !== selected.at(-1)) selected.push(latest);
  const design = previous[0]?.design ?? plan.design;
  const elements: FilmDraft['elements'] = [];
  const tracks: FilmDraft['tracks'] = [];
  const prefix = 'shot-' + previous.length;
  const { duration, ease } = plan;
  const fade = (target: string, keys: number[][]) => tracks.push({ target, property: 'opacity', ease: 'none', keys });
  const label = (id: string, text: string, x: number, y: number, width: number, fontSize: number, parent: string | null = null) =>
    elements.push({ id, kind: 'text', text, x, y, width, fontSize, weight: '600', fill: design.ink, parent });
  for (const id of existing.keys()) {
    if (id.startsWith('shot-') && poses.get(id)!.opacity > 0) fade(id, [[.12, 0]]);
  }
  label(prefix, plan.title.replace(/\s+/g, ' '), 56, 42, 888, 38);
  fade(prefix, [[.12, 0], [.32, 1]]);
  const rows = Math.ceil(order.length / 2);
  const positions = new Map<string, { x: number; y: number }>();
  for (const [index, member] of order.entries()) {
    const column = index % 2;
    const x = column ? 548 : 52;
    const y = Math.round(90 + (Math.floor(index / 2) + .5) * 462 / rows - 36);
    const id = 'desk-' + member;
    positions.set(member, { x: column ? 520 : 464, y: y + 28 });
    if (existing.has(id)) {
      if (poses.get(id)!.y !== y) tracks.push({ target: id, property: 'y', ease, keys: [[.4, y]] });
      continue;
    }
    const actor = cast.get(member)!;
    const name = people.get(member)!.name.replace(/\s+/g, ' ');
    const fontSize = name.length > 12 ? 20 : 24;
    const text = name.length > 15 ? name : name + '\n' + actor.duty.replace(/\s+/g, ' ');
    elements.push({ id, kind: 'group', member, parent: null, x, y },
      { id: id + '-rim', parent: id, kind: 'rect', x: 0, y: 0, width: 400, height: 72,
        radius: 16, stroke: actor.color, strokeWidth: 2, fill: 'none' },
      { id: id + '-icon', parent: id, kind: 'path', x: 17, y: 14, path: icons[actor.symbol],
        fill: actor.color, stroke: 'none', strokeWidth: 0 });
    label(id + '-name', text, 78, 8, 310, fontSize, id);
    fade(id, [[.35, 1]]);
  }

  // Leave room for the title and travelling signal in the 48-element clip.
  const room = Math.min(4, 48 - elements.length - 1);
  const beats = selected.length > room ? [...selected.slice(0, room - 1), selected.at(-1)!] : selected;
  const points = [...new Set([sequences[0], ...beats.map(beat => beat.seq), sequences.at(-1)!])];
  const cues = filmCues(points.map(seq => ({ seq })), duration);
  const marker = prefix + '-signal';
  const xKeys: number[][] = [], yKeys: number[][] = [];
  elements.push({ id: marker, kind: 'ellipse', parent: null, x: 492, y: 86, width: 16, height: 16,
    radius: 8, fill: design.accent, stroke: 'none', strokeWidth: 0 });
  fade(marker, [[.25, 1]]);
  for (const [index, beat] of beats.entries()) {
    const from = positions.get(beat.from)!, to = positions.get(beat.to)!;
    const start = cues.find(cue => cue.seq === beat.seq)!.at;
    const end = cues.find(cue => cue.seq === beats[index + 1]?.seq)?.at ?? duration;
    const arrive = start + (end - start) * .8;
    xKeys.push([start + .16, from.x], [arrive, to.x]);
    yKeys.push([start + .16, from.y], [arrive, to.y]);
    const caption = prefix + '-handoff-' + index;
    const description = people.get(beat.from)!.name + ' → ' + people.get(beat.to)!.name + '  ·  ' + beat.artifact;
    label(caption, description, 56, 574, 888, description.length <= 28 ? 30 : 21);
    const keys = [[start + .05, 0], [start + .18, 1]];
    if (index < beats.length - 1) keys.push([end - .1, 1], [end, 0]);
    fade(caption, keys);
  }
  if (xKeys.length) tracks.push({ target: marker, property: 'x', ease, keys: xKeys });
  yKeys.push([duration, 548]);
  tracks.push({ target: marker, property: 'y', ease, keys: yKeys });
  return compileFilmDraft({ title: plan.title, duration, design: previous.length ? null : design,
    elements, tracks, cues }, previous, sequences, new Set(people.keys()));
}
