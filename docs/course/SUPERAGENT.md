# DeepSeek SuperAgent 工具接入

AgentCloud 提供 **Harness 前台 bash 工具适配、共用工作目录和 cgroup 执行管理**。三个预设工具调用经过官方 Harness `ToolRuntime`，进入同一资源队列，在 Web 工作台展示输出、内存峰值与成果文件。课程跟踪：[Issue #35](https://github.com/lilong555/agentcloud-course/issues/35)。

## 官方机制与版本

DeepSeek 官方 [dsh-superagent-prototype](https://github.com/deepseek-ai/dsh-superagent-prototype) 运行于 [deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)。每个 Ticket 对应独立 Executor Session 和工作目录，命令以操作者系统账号执行。Worker 名额覆盖准备和活跃回合；后台 shell 或子 Agent 存活时通常继续占位，人工审核阶段允许部分后台服务继续运行。

| 组件 | 本次接口依据 |
| --- | --- |
| SuperAgent | 提交 `8c32a9dc5d72c033816c6a8110b37f40cf94fba4` |
| Harness | `0.2.1-alpha.2`，提交 `d743267388641bc76f17c45ce8b4c231aed1d32c` |
| Cordis | `4.0.5-alpha.1` |
| 适配依赖 | [package-lock.json](../../adapters/superagent/package-lock.json) |

资料核对日期：2026-12-03。参考[执行说明](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/docs/003-execution.md)与[Harness 架构](https://github.com/deepseek-ai/deepseek-harness/blob/d743267388641bc76f17c45ce8b4c231aed1d32c/docs/architecture.md)。

## 接入链路

```mermaid
flowchart LR
 A[Harness 前台 bash 工具] --> B[目录与稳定操作身份]
 B --> Q[AgentCloud 全局资源队列]
 Q --> C[cgroup 命令执行]
 C --> D[原目录中的文件成果]
 C --> R[持久回执与内核资源统计]
 R --> A
 R --> W[Web 工作台]
 D --> W
```

模型推理由 Harness 管理，AgentCloud 接管前台工具执行。目录由 `workingDirectory.ensure` 解析，服务端校验可信根路径与重叠绑定。文件浏览和 shell 共用同一目录；外部工作区生命周期由 Harness 管理。

`callId`、Harness Session 与目录共同生成稳定工具身份。相同身份返回原回执；取消和插件卸载等待执行终态。执行失败保留退出码、输出和 OOM 事件，执行结果未知时保留原身份供核对。

## 演示与验收

[适配器使用说明](../../adapters/superagent/README.md)提供启动命令、三任务演示和实验 preset 配置。演示调用官方工具管线，输入为三条预设命令，各处理 20 万条样例数据。演示全程本地运行，文件、压缩归档、资源统计与回执来自实际执行。

[内核与 Harness 验收](../evidence/resource-acceptance.json)记录硬限额、取消、崩溃清理、官方工具管线与插件卸载；[三任务运行记录](../evidence/harness-demo.json)保留逐项回执及成果摘要。本机 WSL 用户服务委派 memory/pids，CPU 配额用例在该环境跳过；具备 cpu 委派的环境按同一入口验收。

## 后续交付

| 任务 | 验收产物 |
| --- | --- |
| 真实模型驱动的完整 Ticket | 模型配置、任务输入、工具调用、人工审核与交付记录 |
| prepare 准备命令与子 Agent preset | 完整调用路径中的资源归属、取消与关闭记录 |
| 长期后台 jobs | 返回 job ID 后持续计入资源，查询、终止和重启清理 |
| 用户试用 | 目标用户实际完成数、等待理解、成果定位与求助记录 |

高密度有状态底座沿用 Substrate MEMORY 与成本感知调度，历史实验按原运行环境引用。[资源执行设计](RESOURCE_EXECUTION.md)给出当前调度与清理语义。
