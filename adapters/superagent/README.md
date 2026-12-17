# DeepSeek Harness 工具适配

将 Harness 的前台 `bash` 工具提交到 AgentCloud 资源队列。工作目录共用，执行回执包含退出码、输出、资源统计与清理结果。

固定依赖为 Harness `0.2.1-alpha.2`、Cordis `4.0.5-alpha.1`，对应 SuperAgent 提交 `8c32a9dc5d72c033816c6a8110b37f40cf94fba4`。`package-lock.json` 固定传递依赖。

## 三任务演示

在仓库根目录执行，需要 Node.js 24、Python 3、Go 与支持 memory/pids 委派的 systemd 用户服务：

```bash
npm ci --prefix adapters/superagent --ignore-scripts --no-audit --no-fund --fetch-retries=1
mkdir -p artifacts/harness-workspaces
make workbench WORKBENCH_ARGS="--cgroup --port 8093 --data-dir artifacts/harness-classroom --local-workspace-root artifacts/harness-workspaces --tool-concurrency 2 --tool-threads 1 --tool-memory-mb 128 --host-reserve-mb 256"
```

打开 <http://localhost:8093>，使用启动终端显示的口令登录。在另一个终端执行：

```bash
node adapters/superagent/demo.mjs
```

三个预设命令通过官方 `ToolRuntime` 并行提交，各处理 20 万条样例记录。工作台展示两项执行、一项等待；选择工位查看回执，点击“浏览目录”打开 `report.json`。成果写入 `artifacts/harness-workspaces/`，演示记录位于 `artifacts/harness-demo/report.json`。重复演示生成新的操作身份，保留原回执。

演示输入来自预设工具调用。真实模型驱动的完整 SuperAgent Ticket、准备命令、长期 jobs 和子 Agent preset 覆盖属于后续接入验收。

`demo.mjs` 支持 `--url`、`--token-file`、`--workspace-root`、`--output`。访问口令从文件读取。

## 接入 Harness 实验配置

在锁定版本的 Harness 环境安装本目录，将独立实验 preset 中原 `@deepseek-ai/dsh-tool-bash` 注册项替换为以下插件项。沿用宿主的 `tools` 与 `workingDirectory` 服务：

```yaml
- id: agentcloud-bash
  name: /absolute/path/agentcloud-course/adapters/superagent/index.mjs
  config:
    url: http://127.0.0.1:8093
    tokenFile: /absolute/path/agentcloud-course/artifacts/harness-classroom/access-token
    workspaceRoot: /absolute/path/agentcloud-course/artifacts/harness-workspaces
```

配置路径替换为本机绝对路径。Agent Session 工作目录须为 `workspaceRoot` 内的独立子目录；插件调用 `workingDirectory.ensure(agent, signal)` 获取实际目录。AgentCloud 使用同一 `--local-workspace-root`，配置单个可信租户。独立实验 preset 使用唯一一个名为 `bash` 的工具定义。

前台命令默认执行期限 30 秒，上限 300 秒，排队另计五分钟。调用结束后清理其子进程；跨调用存活的开发服务按长期 jobs 接入计划管理。工具环境使用 AgentCloud 的 PATH 与线程参数，模型凭据由 Harness 持有。

## 生命周期

- 工位身份来自规范化目录；工具身份来自目录、Harness Session ID 与 `callId`。重复调用返回原回执，变更输入需要新身份。
- 文件与 shell 指向同一目录。目录创建、版本管理与回收由 Harness 负责；外部目录存档恢复返回 `external_workspace_lifecycle`。
- 取消先观察持久接受结果，再提交取消并等待终态。插件关闭会取消自身尚在执行和排队的调用。
- 网络异常返回原工位与工具身份供查询；自动执行重试关闭。
- 运行中断保留 `OUTCOME_UNKNOWN` 与工作区供人工核对。

## 自动验收

```bash
make build
python3 scripts/cgroup_run.py -- python3 scripts/resource_acceptance.py
```

真实 Cordis 与 `ToolRuntime` 验收覆盖共享文件、全局排队、排队取消、重复身份、输入冲突、插件卸载清理和工作台回执。内核测试覆盖硬限额、OOM、脱离进程组的子进程、协调器崩溃及重启清理。报告在 `artifacts/resource-acceptance/`。

[课程接入说明](../../docs/course/SUPERAGENT.md) · [资源执行设计](../../docs/course/RESOURCE_EXECUTION.md)
