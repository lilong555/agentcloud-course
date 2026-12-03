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

**AgentCloud 是面向个人开发者与高校学生的多 Agent 并发工作台。** 同时派出多个任务，各自保留源码与进度；工具执行时申请槽位，等待回复时按成本安排存档，让其他任务继续推进。技术核心是**高密度复用与成本感知调度**。

> 一个人，三项研发任务，两个执行槽位。等待时让位，回复后接续。

[![三项后台任务共享两个槽位：等待中的工位存档，日志任务获准执行](docs/course/diagrams/workbench-handoff.png)](docs/course/DEMO.md)

*工作台实机画面。离线演练每轮等待六秒并使用预设回复，排队、文件读写、Python 测试与存档恢复实际执行。*

## 派出你的 Agent 小队

| 01 并行派单 | 02 等待让位 | 03 接续执行 | 04 验收成果 |
| :--- | :--- | :--- | :--- |
| 同时启动计费、接口分页、日志清洗三个任务 | 两个执行槽位由多个工位共享；等待回复时存档 | 队列任务进入，原任务收到回复后恢复并继续 | 分别打开修复代码、通过测试与文件核对结果 |

点击 **一键启动三个任务**，通过卡片和时间线观察小队进度。任务在服务端执行，切换或刷新页面后继续查询；成果可直接编辑，草稿在当前标签页按工位保留，保存后写入服务端。

## 本地体验

在 Linux x86_64 / WSL2 Ubuntu 中准备 Git、Python 3.10+、Make 和 C 编译器：

```bash
git clone https://github.com/lilong555/agentcloud-course.git
cd agentcloud-course
make bootstrap
python3 scripts/upstream.py --fetch substrate
make workbench WORKBENCH_ARGS="--rehearsal"
```

打开 **<http://localhost:8090>**，输入终端显示的口令。离线演练提供 **两个共享执行槽位**与 v2 自动调度，数据保存在 `artifacts/workbench/`。停止后重新启动可继续查询已有工位、文件和任务记录。

[运行与模型配置](docs/course/WORKBENCH.md) · [SuperAgent 参考与接入方案](docs/course/SUPERAGENT.md) · [课堂讲稿与操作顺序](docs/course/DEMO.md) · [浏览器验收记录](docs/evidence/workbench-shared.json)

## 让工位多一点，让资源用得更充分

| 技术核心 | 用户能感受到的体验 |
| --- | --- |
| **高密度复用**：长期会话与短期执行槽位分离 | 按任务保留多个工位，共享有限算力 |
| **成本感知调度**：结合等待、存档与恢复代价选择动作 | 模型等待时评估存档，让等待队列中的任务接续 |
| **安全点快照与恢复**：确认工具边界后保存现场 | 恢复原文件现场，接续工具调用与编辑 |
| **持久任务与工具回执**：以稳定身份记录操作 | 刷新后查回进度，重复提交沿用原回执 |

当前工作台已验收 **三项后台任务共享两个执行槽位**：回复到达前存档让位、第三项任务准入、原任务恢复，三个项目分别通过测试；文件编辑、恢复核对与服务重启记录完整。真实模型可通过服务端配置接入，Substrate MEMORY 工作台验收与目标用户试用见[项目交付计划](docs/course/PROJECT.md)。

<details>
<summary><strong>技术依据与原项目资料</strong></summary>

原项目在真实 Substrate MEMORY 与 Dynamo CPU Mocker 环境中验证了 **64 个有状态 Agent / 4 个 gVisor 热槽位，16× 会话复用**。正式 Gate 2 覆盖 N32 / N64、每规模五个种子、五种策略，完成 **50/50 trial、14,400/14,400 请求**。复用倍率按会话数与热槽位数计算，资源和费用使用各自的实测口径。

[调度闭环](docs/SCHEDULING.md) · [v2 算法与实验](docs/V2_EVALUATION.md) · [快照与存储](docs/STORAGE_COSTS.md) · [原项目技术说明](README.upstream.md)

</details>

## 课程交付入口

| 了解什么 | 从这里进入 |
| --- | --- |
| **产品与需求** | [选题](docs/course/PROJECT.md) · [产品故事](docs/course/PRODUCT_STORY.md) · [SRS v1.0](docs/course/SRS.md) |
| **分析与设计** | [SuperAgent 接入方案](docs/course/SUPERAGENT.md) · [用例](docs/course/USE_CASES.md) · [分析模型](docs/course/MODELING.md) · [系统架构](docs/ARCHITECTURE.md) |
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
