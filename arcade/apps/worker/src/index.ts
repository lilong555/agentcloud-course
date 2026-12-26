import { setTimeout as delay } from 'node:timers/promises';
import { createDatabase } from '@arcadeforge/db';
import { objectStoreFromEnv, requireEnv } from '@arcadeforge/storage';
import { budget, createModel, WorkError } from './model.js';
import { claimJob, recover } from './job-state.js';
import { runJob } from './harness.js';
import { runFilmWorker } from './crew-film.js';

async function main() {
  const shutdown = new AbortController();
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => shutdown.abort(new WorkError('worker_stopping', '执行器已停止，请重试任务')));
  if (process.env.CANNLAB_ENABLED !== 'true') {
    console.log('Worker 待配置授权模型，首页与试玩仍可使用');
    while (!shutdown.signal.aborted) await delay(60000, undefined, { signal: shutdown.signal }).catch(() => undefined);
    return;
  }
  const endpoint = process.env.CANNLAB_DOCKER === 'true' ? 'http://cannlab:18440/v1' : 'http://127.0.0.1:18440/v1';
  const modelName = 'Qwen4-35B-A3B';
  const key = process.env.CANNLAB_API_KEY ?? '';
  const db = createDatabase(requireEnv('DATABASE_URL'));
  const storage = objectStoreFromEnv();
  const model = createModel(endpoint, key, modelName);
  const verifyUrl = requireEnv('VERIFIER_URL');
  const appHost = new URL(process.env.APP_ORIGIN ?? 'http://localhost:3000').hostname;
  const faultEmail = ['localhost', '127.0.0.1', '[::1]'].includes(appHost) ? process.env.ARCADEFORGE_FAULT_INJECTION_EMAIL?.toLowerCase() : undefined;
  const active = new Set<Promise<void>>();
  let filming: Promise<void> | undefined;
  const lock = await db.pool.connect();
  let held = false;
  lock.on('error', () => shutdown.abort(new WorkError('worker_lock_lost', '执行器数据库连接中断')));
  try {
    const { rows: [result] } = await lock.query<{ held: boolean }>('SELECT pg_try_advisory_lock(97460122) AS held');
    held = result.held;
    if (!held) throw new Error('已有 ArcadeForge Worker 持有执行锁');
    await recover(db, true);
    const filmModel = createModel(endpoint, key, modelName,
      { timeoutMs: 45_000, maxOutputTokens: 4200, retries: 0 });
    filming = runFilmWorker(db, filmModel, shutdown.signal).catch(error => {
      if (!shutdown.signal.aborted) { console.error(JSON.stringify({ filmWorker: 'failed', code: (error as { code?: string }).code })); }
    });
    console.log(JSON.stringify({ worker: 'ready', model: model.model, concurrency: budget.concurrency }));
    while (!shutdown.signal.aborted) {
      await recover(db, false);
      while (!shutdown.signal.aborted && active.size < budget.concurrency) {
        const job = await claimJob(db);
        if (!job) break;
        const running = runJob({ db, storage, model, verifyUrl, faultEmail }, job, shutdown.signal).catch(error => {
          console.error(JSON.stringify({ jobId: job.id, code: (error as { code?: string }).code, error: (error as Error).name }));
          shutdown.abort(error);
        }).finally(() => active.delete(running));
        active.add(running);
      }
      await delay(400, undefined, { signal: shutdown.signal }).catch(() => undefined);
    }
  } finally {
    if (!shutdown.signal.aborted) shutdown.abort(new WorkError('worker_stopping', '执行器已停止，请重试任务'));
    await Promise.allSettled(active);
    await filming;
    if (held) await lock.query('SELECT pg_advisory_unlock(97460122)').catch(() => undefined);
    lock.release();
    await db.close();
    storage.close();
  }
}

try { await main(); }
catch (error) {
  console.error(JSON.stringify({ worker: 'startup_failed', name: (error as Error).name, code: (error as { code?: string }).code }));
  process.exitCode = 1;
}
