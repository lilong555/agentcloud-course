import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Context } from '@deepseek-ai/cordis';
import { renderPrompt } from '@deepseek-ai/dsh-system-prompt';
import { OrchardService, mount } from '../harness/plugins.mjs';
import { assess } from '../harness/rules.mjs';

async function record(name) {
  return JSON.parse(await readFile(new URL('../records/' + name + '.json', import.meta.url)));
}

test('Cordis 服务可独立读取回放，拒绝未知样本，卸载后移除', async t => {
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  const service = ctx.plugin(OrchardService);
  await service;
  const initial = await ctx.orchard.check('initial');
  assert.deepEqual(initial.failures.map(x => x.step), [10]);
  await assert.rejects(ctx.orchard.check('../qwen'), RangeError);
  await service.dispose();
  assert.equal(ctx.get('orchard'), undefined);
});

test('审核插件与工具有独立生命周期，异常与验收失败分开记录', async t => {
  const { ctx, tool, monitor, entries } = await mount();
  t.after(() => ctx.fiber.dispose());
  const schemas = ctx.tools.schemas();
  assert.deepEqual(schemas.map(s => s.name), ['check_round']);
  assert.equal(schemas[0].execute, undefined);
  assert.match(renderPrompt(await ctx.systemPrompt.assemble()), /验收员/);
  const call = (id, version) => ctx.tools.execute({
    name: 'check_round', callId: id, arguments: { version }, signal: AbortSignal.timeout(3000),
  });
  const initial = await call('a', 'initial');
  assert.equal(initial.isError, false);
  assert.equal(JSON.parse(initial.value).passed, false);
  assert.equal((await call('b', 'wrong')).isError, true);
  assert.equal(JSON.parse((await call('c', 'final')).value).passed, true);
  assert.deepEqual(entries.map(e => [e.callId, e.toolError, e.passed]),
    [['a', false, false], ['b', true, null], ['c', false, true]]);
  await monitor.dispose();
  assert.doesNotMatch(renderPrompt(await ctx.systemPrompt.assemble()), /验收员/);
  await call('d', 'final');
  assert.equal(entries.length, 3);
  await tool.dispose();
  assert.equal(ctx.tools.get('check_round'), undefined);
  assert.equal((await call('e', 'final')).isError, true);
});

test('漏步、重复、乱序和分数错误均被发现', async () => {
  const { events } = await record('final');
  assert.equal(assess(events).passed, true);
  assert.equal(assess(events.slice(1)).passed, false);
  assert.equal(assess(events.concat(events[0])).passed, false);
  assert.equal(assess([...events].reverse()).passed, false);
  events[3].score = 9;
  assert.deepEqual(assess(events).failures.map(f => f.step), [4]);
});

test('生成稿与写入回执相符，交付稿与实测文件相符', async () => {
  const { coding } = await record('qwen');
  const files = coding.filter(row => row.action === 'write_to_file');
  assert.deepEqual(Object.fromEntries(files.map(r => [r.target, r.observation.sha256])),
    (await record('initial')).sources);
  const { sources } = await record('final');
  for (const name of ['index.html', 'style.css', 'game.js', 'orchard.webp']) {
    const data = await readFile(new URL('../example/' + name, import.meta.url));
    assert.equal(createHash('sha256').update(data).digest('hex'), sources[name]);
  }
});
