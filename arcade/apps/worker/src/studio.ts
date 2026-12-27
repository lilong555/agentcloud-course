import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { hasGameplayAssertion, limits } from '@arcadeforge/contracts';
import type { AgentToolResult, GameSpec } from '@arcadeforge/contracts';
import { validateEditable } from '@arcadeforge/runtime';
import { bad, tool } from './tools.js';
import type { Material } from './tools.js';
import type { Interaction, Plan } from './studio-plan.js';

const block = z.string().trim().min(1).max(limits.codeBytes);
const common = {
  world: z.enum(['harbor', 'cosmos', 'meadow', 'reef', 'city', 'dunes', 'sky', 'plain', 'pond', 'valley']),
  hint: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .describe('Short player instruction with controls and objective in the creator language.'),
};
const sceneSchema = z.strictObject({
  ...common,
  setup: block.describe(
    'JS declarations, helpers and initialization. W, H, ctx and art functions already exist. Initialize every actor HERE before draw(0). Use the agreed opening exactly.',
  ),
  update: block.describe(
    'Body of update(dt,input). dt is ALREADY in seconds and capped at 0.05. Never redeclare dt or input. Read player input and apply real rules, setScore, setStatus and end.',
  ),
  draw: block.describe('Body of draw(t) in JS. Draw actors and feedback with ctx and art helpers.'),
});
const library = new URL('../../../examples/studio/', import.meta.url);
const indent = (block: string, n: number) =>
  block
    .split('\n')
    .map((line) => ' '.repeat(n) + line)
    .join('\n');
const details = z.strictObject({
  ...common,
  detail: z
    .string()
    .trim()
    .max(3000)
    .describe(
      'Optional short JS draw body, over the built-in landscape and behind actors. Add unique requested decorations only.',
    ),
});
const motifs = z.enum([
  'sailboat',
  'windmill',
  'rain',
  'orbits',
  'shootingStars',
  'bamboo',
  'koi',
  'aurora',
  'fence',
  'mist',
  'fireflies',
  'moon',
  'waves',
  'balloons',
]);
const direction = z.strictObject({
  ...common,
  motifs: z.array(motifs).max(3).describe('Pick up to three details matching requested scenery. Avoid visual clutter.'),
  tint: z.enum(['dawn', 'day', 'dusk', 'night', 'natural']),
  detail: z
    .string()
    .max(900)
    .describe(
      'Leave empty for built-in details. Only for a missing, explicitly requested feature, supply a tiny JS drawing.',
    ),
});

// The worker only builds source strings. The normal static and browser gates run before delivery.
function sceneSource(spec: GameSpec, data: z.infer<typeof sceneSchema>, plan?: Plan) {
  const rule = plan?.rule;
  const opts = JSON.stringify({
    title: spec.title,
    world: data.world,
    hint: data.hint,
    targetId: spec.assetBindings[0]?.assetId,
  });
  const extra = rule ? `import { ${rule} } from './src/rules.js';\n` : '';
  const start = plan
    ? `  const settings = ${JSON.stringify(
        {
          ...plan.settings,
          kind: rule,
          world: data.world,
          artWorld: data.world,
          look: plan.settings.look ?? 'classic',
          ...(rule === 'shooter' ? { rate: plan.settings.rate ?? 7 } : {}),
          hint: data.hint,
          title: spec.title,
          ...(spec.assetBindings[0] ? { targetId: spec.assetBindings[0].assetId } : {}),
        },
        null,
        2,
      )};
  const tuned = { ...settings, ...sdk.tuning };
  return scene(sdk, tuned, kit => {`
    : `  return scene(sdk, ${opts}, kit => {`;
  const decoration =
    rule && data.draw.trim()
      ? `      decorate({ ctx, sprite, ring, glow, label }, t) {
${indent(data.draw, 8)}
      },\n`
      : '';
  const body = `${indent(data.setup, 4)}
    return {
${rule ? '      poster: tuned,\n' : ''}      update(dt, input) {
${indent(data.update, 8)}
      },
${decoration}      draw(t) {
${indent(rule ? 'play.draw(t);' : data.draw, 8)}
      },
    };`;
  // Custom setup may use local names such as W or H. Keep its lexical scope inside the helper scope.
  return `import { scene } from './src/scene.js';
${extra}
export function createGame(sdk) {
${start}
    const { W, H, ctx, sprite, glow, ring, label, setScore, setStatus, burst, end } = kit;
${rule ? body : '    {\n' + indent(body, 2) + '\n    }'}
  });
}
`;
}

export function studioTools(
  files: Map<string, Buffer>,
  spec: GameSpec,
  finish: (summary: string) => AgentToolResult,
  plan?: Plan,
  materials?: ReadonlyMap<string, Material>,
) {
  async function compile(data: z.infer<typeof sceneSchema>, rule?: Interaction) {
    const target = rule === 'targets' && plan?.settings.object === 'uploaded';
    if (files.size || spec.assetBindings.length !== (target ? 1 : 0) || !hasGameplayAssertion(spec.testActions)) {
      return bad('existing_workspace', '请在已有文件和素材上直接编写或调整代码。');
    }
    const pending = new Map([['game.js', Buffer.from(sceneSource(spec, data, plan))]]);
    if (target) {
      const binding = spec.assetBindings[0];
      const asset = materials?.get(binding.assetId);
      if (asset?.kind !== 'image' || asset.assetId !== binding.assetId || binding.targetPath !== 'assets/target.png')
        return bad('asset_not_allowed', '请使用本次授权的目标贴图。');
      pending.set(binding.targetPath, Buffer.from(asset.content));
    }
    const names = ['scene.js', 'world.js', 'art.js'];
    for (const name of names) pending.set('src/' + name, await readFile(new URL(name, library)));
    if (rule) {
      pending.set('src/rules.js', await readFile(new URL('rules/' + rule + '.js', library)));
      if (rule !== 'lights' && rule !== 'memory')
        pending.set('src/input.js', await readFile(new URL('rules/input.js', library)));
    }
    const checked = validateEditable(pending, { checkSceneControls: true });
    if (!checked.passed)
      return bad(
        'scene_invalid',
        '未写入。修正后重交。' +
          checked.errors
            .map((item) => item.message)
            .join('、')
            .slice(0, 230),
      );
    for (const [path, content] of pending) files.set(path, content);
    const result = finish(data.hint);
    if (!result.ok) for (const name of pending.keys()) files.delete(name);
    return result;
  }

  if (plan)
    return [
      tool(
        'paint_scene',
        'Complete the approved playable game with its own animated artwork and concise controls. Its rules and actors are already implemented.',
        plan.wanted ? direction : details,
        (art) => {
          let { world } = art;
          const { detail } = art;
          const hint =
            plan.rule === 'targets' && plan.wanted?.order
              ? spec.controls[0].hint +
                ' · 限时 ' +
                plan.settings.duration +
                ' 秒' +
                (plan.settings.penalty ? ' · 点错扣 ' + plan.settings.penalty + ' 秒' : '')
              : art.hint;
          if ('motifs' in art) {
            const chosen = direction.parse(art);
            plan.settings.motifs = Array.from(
              new Set([...(Array.isArray(plan.wanted?.motifs) ? plan.wanted.motifs : []), ...chosen.motifs]),
            ).slice(0, 3);
            plan.settings.tint = chosen.tint;
          }
          if (plan.wanted?.world && plan.wanted.world !== world) {
            world = common.world.parse(plan.wanted.world);
            plan.adjusted?.push('world');
          }
          const setup = `const play = ${plan.rule}(kit, tuned);`;
          return compile({ world, hint, setup, update: 'play.update(dt, input);', draw: detail }, plan.rule);
        },
      ),
    ];
  return [
    tool(
      'compose_game',
      'Custom 2D game. Write your own JS rules and drawing in three function bodies with the scene API.',
      sceneSchema,
      (data) => compile(data),
    ),
  ];
}

const artGuide = `Scene already draws an animated world, title, start on Enter/tap, score top left, status top right, feedback and restart. Worlds: harbor (moon, port and water), cosmos (aurora and planet), meadow (fields), reef (underwater), sky (cloud sea with three floating islands), city (neon), dunes (desert), plain (custom). Build on this scenery. Keep game pieces clear of the top 12% and bottom-right sound button.
Drawing: use W,H,ctx,t (elapsed seconds), sprite(name,x,y,size,rotationRadians=0), glow(x,y,r,color), ring(x,y,r,color), label(text,x,y,fontSize,color). Sprite names: fighter, drone, beacon (lighthouse), star, coin, gem, pearl, submarine, jellyfish, planet, bunny, carrot. JS statements only. No markdown, duplicate HUD, canvas clearing, imports, or redeclaring parameters. Save/restore transforms. Keep decorative drawing compact.`;

export const artInstructions = `Call paint_scene for the approved level. Direct the scenery: select matching motifs, atmosphere and world. Use a short hint about controls and goal, at most 28 characters. Prefer detail="" as built-in scenery animates every motif. The engine draws actors, explosions, beacons with light beams, the full sky, mountains, grass, sea, coral, bubbles, buildings, HUD and UI. Only draw a tiny extra detail (under 200 characters) for a specific requested decoration unavailable in the kit. Do not duplicate objects. Never change layout, rules or controls.
${artGuide}`;

export const sceneInstructions = `For custom 2D games compose_game produces editable game.js and modules and submits to independent verification. Set up a fully playable state: initialize every variable, including arrays used by draw, and invoke setup helpers immediately. No extra start flag. Preserve the planned opening locations in every fresh game. Randomness must not move the first collectible away before the player can reach it.
Only if a custom engine is required, write_file must implement the entire game without scene helpers: export function createGame(sdk) { const {ctx,width:W,height:H}=sdk; return { update(dt,input){}, render(){}, dispose(){} }; }. Report sdk.score(total) and sdk.gameOver({outcome:'win'|'lose',score:total}). Use Enter or tap to begin.
${artGuide}
For compose_game: setup declares game state with let/const and helpers. update(dt,input) runs only during play, dt in seconds. draw(t) runs from first frame, including title. Use input.keysPressed.has('ArrowRight') for discrete movement, input.keysDown for held keys, Space is ' '. input.pointer has x,y,clicked,down. setScore(total,x,y) reports absolute points plus sparks. setStatus(text), burst(x,y,color). Immediately return end(true) on win or return end(false) on loss. Choose deterministic opening positions and check timing. Never inspect test inputs in code or change verification.`;
