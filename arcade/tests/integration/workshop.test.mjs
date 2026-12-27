import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { createDatabase } from '@arcadeforge/db';
import { digest, packageBundle, uploadBundle } from '@arcadeforge/runtime';
import { fixtureCandidate } from '../../apps/api/dist/seed.js';
import { configuration, installErrors } from '../../apps/api/dist/context.js';
import { gameRoutes } from '../../apps/api/dist/play.js';
import { jobRoutes } from '../../apps/api/dist/jobs.js';
import { runJob } from '../../apps/worker/dist/harness.js';
import { claimJob } from '../../apps/worker/dist/job-state.js';
import { describeLevel } from '../../apps/worker/dist/workshop.js';

const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const origin = 'http://localhost:3000';
const sharp = require('sharp');
const image = async (color) =>
  sharp({ create: { width: 200, height: 100, channels: 3, background: color } })
    .composite([
      {
        input: Buffer.from(
          '<svg width="100" height="50"><rect x="2" y="2" width="30" height="35" fill="white"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer();

// Only browser transport and object storage are fixtures. The API, persistence,
// worker, game packaging and permission checks all use their production paths.
test('创作工位的发布许可、独立副本、榜单和可编辑版本', async (t) => {
  const admin = createDatabase(process.env.DATABASE_URL);
  const schema = 'workshop_' + randomUUID().replaceAll('-', '');
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set('options', '-csearch_path=' + schema);
  const db = createDatabase(url.href);
  const app = require('fastify')();
  const verifier = require('fastify')();
  await admin.pool.query('CREATE SCHEMA "' + schema + '"');
  t.after(async () => {
    await Promise.all([app.close(), verifier.close()]);
    await db.close();
    try {
      await admin.pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    } finally {
      await admin.close();
    }
  });
  await db.migrate();
  const first = await image('red'),
    second = await image('blue');
  let beforeReply = async () => {};
  let verified = 0;
  verifier.post('/verify', async (request) => {
    verified++;
    const args = request.body;
    await beforeReply();
    return {
      passed: true,
      candidateHash: args.candidateHash,
      durationMs: 1,
      errors: [],
      checks: [{ name: 'restart', passed: true, summary: '测试回执' }],
      firstFramePngBase64: first.toString('base64'),
      afterActionPngBase64: second.toString('base64'),
    };
  });
  const verifyUrl = (await verifier.listen({ host: '127.0.0.1', port: 0 })) + '/verify';
  const values = new Map();
  let coverReads = 0;
  const objects = {
    async put(key, bytes, mime) {
      values.set(key, { bytes: Buffer.from(bytes), mime });
    },
    async head(key) {
      const v = values.get(key);
      return { ContentType: v.mime, ContentLength: v.bytes.length };
    },
    async get(key) {
      if (key.endsWith('/cover.png')) coverReads++;
      return values.get(key).bytes;
    },
    async remove(key) {
      values.delete(key);
    },
  };
  await app.register(require('@fastify/cookie'));
  installErrors(app);
  const config = configuration({
    APP_ORIGIN: origin,
    PREVIEW_SIGNING_KEY: randomUUID(),
    CREATE_MODEL_CONFIGURED: 'true',
  });
  for (const register of [jobRoutes, gameRoutes]) register(app, { db, config, objects });
  async function account(name) {
    const token = randomBytes(32).toString('base64url');
    const {
      rows: [user],
    } = await db.pool.query('INSERT INTO users(email_norm,display_name) VALUES ($1,$2) RETURNING id', [
      randomUUID() + '@example.test',
      name,
    ]);
    await db.pool.query("INSERT INTO sessions(user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval '1 hour')", [
      user.id,
      digest(token),
    ]);
    return { id: user.id, cookie: 'arcadeforge_session=' + token };
  }
  const author = await account('原作者'),
    reader = await account('新作者');
  function call(user, path, payload) {
    return app.inject({
      method: payload ? 'POST' : 'GET',
      url: '/api/' + path,
      headers: { origin, ...(user ? { cookie: user.cookie } : {}) },
      payload,
    });
  }
  const catalog = JSON.parse(await readFile(new URL('../../examples/fixtures/catalog.json', import.meta.url), 'utf8'));
  const original = catalog.find((x) => x.key === 'red-dune');
  const { gameId: id, versionId: vid } = original;
  await db.pool.query("INSERT INTO games(id,owner_id,title) VALUES ($1,$2,'私人草稿')", [id, author.id]);
  async function addVersion(n, versionId) {
    const { spec, candidate } = await fixtureCandidate({ ...original, versionId });
    spec.artDirection = '作者私有设计文字';
    const bundle = packageBundle(id, versionId, spec, candidate.files, first);
    await uploadBundle(objects, bundle);
    await db.pool.query(
      `INSERT INTO game_versions(id,game_id,version_no,status,artifact_prefix,manifest_sha256,manifest_json,game_spec,provenance_kind,provenance_json)
      VALUES ($1,$2,$3,'ready',$4,$5,$6,$7,'mock',$8)`,
      [versionId, id, n, bundle.prefix, bundle.manifestHash, bundle.manifest, spec, describeLevel(candidate.files)],
    );
    return bundle;
  }
  const originalBundle = await addVersion(1, vid);
  const privateVersion = randomUUID();
  await addVersion(2, privateVersion);
  await db.pool.query("INSERT INTO chat_messages(game_id,role,text) VALUES ($1,'user','仅作者看到的要求')", [id]);
  const publish = (expectedRevision, allowRemix, versionId = vid) =>
    call(author, 'games/' + id + '/publish', {
      expectedRevision,
      versionId,
      title: '立即开战',
      description: '原作说明',
      tags: ['射击'],
      ...(allowRemix === undefined ? {} : { allowRemix }),
    });
  const remix = (v = vid) => ({
    clientRequestId: randomUUID(),
    assets: [],
    message: '',
    studio: { mode: 'remix', sourceId: id, sourceVersionId: v },
  });
  const cover = 'games/' + id + '/cover/' + vid;
  async function execute(target) {
    const job = await claimJob(db);
    assert.equal(job?.id, target.jobId);
    await runJob(
      {
        db,
        storage: objects,
        verifyUrl,
        model: {
          call() {
            throw new Error('确定性任务不需要模型');
          },
        },
      },
      job,
      AbortSignal.timeout(15000),
    );
    return (await call(reader, 'jobs/' + job.id)).json();
  }
  await t.test('草稿默认关闭改编，作者显式授权，封面按版本检查且合并同一尺寸的请求', async () => {
    assert.equal((await call(null, cover)).statusCode, 404);
    assert.equal((await call(reader, 'jobs', remix())).statusCode, 409);
    assert.equal((await publish(0)).statusCode, 200);
    assert.equal((await call(reader, 'jobs', remix())).statusCode, 409);
    assert.equal((await publish(1, true)).json().revision, 2);
    assert.equal((await publish(1, true)).json().revision, 2);
    assert.equal((await publish(1, false)).statusCode, 409);
    assert.equal((await call(reader, 'jobs', remix(privateVersion))).statusCode, 409);
    assert.equal((await call(null, 'jobs', remix())).statusCode, 401);
    const n = coverReads;
    const shots = await Promise.all([call(null, cover), call(null, cover), call(null, cover)]);
    for (const shot of shots) {
      assert.equal(shot.headers['content-type'], 'image/webp');
      assert.equal((await sharp(shot.rawPayload).metadata()).format, 'webp');
    }
    assert.equal(coverReads - n, 1);
    assert.equal((await call(null, cover + '?size=bin')).statusCode, 400);
    assert.equal((await call(null, 'games/' + id + '/cover/' + privateVersion)).statusCode, 404);
    assert.equal((await call(reader, 'games/' + id + '/versions')).statusCode, 404);
  });
  await t.test('同一改编请求只创建一份新稿，不带原作对话、设计记录或私有附件', async () => {
    const request = remix();
    const rows = await Promise.all([call(reader, 'jobs', request), call(reader, 'jobs', request)]);
    assert.equal(rows[0].statusCode, 202);
    const data = rows[0].json();
    assert.equal(rows[1].json().jobId, data.jobId);
    assert.notEqual(data.gameId, id);
    const outcome = await execute(data);
    assert.equal(outcome.status, 'succeeded', JSON.stringify(outcome));
    assert.equal(outcome.modelCalls, 0);
    const details = (await call(reader, 'games/' + data.gameId)).json();
    assert.deepEqual(details.source, { gameId: id, versionId: vid, title: '立即开战', author: '原作者' });
    assert.equal((await call(author, 'games/' + data.gameId)).statusCode, 404);
    const chat = (await call(reader, 'games/' + data.gameId + '/chat')).json().messages;
    const list = (await call(reader, 'games/' + data.gameId + '/versions')).json().versions;
    assert.equal(chat.length, 2);
    assert.equal(list.length, 1);
    assert.deepEqual(chat[0].attachments, []);
    assert.doesNotMatch(JSON.stringify({ list, chat }), /仅作者看到|作者私有设计/);
    assert.equal(list[0].workshop.values.waves, 3);
    const save = (changes) => ({
      gameId: data.gameId,
      baseVersionId: data.versionId,
      clientRequestId: randomUUID(),
      message: '',
      assets: [],
      studio: { mode: 'tune', changes },
    });
    assert.equal((await call(author, 'jobs', save({ waves: 2 }))).statusCode, 404);
    for (const changes of [{ waves: 10 }, { waves: 3 }, { player: 'fighter' }, { squad: 7 }, { region: 'invalid' }]) {
      assert.equal((await call(reader, 'jobs', save(changes))).statusCode, 400);
    }
    const edit = await call(reader, 'jobs', save({ title: '雪谷巡逻', region: 'glacier', troops: 'drones', waves: 2 }));
    assert.equal(edit.statusCode, 202);
    assert.equal((await execute(edit.json())).status, 'succeeded');
    const { versions } = (await call(reader, 'games/' + data.gameId + '/versions')).json();
    assert.equal(versions[0].workshop.values.region, 'glacier');
    assert.equal(versions[0].workshop.values.title, '雪谷巡逻');
    assert.equal(versions[0].gameSpec.title, '雪谷巡逻');
    assert.notEqual(versions[1].gameSpec.title, '雪谷巡逻');
    assert.equal(versions[1].workshop.values.region, 'canyon');
    assert.equal(versions[0].baseVersionId, versions[1].id);
    assert.equal(verified, 2);
    assert.equal(digest(values.get(originalBundle.prefix + 'manifest.json').bytes), originalBundle.manifestHash);
  });
  await t.test('七日热玩按已就绪且有分数或结算的会话计数，过滤过期和重复事件', async () => {
    for (const [index, events] of [
      ['ready'],
      ['score'],
      ['ready', 'score', 'score', 'game_over'],
      ['ready', 'game_over'],
      ['ready', 'score'],
      ['ready', 'score'],
    ].entries()) {
      const resultSession = await call(null, 'games/' + id + '/play-sessions', {});
      assert.equal(resultSession.statusCode, 200);
      const session = resultSession.json();
      const result = await app.inject({
        url: '/api/play-sessions/' + session.playSessionId + '/events',
        method: 'POST',
        headers: { origin, authorization: 'Bearer ' + session.clientToken },
        payload: events.map((eventType, i) => ({
          seq: i + 1,
          eventType,
          payload:
            eventType === 'game_over'
              ? { outcome: 'win' }
              : eventType === 'score'
                ? { score: index === 5 ? 0 : 10 }
                : {},
        })),
      });
      assert.equal(result.statusCode, 200);
      if (index === 4)
        await db.pool.query("UPDATE play_sessions SET first_ready_at=now()-interval '8 days' WHERE id=$1", [
          session.playSessionId,
        ]);
    }
    const { games } = (await call(null, 'games?order=popular&author=' + author.id)).json();
    assert.equal(games.length, 1);
    assert.equal(games[0].weeklyPlays, 2);
    assert.equal(games[0].authorId, author.id);
    assert.equal((await call(null, 'games?author=' + reader.id)).json().games.length, 0);
  });
  await t.test('入队后关闭权限时拒绝读取，试玩期间关闭时拒绝写入，发布下一版重新授权', async () => {
    const accepted = (await call(reader, 'jobs', remix())).json();
    assert.equal((await publish(2, false)).json().revision, 3);
    assert.equal((await execute(accepted)).errorCode, 'remix_unavailable');
    assert.equal(verified, 2);
    assert.equal((await publish(3, true)).json().revision, 4);
    const late = (await call(reader, 'jobs', remix())).json();
    beforeReply = async () => assert.equal((await publish(4, false)).statusCode, 200);
    const answer = await execute(late);
    assert.equal(answer.errorCode, 'remix_unavailable');
    assert.equal(verified, 3);
    assert.ok(![...values.keys()].some((k) => k.startsWith('games/' + late.gameId + '/')));
    assert.equal((await call(reader, 'games/' + late.gameId + '/versions')).json().versions[0].status, 'failed');
    assert.equal((await publish(5, true)).json().revision, 6);
    assert.equal((await publish(6, undefined, privateVersion)).json().revision, 7);
    assert.equal((await call(null, cover)).statusCode, 404);
    assert.equal((await call(reader, 'jobs', remix())).statusCode, 409);
    assert.equal((await call(reader, 'jobs', remix(privateVersion))).statusCode, 409);
    assert.equal((await call(null, 'games/' + id)).json().allowRemix, false);
  });
});
