import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { basename, isAbsolute, relative, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export const name = 'agentcloud-dsh-tools';
export const inject = ['tools'];
const identity = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 32);
const terminal = receipt => !['QUEUED', 'RUNNING'].includes(receipt.status);

export function createAdapter(config, workingDirectory) {
  const origin = new URL(config.url || 'http://127.0.0.1:8092');
  if (!['http:', 'https:'].includes(origin.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) || origin.username || origin.password) {
    throw new Error('本地目录适配使用同机 loopback 服务地址');
  }
  const active = new Map();
  let disposed = false;

  async function request(path, token, body) {
    const response = await fetch(new URL(path, origin), {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    const result = await response.json();
    if (!response.ok) throw new Error(`${result.error?.code || response.status}: ${result.error?.message || 'AgentCloud 请求失败'}`);
    return result;
  }

  async function run(args, exec, signal) {
    signal.throwIfAborted();
    const rawDirectory = exec.agent
      ? await workingDirectory.ensure(exec.agent, signal)
      : config.directory;
    if (!rawDirectory || !isAbsolute(rawDirectory) || !config.workspaceRoot) throw new Error('需要可信工作区根目录和当前工位目录');
    const [directory, root] = await Promise.all([realpath(rawDirectory), realpath(config.workspaceRoot)]);
    const location = relative(root, directory);
    if (!location || location === '..' || location.startsWith('..' + sep) || isAbsolute(location)) throw new Error('当前工位位于可信根目录之外');
    const tokenFile = config.tokenFile || process.env.AGENTCLOUD_TOKEN_FILE;
    if (!tokenFile) throw new Error('请通过 tokenFile 或 AGENTCLOUD_TOKEN_FILE 配置访问口令文件');
    const token = (await readFile(tokenFile, 'utf8')).trim();
    const sessionID = 'dsh-' + identity(directory);
    const toolID = 'call-' + identity(directory, String(exec.agent?.session?.id || 'direct'), String(exec.callId));
    const session = await request('/v1/sessions', token, {
      session_id: sessionID, workspace_id: sessionID, mode: 'external',
      display_name: Array.from(basename(directory)).slice(0, 60).join(''), local_directory: directory,
    });
    signal.throwIfAborted();
    const path = `/v1/sessions/${sessionID}/tools/${toolID}`;
    let receipt;
    try {
      // Observe the durable acceptance before sending cancellation. An aborted
      // HTTP response alone says nothing about whether the command was accepted.
      receipt = await request(`/v1/sessions/${sessionID}/tools`, token, {
        tool_op_id: toolID, epoch: session.epoch, kind: 'shell',
        command: "exec /bin/bash -c '" + args.command.replaceAll("'", "'\\''") + "'", timeout_ms: args.timeout_ms ?? 30000,
      });
      let canceled = false;
      const deadline = Date.now() + 620000; // server queue 5 min + execution 5 min + cleanup
      while (!terminal(receipt)) {
        if (signal.aborted && !canceled) {
          receipt = await request(path + '/cancel', token, {});
          canceled = true;
          if (terminal(receipt)) break;
        }
        if (Date.now() >= deadline) throw new Error('工具观察超时，请查询原操作回执');
        await delay(100);
        receipt = await request(path, token);
      }
    } catch (error) {
      throw new Error(`AgentCloud ${sessionID}/${toolID}: ${error.message}；请按原身份查询回执后继续。`, { cause: error });
    }
    if (receipt.status === 'OUTCOME_UNKNOWN') throw new Error(`AgentCloud ${sessionID}/${toolID}: 执行结果待核对，${receipt.error || '请读取原回执'}`);
    return JSON.stringify({ session_id: sessionID, tool_op_id: toolID, ...receipt });
  }

  const definition = {
    name: 'bash',
    description: '在当前工位运行有时限的前台命令。AgentCloud 按资源预算排队，返回输出、退出码、实际资源和持久回执。命令结束时清理其子进程。',
    parameters: {
      type: 'object', properties: {
        command: { type: 'string', description: '要执行的 shell 命令' },
        description: { type: 'string', description: '操作的简短说明' },
        timeout_ms: { type: 'integer', minimum: 1, maximum: 300000, description: '命令执行期限，默认 30000 毫秒；排队单独计时' },
      }, required: ['command'], additionalProperties: false,
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    async execute(args, exec) {
      if (disposed) throw new Error('AgentCloud 工具适配已停止');
      if (!args || typeof args.command !== 'string' || !args.command || args.command.length > 65536) throw new Error('command 需要为有效命令');
      const timeout = args.timeout_ms ?? 30000;
      if (!Number.isInteger(timeout) || timeout < 1 || timeout > 300000) throw new Error('timeout_ms 需要在 1～300000 之间');
      const controller = new AbortController();
      const signal = AbortSignal.any([exec.signal, controller.signal]);
      const result = run(args, exec, signal);
      active.set(controller, result);
      try { return await result; } finally { active.delete(controller); }
    },
  };
  return {
    definition,
    async dispose() {
      disposed = true;
      const pending = [...active.entries()];
      for (const [controller] of pending) controller.abort();
      await Promise.allSettled(pending.map(([, result]) => result));
    },
  };
}

export function apply(ctx, config) {
  const adapter = createAdapter(config, ctx.get('workingDirectory'));
  ctx.tools.register(adapter.definition);
  ctx.effect(() => () => adapter.dispose());
}
