# 工作台运行与验收

## 本地资源模式

```bash
make workbench
```

默认地址为 `http://localhost:8090`，口令显示在启动终端，数据保存在 `artifacts/workbench/`。本地模式执行可信命令，工位按任务保留文件。shell 命令经过统一队列，模型请求独立调度。

| 参数 | 默认值 | 用途 |
| --- | --- | --- |
| --tool-concurrency | 至多 2，按 CPU 数取初值 | 同时执行的 shell 命令上限 |
| --tool-threads | 至多 2，按 CPU 数取初值 | 支持运行库的线程预算 |
| --tool-memory-mb | 512 | 单命令内存准入估计 MiB；cgroup 模式同时作为硬上限 |
| --cgroup | 关闭 | systemd 用户服务与 cgroup v2 托管 |
| --tool-pids | 128 | cgroup 单命令进程与线程总数上限 |
| --tool-cpu-percent | 0 | CPU 时间配额，100 为一个核心；需要 cpu 委派 |
| --local-workspace-root | 空 | Harness 共用目录的可信根路径，单租户本地模式 |
| --host-reserve-mb | 1024 | 主机可用内存预留 MiB |
| --port | 8090 | 工作台端口 |
| --data-dir | artifacts/workbench | 持久数据目录 |

点击“运行三项数据任务”生成三个独立批次，每项处理 20 万条确定性样例记录。页面显示真实 CPU、可用内存、运行/等待数、进程组 RSS 与排队原因。完成后打开 JSON 报告、浏览归档与脚本，也可编辑文件。

排队取消保留 `CANCELED` 回执；执行中取消会清理进程组并保留结果未知提示，便于核对已发生的文件修改。退出服务使用 Ctrl+C，正常关闭会等待工具清理。指标范围、线程设置与崩溃处理见[资源执行设计](RESOURCE_EXECUTION.md)。

## 内核托管与 Harness 演示

```bash
mkdir -p artifacts/harness-workspaces
make workbench WORKBENCH_ARGS="--cgroup --port 8093 --data-dir artifacts/harness-classroom --local-workspace-root artifacts/harness-workspaces --tool-concurrency 2 --tool-threads 1 --tool-memory-mb 128 --host-reserve-mb 256"
```

打开 <http://localhost:8093>，在另一个终端运行 `node adapters/superagent/demo.mjs`，首次使用先按[适配说明](../../adapters/superagent/README.md)安装锁定依赖。三个 Harness 工位通过官方工具管线提交预设数据任务，页面显示执行与等待、内核内存和进程/线程数、工具输出及退出码。点击“浏览目录”打开 `report.json`。

本机 WSL 用户服务已委派 memory/pids。服务通过 `clone3` 在命令执行前应用内核限额，并清理退出或取消命令的全部后代。CPU 配额需要 cpu 控制器委派；默认值 0 沿用系统配置。外部工作目录由 Harness 保管，工作台提供共用文件访问与回执展示。

## 模型任务

服务端环境变量为 `AGENTCLOUD_MODEL_URL`、`AGENTCLOUD_WORKBENCH_MODEL` 和 `AGENTCLOUD_MODEL_API_KEY`。使用提供工具调用能力的 OpenAI 兼容接口，模型地址按已有接口路径配置。凭据通过服务端环境注入。

登录后新建工位、选择代码任务模板，并将执行方式设为“真实模型”。工具循环支持文件读写与 shell，保留模型请求、工具身份与任务结果。`--rehearsal` 使用预设回复，每轮六秒，用于离线验证模型等待与工具阶段。

## 有状态槽位模式

```bash
make workbench WORKBENCH_ARGS="--slots 2 --rehearsal --port 8093 --data-dir artifacts/stateful-classroom"
```

此模式验证工位准入、v2 自动存档、恢复和文件连续性，使用独立数据目录。`--manual` 配合 `--slots` 可演示手动休眠与恢复。本地后端的快照保真度为 VOLUMES；Substrate MEMORY 进程恢复使用对应后端验收。

## 自动验收

```bash
make check
make demo
node scripts/workbench_browser.mjs
node scripts/workbench_browser.mjs --shared
node scripts/workbench_browser.mjs --resources
python3 scripts/cgroup_run.py -- python3 scripts/resource_acceptance.py --browser
```

基础三条浏览器路径分别覆盖文件连续性、有状态共享配额和本地资源队列；各自产生报告与桌面/手机截图。资源验收还检查真实数据报告、队列等待和进程组清理。cgroup 验收覆盖内核清理、官方 Harness 工具管线和两条资源浏览器路径。Course CI 保存原始产物。

[三分钟演示](DEMO.md) · [资源验收记录](../evidence/workbench-resources.json) · [课程证据索引](EVIDENCE.md)
