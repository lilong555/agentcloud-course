import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gameSpecSchema, editablePath, payloadPath } from '@arcadeforge/contracts';
import { decodeManifest, digest, makeCandidate, packageBundle, runtimeHeaders, validateEditable } from '@arcadeforge/runtime';

const allowed = Buffer.from('export function createGame() { return { update() {}, render() {} }; }');
const root = new URL('../../examples/fixtures/', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('catalog.json', root), 'utf8'));
const spec = gameSpecSchema.parse(catalog[0].spec);

test('课程样例清单、生成来源与导入的不可变文件逐项匹配', async () => {
  const path = new URL('../cannlab-live/', root);
  const evidence = JSON.parse(await readFile(new URL('provenance.json', path), 'utf8'));
  assert.equal(evidence.sourceModel, 'Qwen4-35B-A3B');
  const manifest = decodeManifest(await readFile(new URL('manifest.json', path)),
    evidence.manifestSha256, evidence.sourceGameId, evidence.sourceVersionId);
  const editable = new Map<string, Buffer>();
  for (const file of manifest.files) {
    const bytes = await readFile(new URL(file.path, path));
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(digest(bytes), file.sha256, file.path);
    if (editablePath.test(file.path)) editable.set(file.path, bytes);
  }
  assert.equal(validateEditable(editable).passed, true);
});

test('限制候选编写路径、动态模块和外部资源', () => {
  assert.equal(editablePath.test('src/ship.js'), true);
  assert.equal(editablePath.test('game.js\n'), false);
  assert.equal(payloadPath.test('assets/../outside.png'), false);
  for (const code of ["export const createGame = () => import('./src/not-allowed.js');", "import 'https://example.com/a.js'; export function createGame() {}", "export function createGame() { fetch('https://example.com'); }"]) {
    assert.equal(validateEditable(new Map([['game.js', Buffer.from(code)]])).passed, false);
  }
  assert.equal(validateEditable(new Map([['game.js', allowed], ['hud.css', Buffer.from('body{background:url(https://example.com/image.png)}')]])).passed, false);
  assert.equal(validateEditable(new Map([['game.js', allowed]])).passed, true);
});

test('场景更新需使用实际输入，普通模块与旧版导入沿用原校验', () => {
  function check(update: string, enabled = true) {
    const game = `export function createGame() {
      const particle = { update(dt) { return dt; } };
      return { ${update}, draw() {} };
    }`;
    return validateEditable(new Map([['game.js', Buffer.from(game)], ['src/scene.js', Buffer.from('export const s = 1;')]]),
      { checkSceneControls: enabled }).passed;
  }
  assert.equal(check('update(dt, input){ /* input */ tick(dt); }'), false);
  assert.equal(check('update(dt){ tick(dt); }'), false);
  assert.equal(check('update(dt, controls){ if (controls.pointer.clicked) tick(dt); }'), true);
  assert.equal(check('update(dt, input){ step(input); }'), true);
  assert.equal(check('update(dt, input){ tick(dt); }', false), true);
});

test('清单必须匹配候选文件、固定版本及原始字节摘要', async () => {
  const game = randomUUID();
  const version = randomUUID();
  const files = new Map([['game.js', allowed]]);
  const candidate = await makeCandidate(game, version, spec, files);
  files.set('game.js', Buffer.from('changed'));
  const cover = await readFile(new URL(catalog[0].cover, root));
  const bundle = packageBundle(game, version, spec, candidate.files, cover);
  assert.equal(bundle.manifest.files.find(file => file.path === 'game.js')?.sha256, digest(allowed));
  assert.equal(decodeManifest(bundle.manifestBytes, bundle.manifestHash, game, version).bundleSha256, bundle.manifest.bundleSha256);
  assert.throws(() => decodeManifest(bundle.manifestBytes, bundle.manifestHash, game, randomUUID()));
  assert.throws(() => decodeManifest(Buffer.concat([bundle.manifestBytes, Buffer.from(' ')]), bundle.manifestHash, game, version));
  assert.match(runtimeHeaders('http://127.0.0.1:4100/g/version/', 'http://localhost:3000', 'text/javascript', 'no-store')['Content-Security-Policy'], /frame-ancestors http:\/\/localhost:3000/);
});
