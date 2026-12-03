# DeepSeek SuperAgent 接入方案

DeepSeek 官方项目为 [dsh-superagent-prototype](https://github.com/deepseek-ai/dsh-superagent-prototype)，运行于 [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)。资料核对日期：2026-12-03。

## 官方机制

每个 Ticket 对应独立 Executor Session 和工作目录，命令以操作者系统账号执行。Worker 名额覆盖准备和活跃回合；后台 shell 或子 Agent 存活时通常继续占位。交付人工审核后，部分后台服务可继续运行并释放逻辑名额。关闭与重启包含清理和 recovery note。

Harness 提供 `tools/pre-execute`、`tools/execute`、`tools/post-execute` 扩展点，以及 shell、subprocess 和 jobs 服务。资源适配需要保持工具结果、取消和后台任务语义。依据：[执行说明](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/003-execution.md)、[Harness 架构](https://github.com/deepseek-ai/deepseek-harness/blob/main/docs/architecture.md)。

## AgentCloud 当前能力

本地资源模式提供 shell 全局队列、工位轮转、内存与压力准入、协作式线程设置、进程组 RSS 采样和持久回执。模型请求独立调度，数据演示已覆盖排队、处理、结果查询与正常关闭。设计与验收见[资源执行](RESOURCE_EXECUTION.md)。

有状态后端继续提供基于 Substrate 的 MEMORY 快照与成本感知调度。高密度历史实验沿用原运行环境与指标口径。

## 接入工作

1. 固定 Harness 与 SuperAgent 版本，在独立测试仓库记录单个 Ticket 的命令、子 Agent、后台服务与关闭行为。
2. 在工具/subprocess 层将执行提交到 AgentCloud，关联 Ticket、Session、工作目录和稳定工具 ID。文件与命令必须使用同一工作区。
3. 将准备命令、子 Agent 重工具和后台作业纳入资源归属；后台命令返回 job ID 后继续计入占用。工具查询和等待操作保持轻量。
4. 协调 SuperAgent `maxWorkers` 与工具并发预算，分别显示逻辑任务数和物理资源。先接前台命令，再接托管后台服务。
5. 使用 cgroup 支撑完整进程归属、硬配额和崩溃清理，验证取消与持久回执后再扩大任务规模。

当前工作台使用 AgentCloud 自身任务执行器；SuperAgent 适配与真实运行记录为待交付项。资源收益以实际命令、主机配置和完整运行记录验证。
