import assert from 'node:assert/strict';
import { createDatabase } from '@arcadeforge/db';
import { decodeManifest, digest } from '@arcadeforge/runtime';
import { requestVerifier } from '../apps/worker/dist/verifier-queue.js';

const base = 'http://127.0.0.1:13080';
const runtime = 'http://127.0.0.1:14100';
const model = 'Qwen4-35B-A3B';
async function get(url, expected = 200) {
  const result = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(9000) });
  assert.equal(result.status, expected, new URL(url).pathname);
  return result;
}

const models = await (await get('http://127.0.0.1:18440/v1/models')).json();
assert.ok(models.data.some(item => item.id === model), 'cannlab 模型未就绪');
const health = await requestVerifier(new URL('/healthz', process.env.VERIFIER_URL ?? 'http://127.0.0.1:14200'), AbortSignal.timeout(9000));
assert.equal(health.status, 200, '隔离浏览器健康检查失败');
const verifier = JSON.parse(health.text);
assert.ok(verifier.ok && verifier.chromiumSandbox, '隔离浏览器未就绪');
assert.ok((await (await get(`${base}/api/config`)).json()).createEnabled);
const anonymousSession = (await get(`${base}/api/auth/session`, 401)).status;
const anonymousJobs = (await get(`${base}/api/jobs`, 401)).status;
const runtimeBusinessRoute = (await get(`${runtime}/api/games`, 404)).status;
const games = [];
let offset = 0;
do {
  const page = await (await get(`${base}/api/games?limit=100&offset=${offset}`)).json();
  games.push(...page.games);
  assert.ok(page.nextOffset === null || (Number.isSafeInteger(page.nextOffset) && page.nextOffset > offset));
  offset = page.nextOffset;
} while (offset !== null);
assert.equal(new Set(games.map(game => game.id)).size, games.length, '核对时大厅列表有变动，请重新检查');
assert.ok(games.length >= 3, '大厅至少需要三款已发布游戏');
const db = createDatabase(process.env.DATABASE_URL);
async function inspectVersions() {
  try {
    const versions = await db.pool.query(`SELECT id, game_id, manifest_sha256, provenance_kind FROM game_versions
      WHERE id=ANY($1::uuid[]) AND released_at IS NOT NULL AND status='ready' AND revoked_at IS NULL`,
    [games.map(game => game.publishedVersionId)]);
    const runs = await db.pool.query(`SELECT model, count(*)::int AS runs FROM agent_runs GROUP BY model`);
    const films = await db.pool.query(`SELECT DISTINCT model FROM crew_film_jobs WHERE model IS NOT NULL`);
    assert.ok([...runs.rows, ...films.rows].every(run => run.model === model), '创作记录包含其他模型');
    const drafts = await db.pool.query(`SELECT game_id, id FROM game_versions
      WHERE status='ready' AND released_at IS NULL AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 10`);
    return { versions: new Map(versions.rows.map(row => [row.id, row])), runs: runs.rows, drafts: drafts.rows };
  } finally {
    await db.close();
  }
}
const { versions, runs, drafts } = await inspectVersions();
const draftStatuses = new Set();
for (const draft of drafts) {
  const response = await get(`${runtime}/g/${draft.game_id}/v/${draft.id}/manifest.json`, 404);
  draftStatuses.add(response.status);
}
let fileCount = 0;
const samples = [];
for (const game of games) {
  const version = game.publishedVersionId;
  const prefix = `${runtime}/g/${game.id}/v/${version}/`;
  assert.equal(game.coverUrl, prefix + 'cover.png');
  const bytes = Buffer.from(await (await get(prefix + 'manifest.json')).arrayBuffer());
  const stored = versions.get(version);
  assert.equal(stored?.game_id, game.id, '数据库版本归属不匹配');
  const manifest = decodeManifest(bytes, stored.manifest_sha256, game.id, version);
  for (const file of manifest.files) {
    const response = await get(prefix + file.path);
    const payload = Buffer.from(await response.arrayBuffer());
    assert.equal(payload.length, file.bytes, file.path);
    assert.equal(digest(payload), file.sha256, file.path);
    if (file.path === 'index.html') {
      const csp = response.headers.get('content-security-policy').split(';').map(item => item.trim());
      assert.ok(csp.includes('sandbox allow-scripts') && csp.includes("connect-src 'none'"));
    }
    fileCount++;
  }
  samples.push({ game: game.id, version, source: stored.provenance_kind, files: manifest.files.length, bundle: manifest.bundleSha256 });
}
console.log(JSON.stringify({ at: new Date().toISOString(), model, runs, protectedDrafts: drafts.length, draftStatuses: [...draftStatuses],
  chromiumSandbox: verifier.chromiumSandbox, anonymousSession, anonymousJobs, runtimeBusinessRoute,
  checkedGames: samples.length, checkedFiles: fileCount, samples }, null, 2));
