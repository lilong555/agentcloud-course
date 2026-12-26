import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';
import { createDatabase } from '@arcadeforge/db';
import { assetRoutes } from '../../apps/api/dist/assets.js';
import { authRoutes } from '../../apps/api/dist/auth.js';
import { configuration, installErrors } from '../../apps/api/dist/context.js';
import { jobRoutes } from '../../apps/api/dist/jobs.js';
import { gameRoutes } from '../../apps/api/dist/play.js';

const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));

test('公网账号在注册、登录和刷新时展示一致的创作权限，写请求按服务端授权判断', async t => {
  const schema = 'creator_test_' + randomUUID().replaceAll('-', '');
  const admin = createDatabase(process.env.DATABASE_URL);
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
  await app.register(require('@fastify/cookie'));
  await app.register(require('@fastify/multipart'));
  installErrors(app);
  const origin = 'https://arcade.example.test';
  const config = configuration({ APP_ORIGIN: origin, RUNTIME_ORIGIN: 'https://games.example.test', COOKIE_SECURE: 'true',
    PREVIEW_SIGNING_KEY: randomUUID(), CREATE_MODEL_CONFIGURED: 'true', CREATE_ALLOWED_EMAILS: 'creator@example.test' });
  for (const register of [authRoutes, assetRoutes, jobRoutes, gameRoutes]) register(app, { config, db });
  for (const [name, canCreate] of [['player', false], ['creator', true]]) {
    const auth = { email: name.toUpperCase() + '@example.test', password: randomUUID() };
    const register = await app.inject({ method: 'POST', url: '/api/auth/register', headers: { origin }, payload: { ...auth, displayName: name } });
    assert.equal(register.statusCode, 201);
    assert.equal(register.json().user.canCreate, canCreate);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin }, payload: auth });
    assert.equal(login.statusCode, 200);
    assert.equal(login.json().user.canCreate, canCreate);
    const headers = { origin, cookie: login.headers['set-cookie'].split(';')[0] };
    const session = await app.inject({ url: '/api/auth/session', headers });
    assert.equal(session.json().user.canCreate, canCreate);
    assert.equal(session.headers['cache-control'], 'no-store');
    const payload = { message: '制作小游戏', assets: [], clientRequestId: randomUUID() };
    const job = await app.inject({ method: 'POST', url: '/api/jobs', headers, payload });
    assert.equal(job.statusCode, canCreate ? 202 : 403);
    if (canCreate) config.allowedCreators.clear();
    for (const path of ['/api/jobs', '/api/assets', '/api/games/' + randomUUID() + '/publish']) {
      const denied = await app.inject({ method: 'POST', url: path, headers, payload: { ...payload, canCreate: true } });
      assert.equal(denied.statusCode, 403);
      assert.equal(denied.json().error.code, 'create_restricted');
    }
  }
  assert.equal((await db.pool.query('SELECT id FROM generation_jobs')).rowCount, 1);
});
