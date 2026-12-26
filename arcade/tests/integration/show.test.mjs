import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { harborGameId } from '@arcadeforge/contracts';
import { createDatabase } from '@arcadeforge/db';
import { digest } from '@arcadeforge/runtime';
import { configuration, installErrors } from '../../apps/api/dist/context.js';
import { gameRoutes } from '../../apps/api/dist/play.js';

const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const origin = 'https://arcade.example.test';

test('现场点灯按场次、试玩与重开分组，保留两小时汇总', async t => {
  const admin = createDatabase(process.env.DATABASE_URL);
  const schema = 'show_' + randomUUID().replaceAll('-', '');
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
  assert.equal(manifest.gameId, harborGameId);
  const { rows: [owner] } = await db.pool.query("INSERT INTO users(email_norm,display_name) VALUES ('host@example.test','演示') RETURNING id");
  await db.pool.query("INSERT INTO games(id,owner_id,title) VALUES ($1,$2,'点亮星港')", [harborGameId, owner.id]);
  await db.pool.query(`INSERT INTO game_versions(id,game_id,version_no,status,artifact_prefix,manifest_sha256,manifest_json,provenance_kind,released_at)
    VALUES ($1,$2,1,'ready','demo/',$3,$4,'fixture',now())`, [manifest.versionId, harborGameId, digest(bytes), manifest]);
  await db.pool.query("UPDATE games SET status='published',published_version_id=$1 WHERE id=$2", [manifest.versionId, harborGameId]);
  const config = configuration({ APP_ORIGIN: origin, RUNTIME_ORIGIN: 'https://games.example.test', COOKIE_SECURE: 'true', PREVIEW_SIGNING_KEY: randomUUID() });
  await app.register(require('@fastify/cookie'));
  installErrors(app);
  gameRoutes(app, { db, config });

  const first = randomUUID(), other = randomUUID();
  const open = (showId, id = harborGameId, source = origin) => app.inject({ method: 'POST', url: '/api/games/' + id + '/play-sessions',
    headers: { origin: source }, payload: showId === undefined ? undefined : { showId } });
  const join = async showId => {
    const session = await open(showId);
    assert.equal(session.statusCode, 200);
    return session.json();
  };
  const stats = async id => {
    const res = await app.inject({ method: 'GET', url: '/api/shows/' + id });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['cache-control'], 'no-store');
    return res.json();
  };
  const send = async (player, events, expected = 200) => {
    const res = await app.inject({ method: 'POST', url: '/api/play-sessions/' + player.playSessionId + '/events',
      headers: { origin, authorization: 'Bearer ' + player.clientToken }, payload: events });
    assert.equal(res.statusCode, expected);
  };
  const start = seq => [{ seq, eventType: 'load_started', payload: {} }, { seq: seq + 1, eventType: 'ready', payload: {} }];
  const score = (seq, n) => ({ seq, eventType: 'score', payload: { score: n } });
  const win = seq => ({ seq, eventType: 'game_over', payload: { outcome: 'win', score: 5 } });
  const empty = { lights: 0, wins: 0, rounds: 0 };
  assert.deepEqual(await stats(first), empty);
  assert.equal((await open('bad')).statusCode, 400);
  assert.equal((await open(first, randomUUID())).statusCode, 400);
  assert.equal((await open(first, harborGameId, 'https://another.example')).statusCode, 403);
  const a = await join(first), b = await join(first), guest = await join(), c = await join(other);
  await send(guest, [...start(1), win(3)]);
  await send(c, [...start(1), score(3, 2)]);
  await send({ ...a, clientToken: b.clientToken }, [...start(1), win(3)], 401);
  await send(a, [score(3, 1), score(4, 2)]);
  assert.deepEqual(await stats(first), empty);
  await send(a, start(1));
  await send(a, [score(4, 3), score(5, -1), score(6, 500), score(7, '3'), score(8, 1.7)]);
  assert.deepEqual(await stats(first), { lights: 2, wins: 0, rounds: 1 });
  await send(b, [...start(1), score(3, 1), score(4, 3), score(5, 5), win(6), win(7)]);
  assert.deepEqual(await stats(first), { lights: 7, wins: 1, rounds: 2 });
  await send(a, [...start(9), score(11, 1)]);
  assert.deepEqual(await stats(first), { lights: 8, wins: 1, rounds: 3 });
  assert.deepEqual(await stats(other), { lights: 2, wins: 0, rounds: 1 });
  await db.pool.query("UPDATE play_sessions SET started_at=now()-interval '121 minutes' WHERE show_id=$1", [first]);
  assert.deepEqual(await stats(first), empty);
  assert.deepEqual(await stats(other), { lights: 2, wins: 0, rounds: 1 });

  await t.test('同一代理后 80 次集中入场与 25 个大屏的轮询保留普通试玩名额', async () => {
    const hall = randomUUID();
    const responses = await Promise.all(Array.from({ length: 80 }, () => open(hall)));
    assert.equal(responses.filter(r => r.statusCode === 200).length, 80);
    assert.equal((await open()).statusCode, 200);
    await Promise.all(responses.map(r => send(r.json(), [...start(1), score(3, 1)])));
    // One minute at the presentation's 1.2 s polling cadence, using the same proxy IP.
    for (let tick = 0; tick < 50; tick++) {
      const snapshots = await Promise.all(Array.from({ length: 25 }, () => stats(hall)));
      for (const snapshot of snapshots) assert.deepEqual(snapshot, { lights: 80, wins: 0, rounds: 80 });
    }
    assert.equal((await open()).statusCode, 200);
  });
});
