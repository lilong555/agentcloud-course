import { Context, Service } from '@deepseek-ai/cordis';
import SystemPrompt from '@deepseek-ai/dsh-system-prompt';
import { ToolRuntime, defineTool } from '@deepseek-ai/dsh-tools';
import { readFile } from 'node:fs/promises';
import { assess } from './rules.mjs';

const versions = ['initial', 'final'];

// 第一关。运行记录由宿主选择，模型只看到两份可用的样本名。
export class OrchardService extends Service {
  constructor(ctx) {
    super(ctx, 'orchard');
  }

  async check(version, signal) {
    if (!versions.includes(version)) throw new RangeError('未知样本');
    const url = new URL('../records/' + version + '.json', import.meta.url);
    const { events } = JSON.parse(await readFile(url, { encoding: 'utf8', signal }));
    return { version, ...assess(events) };
  }
}

// 第二关。声明验收依据，同时观察工具的最终执行结果。业务失败与工具报错分列。
export const audit = {
  name: 'orchard-audit',
  inject: ['systemPrompt', 'tools'],
  apply(ctx, { entries }) {
    ctx.systemPrompt.section({
      name: 'orchard-check', order: 100,
      text: '你是游戏验收员。请用 check_round 核对指定版本。照实报告检查数、失败步骤和可见现象。只引述记录中的状态和分数，省略位置推测与原因。使用纯文本。',
    });
    ctx.on('tools/result', (exec, result) => {
      if (exec.name !== 'check_round') return;
      const passed = result.isError ? null : JSON.parse(result.value).passed;
      entries.push({ callId: exec.callId, tool: exec.name, toolError: result.isError, passed });
    });
  },
};

// 第三关。参数校验、取消信号、执行和卸载均走 Harness 的工具管线。
export const roundTool = {
  name: 'orchard-round-tool',
  inject: ['orchard', 'tools'],
  apply(ctx) {
    ctx.tools.register(defineTool({
      name: 'check_round',
      description: '按任务书核验一次桌面与触屏回放。initial 为生成稿，final 为交付稿。',
      parameters: { version: { type: 'string', enum: versions, required: true } },
      output: { schema: { type: 'string' }, render: (_, text) => [{ type: 'text', text }] },
      async execute({ version }, exec) {
        return JSON.stringify(await ctx.orchard.check(version, exec.signal));
      },
    }));
  },
};

export async function mount() {
  const ctx = new Context();
  const entries = [];
  try {
    await ctx.plugin(OrchardService);
    await ctx.plugin(SystemPrompt, {});
    await ctx.plugin(ToolRuntime);
    const monitor = ctx.plugin(audit, { entries });
    await monitor;
    const tool = ctx.plugin(roundTool);
    await tool;
    return { ctx, entries, tool, monitor };
  } catch (error) {
    await ctx.fiber.dispose();
    throw error;
  }
}
