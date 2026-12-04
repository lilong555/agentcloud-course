# 三分钟课堂演示

## 演示准备

```bash
make workbench WORKBENCH_ARGS="--cgroup --port 8094 --data-dir artifacts/cgroup-classroom --tool-concurrency 2 --tool-threads 1 --tool-memory-mb 128 --host-reserve-mb 256"
```

访问 `http://localhost:8094`，使用启动终端中的口令。参数为课堂演示预算，真实部署根据电脑和命令占用配置。演示使用确定性样例数据与预设处理脚本，适合离线重复运行。

## 0:00—0:35 交代用户场景

“一个人可以同时让多个 Agent 做研发和数据工作。模型请求在远端处理，电脑承担实际的测试、构建和文件处理。我们关注这些工具同时启动时的资源分配，以及用户如何看清任务进展。”

指向工作台的环境 CPU、可用内存与命令并发预算。说明这些值来自实际采样。

## 0:35—1:30 启动三个任务

点击“运行三项数据任务”。每个任务生成 20 万条样例记录，完成排序、压缩和独立校验。

“两条命令获得预算，第三条等待。这里记录各命令的内核内存占用，也说明正在等待什么。任务在服务端推进，我可以切换工位查看进度。”

观察等待任务在预算释放后开始执行。显示时间线及任务输出。

## 1:30—2:15 验收实际成果

选择已完成工位，点击“查看成果”。打开 `report.json`，指出记录数、`checks_passed`、归档文件大小与 SHA-256。展开任务步骤，查看 内核内存峰值、CPU 时间和执行范围清理状态。

“每个任务都有文件和回执。现在看到的资源数据来自这次执行，数据校验来自实际文件处理。”

## 2:15—3:00 展示课程交付

刷新页面，确认工位和成果仍存在。需要展示文件连续性时，点击“存档并继续”，核对同一报告的摘要。

“课程需求、设计和验收通过 Issue #34、#35 与仓库材料关联。工具按统一预算执行，内核负责限制内存和进程数量。DeepSeek Harness 的前台工具已接入同一执行层，可查询命令和文件成果。后续交付完整模型 Ticket、长期后台任务和用户试用记录。”

[资源设计与验收映射](RESOURCE_EXECUTION.md) · [公开验收记录](../evidence/workbench-resources.json) · [需求追溯](TRACEABILITY.md)

## 官方 Harness 工具演示

按[适配器说明](../../adapters/superagent/README.md)启动 8093 工作台，登录后在另一终端执行 `node adapters/superagent/demo.mjs`。沿用上述四步讲解，选择 Harness 工位查看工具回执，点击“浏览目录”读取 `report.json`。外部目录的文件与版本由 Harness 管理。

开场说明：“这三条预设命令通过 DeepSeek 官方 Harness 工具管线提交。AgentCloud 接收工具请求，按统一预算安排执行，再将输出和资源记录返回。完整的模型自主任务将沿这条工具链继续接入。”

## 可选演示

`make workbench WORKBENCH_ARGS="--slots 2 --rehearsal --port 8091 --data-dir artifacts/stateful-classroom"` 演示三项研发任务共享两执行配额及 v2 存档恢复。预设回复每轮等待六秒，文件操作和生命周期实际执行。
