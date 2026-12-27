import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import type { Browser, BrowserServer, BrowserContext } from 'playwright';
import type { Viewport } from '@arcadeforge/contracts';

interface Instance {
  server: BrowserServer;
  browser: Browser;
  directory: string;
  uses: number;
}
class ContextTimeout extends Error {}
async function openContext(browser: Browser, viewport: Viewport, timeoutMs: number) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      browser.newContext({ serviceWorkers: 'block', viewport, deviceScaleFactor: 1, acceptDownloads: false }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new ContextTimeout('创建独立试玩环境超时')), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
async function launch(sandbox: boolean): Promise<Instance> {
  const directory = await mkdtemp(join(tmpdir(), 'arcadeforge-verify-'));
  const env: Record<string, string> = { HOME: directory, TMPDIR: directory, PATH: process.env.PATH ?? '/usr/bin:/bin' };
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH;
  let server: BrowserServer | undefined;
  try {
    server = await chromium.launchServer({
      host: '127.0.0.1',
      headless: true,
      chromiumSandbox: sandbox,
      timeout: 10000,
      env,
    });
    const browser = await chromium.connect(server.wsEndpoint(), { timeout: 5000 });
    return { server, browser, directory, uses: 0 };
  } catch (error) {
    await server?.kill().catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

// The service serializes games and film reviews. A lease holds one clean, nonpersistent
// context. Keep an idle process only after a successful sandboxed run with no open contexts.
export class VerificationBrowser {
  private instance?: Instance;
  private idle?: ReturnType<typeof setTimeout>;
  private closing: Promise<void> = Promise.resolve();
  private active = false;
  constructor(
    readonly sandbox: boolean,
    private readonly idleMs = 15000,
    private readonly limit = 6,
    private readonly contextMs = 6000,
  ) {}
  get pid() {
    return this.instance?.server.process().pid;
  }
  async close() {
    clearTimeout(this.idle);
    const instance = this.instance;
    if (!instance) return this.closing;
    this.instance = undefined;
    this.closing = (async () => {
      await instance.server.kill().catch(() => undefined);
      await rm(instance.directory, { recursive: true, force: true });
    })();
    return this.closing;
  }
  async open(viewport: Viewport, signal?: AbortSignal) {
    if (this.active) throw new Error('验证浏览器正在使用');
    this.active = true;
    clearTimeout(this.idle);
    try {
      await this.closing;
      if (this.instance && !this.instance.browser.isConnected()) await this.close();
      // A process that disconnected during handoff can be replaced before any game is run.
      for (let i = 0; i < 2; i++) {
        signal?.throwIfAborted();
        const warm = Boolean(this.instance);
        const instance = (this.instance ??= await launch(this.sandbox));
        try {
          signal?.throwIfAborted();
          const context = await openContext(instance.browser, viewport, this.contextMs);
          signal?.throwIfAborted();
          instance.uses++;
          return context;
        } catch (error) {
          await this.close();
          if (!warm || i || signal?.aborted || error instanceof ContextTimeout) throw error;
        }
      }
      throw new Error('无法建立独立的试玩环境');
    } catch (error) {
      this.active = false;
      throw error;
    }
  }
  async release(context: BrowserContext, success: boolean) {
    const instance = this.instance;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!instance || !this.sandbox || !success || instance.uses >= this.limit || !this.idleMs)
        return await this.close();
      const clean = await Promise.race([
        context.close().then(
          () => true,
          () => false,
        ),
        new Promise<false>((resolve) => {
          timeout = setTimeout(() => resolve(false), 1200);
        }),
      ]);
      if (!clean || !instance.browser.isConnected() || instance.browser.contexts().length) return await this.close();
      this.idle = setTimeout(() => {
        void this.close().catch(() => undefined);
      }, this.idleMs);
      this.idle.unref();
    } finally {
      clearTimeout(timeout);
      this.active = false;
    }
  }
}
