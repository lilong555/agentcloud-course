# 本地工具资源执行

AgentCloud 为个人多任务工作台提供统一 shell 准入、实际资源采样、内核限额和持久执行结果。课程跟踪：[Issue #34](https://github.com/lilong555/agentcloud-course/issues/34)、[Issue #35](https://github.com/lilong555/agentcloud-course/issues/35)。

## 需求与验收

| 需求 / 故事 | 可验收行为 | 验证 |
| --- | --- | --- |
| FR-03 / US-09 | 三条命令在预算 2 下有序执行，等待原因可见；工位轮转，长等待优先 | 队列测试、浏览器验收 |
| FR-05 / US-14 | 展示有时间戳的 CPU、可用内存、命令占用与峰值 | 工具回执、资源浏览器报告 |
| FR-07 / US-04、US-12 | 重复身份复用回执；排队取消无执行；Harness 与工作台共用成果目录 | 队列身份测试、官方 ToolRuntime 验收 |
| NFR-01、NFR-07 / US-24 | 执行前入组，取消清理后代，协调器崩溃后恢复清理与原回执 | cgroup 生命周期测试 |
| NFR-06 / US-23 | 任务明细按租户过滤，外部目录绑定限定单个可信租户 | 绑定测试、浏览器租户验收 |
| NFR-03、NFR-04 / US-20、US-21 | 保存命令、源码摘要、报告和桌面/手机截图 | 资源验收与课程 CI |

## 执行设计

```mermaid
flowchart LR
 A[多个任务] --> M[模型请求队列]
 M --> L[云端模型]
 A --> Q[shell 操作队列]
 H[内存余量与压力观测] --> Q
 Q --> P[进程组或 cgroup]
 P --> R[输出、资源统计与持久回执]
 R --> A
```

文件工具沿用大小与路径限制直接执行；模型请求受 `ModelConcurrency` 管理，shell 受资源队列管理。有状态槽位使用独立启动配置。

1. 验证操作身份、输入、工位 epoch 和 gate，持久化 `QUEUED` 回执。重复身份返回原回执。
2. 按工位轮转选择命令；队首等待超过五秒时优先。全局队列上限 128，排队期限默认五分钟。
3. 检查并发上限；`MemAvailable` 覆盖主机预留与所有运行命令及新命令的内存估计后准入。完整预留保持到执行结束。
4. 内存 PSI some avg10 达到 10% 或 I/O 达到 20% 时暂缓新命令。观测缺失或超过三秒时等待新观测。
5. 准入后再次核对 epoch、gate 和取消状态，分配执行回执序号。命令期限从此时计算，排队时长单独记录。
6. 执行范围清理确认后保存结果、释放预算；清理未确认时保留预算与待核对状态。

队列等待释放协调器锁。运行命令持续计入预算，界面查询与模型请求独立推进。

## 内核限额与资源口径

| 模式 | 执行管理 | 资源观测 |
| --- | --- | --- |
| 普通进程组 | 启动准入、协作线程参数、继承进程组清理 | RSS 合计与采样峰值、退出时 CPU 时间 |
| cgroup v2 | `memory.max`、`pids.max`、禁用工具 swap、整组 OOM、后代清理 | 内核 memory.current / peak、pids.current、cpu.stat、OOM 事件 |
| cgroup + cpu 委派 | 以上能力加 `cpu.max` | CPU 使用量与限流时间 |

环境指标来自 `/proc/stat`、`/proc/meminfo` 和 `/proc/pressure`，范围为 Linux/WSL 可见环境，每 250 ms 观测。命令每 100 ms 采样；RSS 合计含共享页且可能遗漏瞬时峰值。cgroup 内存包含内核计入该组的匿名页与文件缓存，峰值由内核记录。

线程参数覆盖 OpenMP、OpenBLAS、MKL、NumExpr、Go、CMake、Cargo 和 Make。普通模式内存值用于启动估计；cgroup 模式同时将其作为单命令硬上限。CPU 使用率参与看板展示，准入由并发预算、内存余量与压力观测驱动。

`--cgroup` 在独立 systemd 用户服务中启动协调器，启用已委派的控制器。命令通过 `clone3` 在执行前进入工具 cgroup，派生进程自动继承。`--tool-cpu-percent 100` 表示一个核心的 CPU 时间配额，需要 cpu 委派；默认 0 沿用系统配置。本机已验证 memory/pids，CPU 验收状态见原始报告。

## 生命周期与恢复

取消排队命令记录 `CANCELED`，执行回执序号保持 0。取消已启动命令后清理执行范围，保留 `OUTCOME_UNKNOWN` 并核对已发生的文件修改。正常关闭等待工具清理。

cgroup 模式通过 `cgroup.kill` 清理全部后代，包括使用 `setsid` 的进程；确认 `populated=0` 后释放预算。OOM 保留非零退出码和内核事件。协调器重新取得日志独占锁后，先清理其数据目录对应的遗留工具组，再处理回执恢复：排队回执转为取消，运行回执转为结果未知。systemd 托管服务退出时也负责清理该服务的全部进程。

外部 Harness 工作目录按真实路径绑定，限定于配置的可信根目录并拒绝重叠。目录创建、回收和版本管理由 Harness 负责；工作台提供文件浏览与工具回执，外部目录存档恢复返回明确错误。

## 运行与验收

```bash
make workbench WORKBENCH_ARGS="--cgroup --tool-memory-mb 128 --host-reserve-mb 256"
make check
python3 scripts/cgroup_run.py -- python3 scripts/resource_acceptance.py
python3 scripts/cgroup_run.py -- node scripts/workbench_browser.mjs --resources --cgroup
```

浏览器实际处理三个数据批次，各生成 20 万条记录并产出报告，检查排队、内核采样、数据校验、清理、文件连续性、刷新、正常重启及租户隔离。独立内核测试覆盖内存超限、进程数上限、取消、脱离进程组的后代及协调器崩溃。官方 Harness 验收覆盖工具管线、共享文件、重复调用与插件卸载。

[内核与 Harness 报告](../evidence/resource-acceptance.json) · [cgroup 浏览器报告](../evidence/workbench-cgroup.json) · [Harness 三任务记录](../evidence/harness-demo.json) · [接入说明](SUPERAGENT.md)

当前记录验证执行正确性、资源限制和界面流程。资源节省与吞吐按对应实际负载测量；长期后台 jobs、准备命令和完整模型 Ticket 为后续交付。
