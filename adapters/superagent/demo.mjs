#!/usr/bin/env node
// A reproducible foreground-tool demonstration using the official Harness runtime.
import { parseArgs } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { Context } from '@deepseek-ai/cordis';
import SystemPrompt from '@deepseek-ai/dsh-system-prompt';
import { ToolRuntime } from '@deepseek-ai/dsh-tools';
import * as plugin from './index.mjs';

const root = resolve(import.meta.dirname, '../..');
const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:8093' },
  'workspace-root': { type: 'string', default: join(root, 'artifacts/harness-workspaces') },
  'token-file': { type: 'string', default: join(root, 'artifacts/harness-classroom/access-token') },
  output: { type: 'string', default: join(root, 'artifacts/harness-demo') },
} });
const workspaceRoot = resolve(values['workspace-root']), output = resolve(values.output);
const runID = randomUUID(), controller = new AbortController();
const stop = () => controller.abort();
process.once('SIGINT', stop); process.once('SIGTERM', stop);
const kinds = ['billing', 'pagination', 'logs'];
const labels = ['计费数据校验', '接口记录归档', '日志质量汇总'];
const script = await readFile(join(root, 'internal/control/resource_demo.py'), 'utf8');
const calls = [];
await mkdir(workspaceRoot, { recursive: true });
await mkdir(output, { recursive: true });
console.log(`官方 Harness 前台工具演示 · 三项预设任务\n工作台：${values.url}`);

async function execute(kind, index) {
  const directory = join(workspaceRoot, labels[index]);
  await mkdir(directory, { recursive: true });
  const source = join(directory, 'resource_demo.py');
  try { await writeFile(source, script, { flag: 'wx' }); }
  catch (error) {
    if (error.code !== 'EEXIST' || await readFile(source, 'utf8') !== script) throw error;
  }
  const ctx = new Context();
  const prompt = ctx.plugin(SystemPrompt, {});
  const tools = ctx.plugin(ToolRuntime);
  let adapter;
  try {
    await prompt; await tools;
    adapter = ctx.plugin(plugin, { url: values.url, tokenFile: resolve(values['token-file']), workspaceRoot, directory });
    await adapter;
    console.log(`已提交：${labels[index]}`);
    const result = await ctx.tools.execute({ name: 'bash', callId: `${runID}-${kind}`,
      arguments: { command: `python3 resource_demo.py ${kind}`, timeout_ms: 120000 }, signal: controller.signal });
    if (result.isError) throw new Error(JSON.stringify(result.content));
    const receipt = JSON.parse(result.value);
    if (receipt.status !== 'COMPLETED' || receipt.result.exit_code !== 0 || !receipt.result.usage?.group_drained) {
      throw new Error(`请核对 ${receipt.session_id}/${receipt.tool_op_id}`);
    }
    const report = JSON.parse(await readFile(join(directory, 'report.json'), 'utf8'));
    const archive = await readFile(join(directory, 'records.csv.gz'));
    if (report.records !== 200000 || report.checks_passed !== 3 || createHash('sha256').update(archive).digest('hex') !== report.sha256) {
      throw new Error(`${kind} 成果核验失败`);
    }
    console.log(`已交付：${labels[index]} · ${report.records.toLocaleString()} 条记录 · 3 项校验通过`);
    return { task: kind, title: labels[index], receipt, report };
  } catch (error) {
    controller.abort();
    throw error;
  } finally {
    await adapter?.dispose(); await tools.dispose(); await prompt.dispose();
  }
}

try {
  for (const [index, kind] of kinds.entries()) calls.push(execute(kind, index));
  const results = await Promise.allSettled(calls);
  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length) throw new AggregateError(failed.map(r => r.reason), '演示中断，请查询原操作回执');
  const files = ['adapters/superagent/index.mjs', 'adapters/superagent/demo.mjs', 'adapters/superagent/package-lock.json', 'internal/control/resource_demo.py'];
  const digest = createHash('sha256');
  for (const path of files.sort()) digest.update(path + '\0').update(await readFile(join(root, path))).update('\0');
  await writeFile(join(output, 'report.json'), JSON.stringify({ status: 'passed', recorded_at: new Date().toISOString(),
    harness_version: '0.2.1-alpha.2', input_source: 'preset-foreground-tool-calls', source_files: files,
    source_sha256: digest.digest('hex'), tasks: results.map(r => r.value) }, null, 2) + '\n');
  console.log(`三项成果已保留；在工作台选择工位，点击“浏览目录”查看 report.json。\n运行记录：${join(output, 'report.json')}`);
} finally {
  process.off('SIGINT', stop); process.off('SIGTERM', stop);
}
