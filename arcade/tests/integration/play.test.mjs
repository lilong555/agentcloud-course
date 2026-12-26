import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { createDatabase } from '@arcadeforge/db';
import { digest } from '@arcadeforge/runtime';
import { configuration, installErrors } from '../../apps/api/dist/context.js';
import { gameRoutes } from '../../apps/api/dist/play.js';

const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const origin = 'https://arcade.example.test';

test('公开试玩绑定已发布版本，按会话和事件序号记录结果', async t => {
  const admin = createDatabase(process.env.DATABASE_URL);
  const schema = 'play_' + randomUUID().replaceAll('-', '');
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set('options', '-csearch_path=' + schema);
  const db = createDatabase(url.href);
  const app = require('fastify')();
  t.after(async () => {
    await app.close();
    await db.close();
    try { await admin.pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE'); }
    finally { await admin.close(); }
  });
  await admin.pool.query('CREATE SCHEMA "' + schema + '"');
  await db.migrate();
  const bytes = await readFile(new URL('../../examples/cannlab-live/manifest.json', import.meta.url));
  const manifest = JSON.parse(bytes);
  const { gameId } = manifest;
  const { rows: [owner] } = await db.pool.query("INSERT INTO users(email_norm,display_name) VALUES ('author@example.test','作者') RETURNING id");
  await db.pool.query("INSERT INTO games(id,owner_id,title) VALUES ($1,$2,'点亮星港')", [gameId, owner.id]);
  await db.pool.query(`INSERT INTO game_versions(id,game_id,version_no,status,artifact_prefix,manifest_sha256,manifest_json,provenance_kind,released_at)
    VALUES ($1,$2,1,'ready','fixture/',$3,$4,'fixture',now())`, [manifest.versionId, gameId, digest(bytes), manifest]);
  await db.pool.query("UPDATE games SET status='published',published_version_id=$1 WHERE id=$2", [manifest.versionId, gameId]);
  const config = configuration({ APP_ORIGIN: origin, RUNTIME_ORIGIN: 'https://games.example.test', COOKIE_SECURE: 'true', PREVIEW_SIGNING_KEY: randomUUID() });
  await app.register(require('@fastify/cookie'));
  installErrors(app);
  gameRoutes(app, { db, config });

  const open = (payload, source = origin) => app.inject({ method: 'POST', url: '/api/games/' + gameId + '/play-sessions',
    headers: { origin: source }, payload });
  assert.equal((await open(undefined, 'https://other.example')).statusCode, 403);
  assert.equal((await open({ versionId: randomUUID() })).statusCode, 400);
  const first = await open(), second = await open({});
  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(first.headers['cache-control'], 'no-store');
  const a = first.json(), b = second.json();
  assert.equal(a.versionId, manifest.versionId);
  assert.equal(a.manifestSha256, digest(bytes));
  assert.notEqual(a.playSessionId, b.playSessionId);
  assert.notEqual(a.clientToken, b.clientToken);

  const send = (session, payload) => app.inject({
    method: 'POST', url: '/api/play-sessions/' + session.playSessionId + '/events',
    headers: { origin, authorization: 'Bearer ' + session.clientToken }, payload,
  });
  const start = [{ seq: 1, eventType: 'load_started', payload: {} }, { seq: 2, eventType: 'ready', payload: {} }];
  const score = (seq, n) => ({ seq, eventType: 'score', payload: { score: n } });
  assert.equal((await send({ ...a, clientToken: b.clientToken }, start)).statusCode, 401);
  for (const session of [a, b]) {
    assert.deepEqual((await send(session, start)).json().received, [1, 2]);
  }
  await t.test('重传保留首次回执，重开与另一个浏览器各自记录分数', async () => {
    assert.equal((await send(a, score(3, 2))).statusCode, 200);
    assert.deepEqual((await send(a, [score(3, 4), { seq: 4, eventType: 'load_started', payload: {} },
      { seq: 5, eventType: 'ready', payload: {} }, score(6, 1)])).json().received, [3, 4, 5, 6]);
    assert.equal((await send(b, score(3, 5))).statusCode, 200);
    const scores = async session => (await db.pool.query(
      "SELECT payload_json->'score' AS value FROM play_events WHERE play_session_id=$1 AND event_type='score' ORDER BY seq",
      [session.playSessionId])).rows.map(row => row.value);
    assert.deepEqual(await scores(a), [2, 1]);
    assert.deepEqual(await scores(b), [5]);
  });
  await db.pool.query("UPDATE play_sessions SET expires_at=now()-interval '1 second' WHERE id=$1", [a.playSessionId]);
  assert.equal((await send(a, score(7, 3))).statusCode, 401);
  assert.equal((await send(b, score(4, 4))).statusCode, 200);
});
