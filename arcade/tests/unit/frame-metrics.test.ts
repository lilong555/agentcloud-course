import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { compareFrames } from '../../apps/worker/src/frame-metrics.ts';

const sharp = createRequire(new URL('../../apps/worker/package.json', import.meta.url))('sharp');
const frame = async (background: string) => (await sharp({ create: { width: 96, height: 64, channels: 3, background } }).png().toBuffer()).toString('base64');

test('截图审查使用真实像素，纯色、静止和有变化的画面可区分', async () => {
  const blue = await frame('#0000ff');
  const still = await compareFrames(blue, blue);
  assert.equal(still.changedPixels, 0);
  assert.equal(still.after.colorBuckets, 1);
  const changed = await compareFrames(blue, await frame('#ffff00'));
  assert.equal(changed.changedPixels, changed.sampledPixels);
  assert.deepEqual(changed.first.mainColors, ['#0000f0']);
  assert.deepEqual(changed.after.mainColors, ['#f0f000']);
  assert.ok(!JSON.stringify(changed).includes(blue));
  await assert.rejects(compareFrames('invalid', blue));
});
