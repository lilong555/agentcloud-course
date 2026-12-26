import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';

export const budget = { physicalCalls: 40, reportedTokens: 100000, repairRounds: 2, concurrency: 2, timeoutMs: 90_000 };
export interface NativeTool { type: 'function'; name: string; description: string; parameters: Record<string, unknown>; strict: boolean }
export interface ModelRecord {
  sequence: number; durationMs: number; status?: number; requestId?: string; tokens: number | null; code?: string;
  inputTokens?: number; outputTokens?: number; cachedInputTokens?: number;
}
export type ModelInput = Record<string, unknown>;
// A compact layout or verdict should not consume an entire source-code response on malformed output.
function outputLimit(tools: NativeTool[], maximum = 8192) {
  if (tools.length !== 1) return maximum;
  const name = tools[0].name;
  if (name.startsWith('plan_')) return Math.min(1200, maximum);
  if (name === 'paint_scene') return Math.min(2600, maximum);
  if (['delegate_task', 'deliver_draft', 'submit_visual_review'].includes(name)) return Math.min(1024, maximum);
  return maximum;
}
export class WorkError extends Error {
  readonly code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}

const count = z.int().nonnegative().nullish();
const responseSchema = z.looseObject({ output: z.array(z.looseObject({ type: z.string() })), id: z.string().optional(),
  status: z.string().optional(), usage: z.object({ total_tokens: count, input_tokens: count, output_tokens: count,
    input_tokens_details: z.object({ cached_tokens: count }).nullish(),
  }).nullish(),
});

export function createModel(base: string, key: string, model: string,
  settings: { timeoutMs?: number; maxOutputTokens?: number; retries?: number } = {}) {
  const url = new URL(`${base.replace(/\/$/, '')}/responses`);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('模型服务地址格式无效');
  async function call(options: {
    instructions: string; input: ModelInput[]; tools: NativeTool[]; signal: AbortSignal; before: () => Promise<number>;
    record: (record: ModelRecord) => Promise<void>;
  }) {
    let retryInput = options.input;
    for (let retry = 0; ; retry++) {
      const sequence = await options.before();
      const started = performance.now();
      const log: ModelRecord = { sequence, durationMs: 0, tokens: null };
      let output: ModelInput[] | undefined;
      let error: WorkError | undefined;
      let retryable = false;
      const requestTimeout = AbortSignal.timeout(settings.timeoutMs ?? budget.timeoutMs);
      try {
        const response = await fetch(url, { method: 'POST', redirect: 'error',
          signal: AbortSignal.any([options.signal, requestTimeout]),
          headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, instructions: options.instructions, input: retryInput, tools: options.tools,
            tool_choice: 'required', parallel_tool_calls: false, temperature: 0.25, chat_template_kwargs: { enable_thinking: false }, max_output_tokens: outputLimit(options.tools, settings.maxOutputTokens), store: false,
          }),
        });
        log.status = response.status;
        const id = response.headers.get('x-request-id');
        if (id && /^[a-z0-9._-]{1,120}$/i.test(id)) log.requestId = id;
        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined);
          retryable = response.status === 429 || response.status >= 500;
          error = new WorkError(`model_http_${response.status}`, `模型接口返回 HTTP ${response.status}`);
        } else {
          const parsed = responseSchema.safeParse(await response.json().catch(() => null));
          if (!parsed.success) throw new WorkError('invalid_model_response', '模型响应缺少有效的 Responses 输出');
          const body = parsed.data;
          if (!log.requestId && body.id && /^[a-z0-9._-]{1,120}$/i.test(body.id)) log.requestId = body.id;
          const usage = body.usage;
          if (usage?.input_tokens != null) log.inputTokens = usage.input_tokens;
          if (usage?.output_tokens != null) log.outputTokens = usage.output_tokens;
          if (usage?.input_tokens_details?.cached_tokens != null) log.cachedInputTokens = usage.input_tokens_details.cached_tokens;
          log.tokens = usage?.total_tokens ?? (log.inputTokens !== undefined && log.outputTokens !== undefined
            ? log.inputTokens + log.outputTokens : null);
          if (body.status === 'incomplete') {
            retryable = true;
            throw new WorkError('model_output_incomplete', '模型输出超出单次预算或未完成');
          }
          output = body.output.filter(item => item.type === 'function_call' || item.type === 'message'
            || (item.type === 'reasoning' && typeof item.encrypted_content === 'string'));
        }
      } catch (failure) {
        if (failure instanceof WorkError) error = failure;
        else {
          retryable = true;
          error = requestTimeout.aborted ? new WorkError('model_request_timeout', '模型单次响应超时') : new WorkError('model_network_error', '连接模型失败');
        }
      } finally {
        log.durationMs = Math.round(performance.now() - started);
        if (error) log.code = error.code;
        await options.record(log);
      }
      options.signal.throwIfAborted();
      if (output) return output;
      if (!retryable || retry >= (settings.retries ?? 2)) throw error ?? new WorkError('model_empty', '模型响应无有效内容');
      if (error?.code === 'model_request_timeout' || error?.code === 'model_output_incomplete') {
        retryInput = [...options.input, { role: 'developer', content: 'The last request did not complete. No tool calls from that request were executed. Continue from the acknowledged workspace state. Return one small complete tool call. For code changes, split the work into focused patches or a small local module, then continue in later calls. Avoid repeating completed edits.' }];
      }
      await delay(500 * 2 ** retry, undefined, { signal: options.signal });
    }
  }
  return { call, model };
}
export type Model = ReturnType<typeof createModel>;
