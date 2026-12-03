# 本地工具资源执行

AgentCloud 为个人多任务工作台提供统一 shell 准入、实际资源采样和持久执行结果。课程跟踪：[Issue #34](https://github.com/lilong555/agentcloud-course/issues/34)。

## 需求与验收

| 需求 / 故事 | 可验收行为 | 验证 |
| --- | --- | --- |
| FR-03 / US-09 | 三条命令在预算 2 下有序执行，等待原因可见；不同工位轮转，长等待优先 | resources_test.go、浏览器资源验收 |
| FR-05 / US-14 | 展示有时间戳的环境 CPU、内存、进程组 RSS 和采样峰值 | 浏览器原始报告、工具回执 |
| FR-07 / US-04、US-12 | 重复身份复用回执；排队取消无执行；运行取消保留待核对结果 | 队列身份与取消测试 |
| NFR-01、NFR-07 / US-24 | 启动前重新检查 epoch、gate；正常关闭清理命令，重启保留结果 | 生命周期与重启测试 |
| NFR-06 / US-23 | 任务明细按租户过滤，取消接口校验租户 | Go 与浏览器验收 |
| NFR-03、NFR-04 / US-20、US-21 | 保存命令、源码摘要、报告和桌面/手机截图 | workbench_browser.mjs --resources |

## 执行设计

```mermaid
flowchart LR
 A[多个任务] --> M[模型请求队列]
 M --> L[云端模型]
 A --> Q[shell 操作队列]
 H[内存余量与压力观测] --> Q
 Q --> P[本地进程组]
 P --> R[输出、采样与持久回执]
 R --> A
```

文件工具沿用当前大小与路径限制，直接执行。本地资源模式的工位保持可用；模型请求受 `ModelConcurrency` 管理，shell 受资源队列管理。有状态槽位演示使用独立启动配置。

1. 验证操作身份、输入、工位 epoch 和 gate，持久化 `QUEUED` 回执。重复身份返回原回执。
2. 按工位轮转选择命令；队首等待超过五秒时优先。全局队列上限 128，排队期限默认五分钟。
3. 检查命令并发上限；`MemAvailable` 覆盖主机预留和所有运行命令及新命令的内存估计后准入。完整预留保留至执行结束，策略偏保守。
4. 内存 PSI some avg10 达到 10% 或 I/O 达到 20% 时暂缓新命令。观测缺失或超过三秒时等待新观测。CPU 使用率作为展示指标；CPU 并行度由命令上限与协作式线程参数约束。
5. 准入后再次核对 epoch、gate 和取消状态，分配执行回执序号。命令执行期限从此时计算，排队时长单独记录。
6. 命令退出或取消后清理继承的进程组，记录结果后释放预算；清理未确认时保留预算和待核对状态。

队列等待释放协调器锁。运行中的命令持续计入预算，界面查询与模型请求继续执行。

## 资源与生命周期口径

环境指标来自 `/proc/stat`、`/proc/meminfo` 和 `/proc/pressure`，范围为 Linux/WSL 可见环境。每 250 ms 观测环境；命令每 100 ms 扫描其进程组 RSS。RSS 合计包含共享页，采样可能遗漏瞬时峰值；CPU 时间来自命令退出时 wait 收集的统计。

线程参数覆盖 OpenMP、OpenBLAS、MKL、NumExpr、Go、CMake、Cargo 和 Make。支持的运行库采用这些参数；程序可自行使用其他线程策略。内存数值为准入估计。本版使用普通进程组，系统 CPU/内存硬配额需要 cgroup 后端。

取消排队命令记录 `CANCELED`，执行回执序号保持 0。取消已启动命令后清理进程组，保留 `OUTCOME_UNKNOWN` 并引导核对已发生的文件修改。正常服务关闭等待清理结束；进程崩溃后，尚未执行的排队回执标为取消，运行回执标为结果未知。主动脱离进程组的守护进程、崩溃后的孤儿进程自动回收及长期后台服务属于后续托管服务/cgroup 范围。

## 运行与验收

```bash
make workbench
make check
node scripts/workbench_browser.mjs --resources
```

浏览器验收实际处理三个数据批次，各生成 20 万条样例记录并产出报告。检查排队、RSS 采样、三项数据校验、清理、文件连续性、刷新、正常重启及租户隔离。产物位于 `artifacts/workbench-resources/`，公开记录见[验收 JSON](../evidence/workbench-resources.json)。

2026-12-03 的本地记录中，三项数据任务全部完成，命令采样峰值 RSS 为 73.7～74.0 MiB，均确认进程组清理。`make check` 通过 153 个顶层测试，`make demo` 与三条浏览器流程通过；队列测试覆盖身份去重、取消、准入复核、压力等待、正常关闭与重启查询。截图见[运行中](diagrams/workbench-resources-active.png)、[桌面成果](diagrams/workbench-resources-desktop.png)和[手机布局](diagrams/workbench-resources-mobile.png)。

该验收记录执行正确性和资源观察。资源节省和吞吐结论由对应实际负载的测量支撑。

## 后续接入

SuperAgent 通过 Harness 的工具和 subprocess 扩展点接入，准备命令、子 Agent 和后台作业按各自生命周期纳入管理。cgroup 提供完整进程归属、硬配额和崩溃清理；长期服务再引入按需启动、共享或保存恢复。[官方接口与接入任务](SUPERAGENT.md)。
