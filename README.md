<p align="center">
  <img src="docs/assets/agentcloud-cover.svg" alt="AgentCloud：一个人，一支 Agent 小队" width="100%">
</p>

<p align="center">
  <a href="https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml"><img src="https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml/badge.svg" alt="Course CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-28543d" alt="Apache-2.0"></a>
  <a href="docs/course/README.md"><img src="https://img.shields.io/badge/course-Software_Engineering-75865d" alt="软件工程课程项目"></a>
</p>

<p align="center">
  <a href="#本地体验">开始体验</a> · <a href="docs/course/DEMO.md">三分钟课堂演示</a> · <a href="docs/course/PRODUCT_STORY.md">产品故事</a> · <a href="docs/course/README.md">课程交付</a> · <a href="docs/ARCHITECTURE.md">技术架构</a>
</p>

**AgentCloud 是面向个人开发者与高校学生的多 Agent 并发工作台。** 为任务保留独立工作区，将本地工具交给统一执行队列，展示实际资源占用、等待原因与交付结果。技术核心是**高密度复用与调度算法**，有状态执行底座提供成本感知的保存与恢复。

> 一个人，一支任务小队。工具按预算执行，资源与成果看得见。

[![Harness 工具工作台：两条命令执行、一条等待预算，展示内核资源占用](docs/course/diagrams/workbench-harness-active.png)](docs/course/DEMO.md)

*官方 Harness 工具管线的实机演示。三条预设命令实际完成样例数据排序、压缩与校验；资源占用与内存峰值由 Linux 内核记录。*

## 派出你的任务小队

| 01 同时派单 | 02 查看资源 | 03 有序执行 | 04 验收成果 |
| :--- | :--- | :--- | :--- |
| 三个工位分别处理数据批次 | 查看环境 CPU、可用内存与命令占用 | 重工具按预算排队，文件操作与模型请求独立推进 | 打开 JSON 报告、压缩文件和持久回执 |

点击 **运行三项数据任务**，每项生成并处理 20 万条样例记录。队列按工位轮转并照顾长等待任务，命令清理完成后释放预算。切换工位、刷新页面或正常重启服务后，可以继续查询成果。

## 本地体验

在 Linux x86_64 / WSL2 Ubuntu 中准备 Git、Python 3.10+、Make 和 C 编译器：

```bash
git clone https://github.com/lilong555/agentcloud-course.git
cd agentcloud-course
make bootstrap
python3 scripts/upstream.py --fetch substrate
make workbench
```

打开 **<http://localhost:8090>**，输入启动终端中的口令。默认使用本地资源模式，数据保存在 `artifacts/workbench/`。可设置命令并发、协作式线程预算与内存准入估计：

```bash
make workbench WORKBENCH_ARGS="--tool-concurrency 2 --tool-threads 1 --tool-memory-mb 512 --host-reserve-mb 1024"
```

模型任务支持服务端配置 OpenAI 兼容地址、模型名与密钥；数据演示可离线运行。有状态槽位与 v2 保存恢复演示使用 `--slots 2 --rehearsal`，建议指定独立 `--data-dir`。

在支持 systemd 用户服务与 cgroup v2 的环境，加 `--cgroup` 启用内存、进程数硬限额和完整后代清理。DeepSeek 工具演示提供独立入口：

```bash
npm ci --prefix adapters/superagent --ignore-scripts --no-audit --no-fund --fetch-retries=1
mkdir -p artifacts/harness-workspaces
make workbench WORKBENCH_ARGS="--cgroup --port 8093 --data-dir artifacts/harness-classroom --local-workspace-root artifacts/harness-workspaces --tool-concurrency 2 --tool-threads 1 --tool-memory-mb 128 --host-reserve-mb 256"
# 在另一个终端提交三项任务
node adapters/superagent/demo.mjs
```

[Harness 适配与演示](adapters/superagent/README.md) · [运行与模型配置](docs/course/WORKBENCH.md) · [资源执行设计](docs/course/RESOURCE_EXECUTION.md) · [三分钟讲稿](docs/course/DEMO.md) · [浏览器验收记录](docs/evidence/workbench-resources.json)

## 任务共享执行资源

| 能力 | 可见行为 |
| --- | --- |
| **资源准入调度** | shell 命令统一排队；根据并发预算、可用内存和压力观测决定启动 |
| **内核限额与资源观测** | cgroup 模式设置内存、进程数上限，展示内核用量、峰值及 OOM；支持环境可配置 CPU 时间配额 |
| **Harness 前台工具接入** | 官方 ToolRuntime 提交 bash，命令与文件共用工作目录，原回执在工作台可查 |
| **持久操作回执** | 重复请求复用结果；取消排队命令后保留记录；执行中断后核对原操作 |
| **工作区与文件连续性** | 多任务各自保存文件，成果可以直接查看、编辑与存档 |
| **有状态高密度底座** | 在 Substrate 环境中，根据等待、保存与恢复成本管理驻留资源 |

默认模式采用进程组和协作式线程设置，`--cgroup` 启用内核限额。工具结束、取消和协调器重启均有清理验收。Harness 当前接入前台命令，完整 SuperAgent Ticket、长期后台 jobs 和真实模型记录见[接入计划](docs/course/SUPERAGENT.md)。资源节省与吞吐提升按真实任务记录验证。

<details>
<summary><strong>技术依据与原项目资料</strong></summary>

原项目在真实 Substrate MEMORY 与 Dynamo CPU Mocker 环境中验证了 **64 个有状态 Agent / 4 个 gVisor 热槽位，16× 会话复用**。正式 Gate 2 覆盖 N32 / N64、每规模五个种子、五种策略，完成 **50/50 trial、14,400/14,400 请求**。复用倍率按会话数与热槽位数计算，资源和费用使用各自的实测口径。

[调度闭环](docs/SCHEDULING.md) · [v2 算法与实验](docs/V2_EVALUATION.md) · [快照与存储](docs/STORAGE_COSTS.md) · [原项目技术说明](README.upstream.md)

</details>

## 课程交付入口

[第 12 周：分析模型与课堂讲解 →](docs/course/WEEK12.md)

| 了解什么 | 从这里进入 |
| --- | --- |
| **产品与需求** | [选题](docs/course/PROJECT.md) · [产品故事](docs/course/PRODUCT_STORY.md) · [SRS v1.0](docs/course/SRS.md) |
| **分析与设计** | [SuperAgent 工具接入](docs/course/SUPERAGENT.md) · [用例](docs/course/USE_CASES.md) · [分析模型](docs/course/MODELING.md) · [系统架构](docs/ARCHITECTURE.md) |
| **实现与验收** | [工作台](docs/course/WORKBENCH.md) · [验收证据](docs/course/EVIDENCE.md) · [需求追溯](docs/course/TRACEABILITY.md) |
| **协作与交付** | [用户故事 / Issue](docs/course/USER_STORIES.md) · [团队分工](docs/course/TEAM.md) · [评审规范](CONTRIBUTING.md) · [AI 使用记录](docs/course/AI_USAGE.md) |

[完整课程资料导航 →](docs/course/README.md)

```bash
make check   # 竞态检测、静态检查、Python 测试与状态回放
make demo    # 文件存档与持久恢复演示
```

Course CI 在 PR 与主分支更新时检查需求追溯、运行测试及浏览器验收，保存桌面 / 手机截图与原始报告。工作台源码位于 [`internal/workbench/`](internal/workbench/)，生命周期与调度位于 [`internal/control/`](internal/control/) 和 [`internal/policy/`](internal/policy/)。

---

复用自 [lilong555/agentcloud](https://github.com/lilong555/agentcloud)，基线 [`d9ed974`](https://github.com/lilong555/agentcloud/commit/d9ed974d22a0d56cc36f4507f7236128c842bc49)。课程实现通过本仓库 Issue、PR 与验收记录追踪。采用 [Apache-2.0](LICENSE)，第三方许可见 [NOTICE](NOTICE)。
