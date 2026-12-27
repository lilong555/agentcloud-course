// 第四关。离线可验收两份真实浏览器记录，--live 时由 cannlab 的模型调用同一工具。
import { renderPrompt } from '@deepseek-ai/dsh-system-prompt';
import { mount } from './plugins.mjs';

const model = 'Qwen4-35B-A3B';
const live = process.argv.includes('--live');

async function qwen(instructions, input, tools) {
  const body = {
    model, instructions, input, temperature: 0, store: false, max_output_tokens: 400,
    chat_template_kwargs: { enable_thinking: false },
  };
  if (tools) Object.assign(body, { tools, tool_choice: 'required', parallel_tool_calls: false });
  const response = await fetch('http://127.0.0.1:18440/v1/responses', {
    method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(60000), body: JSON.stringify(body),
  });
  if (!response.ok) throw Error('cannlab HTTP ' + response.status);
  const data = await response.json();
  if (data.status !== 'completed' || data.model !== model) throw Error('模型未完整响应');
  return data.output.filter(o => o.type === 'function_call' || o.type === 'message');
}

async function review(ctx, version) {
  const input = [{ role: 'user', content: '检查 ' + version + ' 版本，用一句中文说明结果。' }];
  const assembly = await ctx.systemPrompt.assemble();
  const prompt = renderPrompt(assembly);
  const tools = ctx.tools.schemas().map(schema => ({ type: 'function', ...schema }));
  let call = { name: 'check_round', arguments: JSON.stringify({ version }), call_id: 'offline-' + version };
  if (live) {
    const replies = await qwen(prompt, input, tools);
    if (replies.length !== 1 || replies[0].type !== 'function_call') throw Error('需要一次函数调用');
    call = replies[0];
  }
  const args = JSON.parse(call.arguments);
  if (call.name !== 'check_round' || args?.version !== version) throw Error('模型选择了错误的样本或工具');
  const outcome = await ctx.tools.execute({
    name: call.name, callId: call.call_id, arguments: args, signal: AbortSignal.timeout(3000),
  });
  if (outcome.isError) throw Error('工具执行失败，请核对参数及记录文件');
  const verdict = JSON.parse(outcome.value);
  if (!live) return { verdict };
  input.push({ type: 'function_call', name: call.name, arguments: call.arguments, call_id: call.call_id },
    { type: 'function_call_output', call_id: call.call_id, output: outcome.value });
  const answer = await qwen(prompt, input);
  const summary = answer.flatMap(o => o.content ?? []).filter(c => c.type === 'output_text')
    .map(c => c.text).join('').trim();
  if (!summary) throw Error('模型缺少验收摘要');
  return { verdict, summary };
}

const { ctx, entries } = await mount();
try {
  const initial = await review(ctx, 'initial');
  const final = await review(ctx, 'final');
  console.log(JSON.stringify({ mode: live ? model : 'offline', initial, final, entries }, null, 2));
  // 采纳条件由工具判断。负例用于确认已知错误仍能被发现。
  if (initial.verdict.passed || !final.verdict.passed) process.exitCode = 1;
} finally {
  await ctx.fiber.dispose();
}
