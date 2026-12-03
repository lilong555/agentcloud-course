# DeepSeek SuperAgent：参考与接入方案

**DeepSeek SuperAgent 提供主动处理研发任务的研究原型；AgentCloud 提供工位、执行槽位、状态恢复和成本感知调度。接入目标是让多项研发任务共享可恢复的执行环境。**

## 公开项目与现有机制

核对来源为 DeepSeek 官方组织下的 [dsh-superagent-prototype](https://github.com/deepseek-ai/dsh-superagent-prototype) 与 [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)，资料查阅日期为 2026-12-03。

SuperAgent 以 Harness bundle 形式围绕一个 GitHub 仓库处理任务，接收 GitHub 及可选飞书事件。每个 Ticket 有独立 Executor Session 与工作目录。Executor 默认使用操作者的系统账号权限执行，长 shell 命令可以转后台。

其 Worker slot 覆盖准备与活跃执行阶段。后台 shell 或子任务仍在运行时通常继续占位；向人交付 ready、question、blocked 或 failed 状态时释放逻辑 Worker slot，部分评审用后台任务可继续保留。关闭与重启流程包含清理和 recovery note 接续。

这些机制以源码中的 [execution](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/003-execution.md) 和 [architecture](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/007-architecture.md) 为依据。项目迭代时应再次核对所接入的提交。

## 在 AgentCloud 中的对应关系

| SuperAgent 概念 | AgentCloud 接入点 | 核验内容 |
| --- | --- | --- |
| Ticket / Executor Session | 持久工位与后台任务身份 | 一个任务的目录、回执和返回需求持续关联 |
| shell / 文件工具 | 工位工具 API 与执行环境 | 原操作 ID、epoch、输出与失败状态 |
| 等待模型回复 | 协调器持久模型请求 | 运行时位于沙箱外的请求在休眠期间继续接收结果 |
| 人工评审等待 | 稳定等待观测与返回需求 | 等待阶段具备安全点，下一轮任务可恢复 |
| Worker slot | 保留 SuperAgent 的任务并发约束 | 单独记录逻辑并发与 AgentCloud 执行配额 |
| 后台命令与子任务 | 安全点判断、隔离执行与清理 | 活跃工具完成、取消和重启后均有明确状态 |

执行资源计量包含沙箱进程、驻留内存、快照存储及协调器开销。逻辑 slot 描述并发许可；物理资源使用由对应进程和执行后端采样。

## 可实施的接入步骤

1. 固定 Harness 与 SuperAgent 提交，在独立测试仓库运行一个受控 Ticket，记录生命周期、后台命令和清理行为。
2. 实现工具适配层：将文件和 shell 操作交给 AgentCloud 工位，保留任务、请求与工具身份。模型请求由沙箱外的协调器持久接收。
3. 暴露等待与活跃工具信号。在工具安全点验证存档，让待执行任务取得槽位；收到回复或人工操作后申请返回。
4. 用三个独立任务、两个执行槽位验收准入、等待让位、恢复、取消与服务重启。保存每项任务的测试输出和文件摘要。
5. 采集每个沙箱的 RSS、驻留时间、快照字节数、恢复耗时与清理结果，并记录协调器和模型服务各自的资源。根据采样确定可优化的驻留环节。

## 当前交付状态

AgentCloud 工作台使用自身任务执行器，已提供三种研发任务模板、固定修复、离线预设回复与真实模型配置入口。离线演练通过真实工具和生命周期呈现共享槽位流程。

SuperAgent 的工具适配、真实运行与物理资源采集属于后续接入工作。当前资料提供公开架构依据与验收计划；实际效果随接入版本、运行环境和原始记录归档。

[产品故事](PRODUCT_STORY.md) · [工作台验收](WORKBENCH.md) · [课程计划](PROJECT.md)
