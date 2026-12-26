/* global AbortController */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import test from 'node:test';
import { createDatabase } from '@arcadeforge/db';
import { produceFilm, runFilmWorker } from '../../apps/worker/dist/crew-film.js';
import { compileHandoffs } from '../../apps/worker/dist/film-handoffs.js';
import { filmTeam } from '../../apps/worker/dist/film-team.js';
import { runVerification } from '../../apps/worker/dist/verifier-queue.js';

test('浏览器检查遇到断线和忙碌时重传同一候选，断言失败直接返回，取消立即停止', async t => {
  const bodies = [];
  const report = { passed: false, errors: [{ code: 'gameplay_expectation_failed' }] };
  const stop = new AbortController();
  const server = createServer(async (request, reply) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    bodies.push(body);
    if (request.url === '/cancel') {
      reply.writeHead(429).end();
      setTimeout(() => stop.abort(new Error('取消检查')), 40);
    } else if (request.url === '/invalid') reply.writeHead(400).end();
    else if (bodies.length === 1) reply.destroy();
    else if (bodies.length === 2) reply.writeHead(429).end();
    else reply.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(report));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const input = { candidateHash: 'synthetic' };
  assert.deepEqual(await runVerification(url, input, stop.signal, 'game'), report);
  assert.deepEqual(bodies, Array(3).fill(JSON.stringify(input)));
  await assert.rejects(runVerification(url + '/invalid', input, stop.signal, 'film'), { code: 'film_review_unavailable' });
  await assert.rejects(runVerification(url + '/cancel', input, stop.signal, 'game'), /取消检查/);
  assert.equal(bodies.length, 5);
});

test('协作影片只使用真实成员与交接，续段保留旧角色并覆盖最后一条事件', () => {
  const request = { seq: 1, kind: 'crew_handoff', payload: { from: 'creator', to: 'coordinator', artifact: '创作请求' } };
  const first = filmTeam([request], 0);
  const plan = (team, focus) => ({
    title: '点亮星港', duration: 6, ease: 'sine.inOut', focus,
    design: { background: '#171323', ink: '#ffffff', accent: '#f0e599', treatment: '交接' },
    cast: team.members.map(({ id }) => ({ id, symbol: 'flag', color: '#f0e599', duty: '确认规则' })),
  });
  const opening = compileHandoffs(plan(first, [1]), [], [1], first);
  assert.equal(opening.elements.filter(item => item.member).length, 2);
  const events = [request,
    { seq: 5, kind: 'crew_spawned', payload: { id: 'agent-1', name: '星港规则设计', mission: '设置计时' } },
    { seq: 8, kind: 'crew_handoff', payload: { from: 'coordinator', to: 'agent-1', artifact: '玩法委托' } },
    { seq: 13, kind: 'agent_finished', payload: { agentId: 'agent-1', status: 'succeeded' } },
  ];
  const team = filmTeam(events, 1);
  const next = draft => compileHandoffs(draft, [opening], [5, 8, 13], team);
  const direction = plan(team, [8]);
  direction.cast = direction.cast.filter(member => member.id === 'agent-1');
  const clip = next(direction);
  assert.deepEqual(clip.elements.flatMap(item => item.member ? [item.member] : []), ['agent-1']);
  assert.ok(clip.elements.some(item => item.text.includes('主创 → 星港规则设计') && item.text.includes('玩法委托')));
  assert.deepEqual(clip.cues.map(cue => cue.seq), [5, 8, 13]);
  assert.throws(() => next(plan(team, [1])), /focus/);
  assert.throws(() => next(plan(team, [8, 8])), /focus/);
  assert.throws(() => next(plan(first, [8])), /cast/);
  const delivery = { seq: 14, kind: 'crew_handoff', payload: { from: 'agent-1', to: 'coordinator', artifact: '玩法蓝图' } };
  const all = filmTeam([...events, delivery], 1);
  const end = compileHandoffs(direction, [opening], [5, 8, 13, 14], all);
  assert.ok(end.elements.at(-1).text.includes('玩法蓝图'));
  const stillWorking = filmTeam([...events, { seq: 15, kind: 'stage_started', stage: 'planning' }], 13);
  const continued = compileHandoffs({ ...plan(stillWorking, []), cast: [] }, [opening, clip], [15], stillWorking);
  assert.deepEqual(continued.cues, [{ at: 0, seq: 15 }]);
});

test('未配置模型时 Worker 保持空闲并响应停止信号', async t => {
  const child = spawn(process.execPath, ['apps/worker/dist/index.js'], {
    env: { ...process.env, CANNLAB_ENABLED: 'false' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGKILL'); });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Worker 空闲启动超时')), 5000);
    child.once('error', reject);
    child.stdout.once('data', data => { clearTimeout(timeout); assert.match(String(data), /待配置授权模型/); resolve(); });
  });
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(child.exitCode, null);
  child.kill('SIGTERM');
  assert.deepEqual(await exited, { code: 0, signal: null });
});

// Real PostgreSQL, explicitly synthetic model output for lifecycle fault injection.
const drawing = { title: '合成连续运动', duration: 6, design: { background: '#101010', ink: '#ffffff', accent: '#abcdef', treatment: '合成测试' }, elements: [
  { id: 'idea', parent: null, member: 'coordinator', kind: 'group', x: 100, y: 200 },
  { id: 'body', parent: 'idea', kind: 'rect', x: 0, y: 0, width: 80, height: 80, radius: 0, fill: '#abcdef', stroke: 'none', strokeWidth: 0 },
], tracks: [{ target: 'idea', property: 'x', ease: 'none', keys: [[6, 400]] },
  { target: 'idea', property: 'opacity', ease: 'none', keys: [[.2, 1]] }], cues: [{ at: 0, seq: 1 }] };

test('影片独立预算、连续持久化、错误恢复与退出', async t => {
  const admin = createDatabase(process.env.DATABASE_URL), schema = `film_${randomUUID().replaceAll('-', '')}`;
  await admin.pool.query(`CREATE SCHEMA "${schema}"`);
  const url = new URL(process.env.DATABASE_URL); url.searchParams.set('options', `-csearch_path=${schema}`);
  const db = createDatabase(url.href);
  t.after(async () => { await db.close(); await admin.pool.query(`DROP SCHEMA "${schema}" CASCADE`); await admin.close(); });
  await db.migrate();
  const user = (await db.pool.query("INSERT INTO users(email_norm,display_name) VALUES ($1,'测试') RETURNING id", [`${randomUUID()}@example.test`])).rows[0];
  const game = (await db.pool.query('INSERT INTO games(owner_id,title) VALUES ($1,$2) RETURNING id', [user.id, '合成测试'])).rows[0];
  const version = (await db.pool.query("INSERT INTO game_versions(game_id,version_no,provenance_kind) VALUES ($1,1,'mock') RETURNING id", [game.id])).rows[0];
  const job = (await db.pool.query(`INSERT INTO generation_jobs(owner_id,game_id,version_id,client_request_id,input_json,deadline_at)
    VALUES ($1,$2,$3,$4,'{"message":"合成生命周期测试"}',now()+interval '10 minutes') RETURNING id`, [user.id, game.id, version.id, randomUUID()])).rows[0];
  await db.pool.query('INSERT INTO crew_film_jobs(job_id) VALUES ($1)', [job.id]);
  const event = async () => Number((await db.pool.query("INSERT INTO agent_events(job_id,kind,summary) VALUES ($1,'job_accepted','合成事件') RETURNING seq", [job.id])).rows[0].seq);
  const state = async () => ({ ...(await db.pool.query('SELECT * FROM crew_film_jobs WHERE job_id=$1', [job.id])).rows[0], source_status: 'running', message: '合成任务' });
  const fake = clip => ({ model: 'synthetic-test-provider', async call(options) {
    const sequence = await options.before();
    await options.record({ sequence, durationMs: 1, tokens: 11, requestId: 'synthetic-request' });
    return [{ type: 'function_call', name: 'append_film', arguments: JSON.stringify(typeof clip === 'function' ? clip(options) : clip) }];
  } });
  const signal = new AbortController().signal;
  const review = async () => ({ passed: true, issues: [], durationMs: 1, samples: 6 });
  const firstSeq = await event(); drawing.cues[0].seq = firstSeq;
  let drafts = 0;
  await produceFilm(db, fake(options => {
    drafts++;
    if (drafts === 1) return { ...drawing, tracks: [...drawing.tracks, drawing.tracks[0]] };
    assert.match(JSON.stringify(options.input), /structure_invalid/);
    return drawing;
  }), await state(), signal, review);
  assert.equal(drafts, 2);
  assert.equal(Number((await state()).last_source_seq), firstSeq);
  const secondSeq = await event();
  const continuation = { ...structuredClone(drawing), design: null, elements: [], tracks: [{ target: 'idea', property: 'x',
    ease: 'none', keys: [[6, 700]] }], cues: [{ at: 0, seq: secondSeq }] };
  let reviews = 0;
  const repairReview = async () => {
    reviews++;
    assert.equal(Number((await db.pool.query('SELECT count(*) FROM crew_film_clips')).rows[0].count), 1);
    return { passed: reviews > 1, issues: reviews > 1 ? [] : [{ code: 'text_overlap', ids: ['idea'], detail: 'synthetic fault' }], durationMs: 1, samples: 6 };
  };
  await produceFilm(db, fake(continuation), await state(), signal, repairReview);
  assert.equal(reviews, 2);
  const clips = (await db.pool.query('SELECT start_seconds,clip_json FROM crew_film_clips ORDER BY id')).rows;
  assert.deepEqual(clips.map(clip => clip.start_seconds), [0, 6]);
  assert.equal((await state()).reported_tokens, 44);
  const audit = (await db.pool.query('SELECT model_request_json FROM crew_film_clips ORDER BY id LIMIT 1')).rows[0].model_request_json;
  assert.match(audit.designGuide, /^[a-f0-9]{64}$/);
  assert.equal(audit.reviews[0].passed, true);
  assert.equal((await db.pool.query('SELECT model_calls FROM generation_jobs WHERE id=$1', [job.id])).rows[0].model_calls, 0);
  const thirdSeq = await event();
  for (let i = 0; i < 3; i++) await produceFilm(db, fake({ invalid: true }), await state(), signal, review);
  assert.equal((await state()).status, 'failed');
  assert.equal(Number((await state()).last_source_seq), secondSeq);
  assert.equal((await state()).failures, 3);
  assert.equal(Number((await db.pool.query('SELECT count(*) FROM crew_film_clips')).rows[0].count), 2);
  const aborted = new AbortController(); aborted.abort();
  const calls = (await state()).model_calls;
  await assert.rejects(produceFilm(db, fake(drawing), await state(), aborted.signal));
  assert.equal((await state()).model_calls, calls);
  await db.pool.query("UPDATE crew_film_jobs SET status='running',failures=0 WHERE job_id=$1", [job.id]);
  const stopping = new AbortController();
  let recovered = false;
  const model = { model: 'synthetic-test-provider', async call(options) {
    recovered = true; assert.ok(Number((await state()).last_source_seq) < thirdSeq);
    await options.before(); stopping.abort(); options.signal.throwIfAborted(); return [];
  } };
  await runFilmWorker(db, model, stopping.signal);
  assert.ok(recovered);
  assert.equal(Number((await state()).last_source_seq), secondSeq);
  await db.pool.query('UPDATE crew_film_jobs SET model_calls=32 WHERE job_id=$1', [job.id]);
  await produceFilm(db, fake(continuation), await state(), signal, review);
  assert.equal((await state()).error_code, 'film_budget_exhausted');
  assert.equal((await state()).model_calls, 32);
  assert.equal((await db.pool.query('SELECT status FROM generation_jobs WHERE id=$1', [job.id])).rows[0].status, 'pending');
});
