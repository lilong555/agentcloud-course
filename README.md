<p align="center">
  <img src="docs/assets/agentcloud-cover.svg" alt="AgentCloud · 一个人，跟进三项 AI 修复" width="100%">
</p>

<p align="center">
  <a href="https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml"><img src="https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml/badge.svg" alt="Course CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-28543d" alt="Apache-2.0"></a>
  <a href="docs/course/README.md"><img src="https://img.shields.io/badge/course-Software_Engineering-75865d" alt="软件工程课程项目"></a>
</p>

<p align="center">
  <a href="#本地体验">开始体验</a> · <a href="docs/course/DEMO.md">三分钟课堂演示</a> · <a href="docs/course/PRODUCT_STORY.md">产品故事</a> · <a href="docs/course/README.md">课程交付</a> · <a href="docs/ARCHITECTURE.md">技术架构</a>
</p>

**AgentCloud 是面向学生和个人开发者的多 Agent 工作台。** 一次提交多项修复，工作台安排工具执行，按任务保存代码和测试。等模型回复时，队列里的下一项可以先开工。你回来时，能逐项审查改动。

## 61 秒的实验，为什么只扣了一分钟？

校园云实验室上线前，负责开发的同学发现一笔错账。每开始一分钟扣 2 分，运行 61 秒却只扣了 2 分。查账时又发现，明细首页漏掉了前两条记录，导出的日志夹着空行。他把三处问题一次交给了 AgentCloud。

**课堂实机记录**　开发者还要用这台机器做发布检查，给工作台设了两个执行名额。计费和分页先开始，日志排队。分页等待模型时，工作台存档让位。**在分页收到回复前，日志工位已跑完原始测试，复现了两处失败。**

[![计费、分页已存档，日志任务接手执行](docs/course/diagrams/glm4-dispatch.png)](docs/course/DEMO.md)

| 开发者要核对什么 | 修复前 | 修复后 | 独立复测 |
| --- | --- | --- | --- |
| 61 秒该扣多少积分 | 2 分 | 4 分 | 3/3 通过 |
| 五条记录，每页两条，首页显示什么 | `[3, 4]` | `[1, 2]` | 3/3 通过 |
| 日志里的空格和空行怎么处理 | 原样保留空白行 | 去空白，保留有效行顺序 | 3/3 通过 |

**[交互回放 · 下载 HTML 后双击打开](docs/course/deliverables/AgentCloud-replay.html)** · [三分钟讲稿](docs/course/DEMO.md) · [查看修复代码](docs/course/diagrams/glm4-result.png) · [核对测试和时间线](docs/evidence/course-glm4.json)

云实验室是课程情境，三项修复使用独立的 Python 样例。实机运行采用 [PR #33 的三任务入口](https://github.com/lilong555/agentcloud-course/tree/a528b7cad314baa2becf8f01bd89bf697b9b3914)，本机 GLM-4 串行生成三份代码，适配器安排读写，工作台恢复原始测试并独立验收。刷新后可从各自的任务打开同名文件 `solution.py`。

## 本地体验

三项修复的批量入口在 [PR #33](https://github.com/lilong555/agentcloud-course/pull/33)，[演示指南](docs/course/DEMO.md)列出预设回复与真实模型两种运行方式。基线 `900b087` 的「开始体验」使用固定示例演示文件存档和继续编辑。

在 Linux x86_64 / WSL2 Ubuntu 中准备 Git、Python 3.10+、Make 和 C 编译器。

```bash
git clone https://github.com/lilong555/agentcloud-course.git
cd agentcloud-course
make bootstrap
python3 scripts/upstream.py --fetch substrate
make workbench
```

打开 **<http://localhost:8090>**，输入终端显示的口令。默认提供 **两个共享执行槽位**与自动调度，数据保存在 `artifacts/workbench/`。停止后重新启动可继续查询已有工位、文件和任务记录。

[运行与模型配置](docs/course/WORKBENCH.md) · [课堂讲稿与操作顺序](docs/course/DEMO.md) · [浏览器验收记录](docs/evidence/workbench-shared.json)

## 让工位多一点，让资源用得更充分

| 技术核心 | 用户能感受到的体验 |
| --- | --- |
| **高密度复用**：长期会话与短期执行槽位分离 | 按任务保留多个工位，共享有限算力 |
| **成本感知调度**：结合等待、存档与恢复代价选择动作 | 空闲时自动存档，需要工作时接续 |
| **安全点快照与恢复**：确认工具边界后保存现场 | 休眠后找回已有文件，继续编辑与执行 |
| **持久任务与工具回执**：以稳定身份记录操作 | 刷新后查回进度，重复提交沿用原回执 |

当前工作台已验收 **三个工位共享两个执行槽位**、任务完成、文件编辑、存档恢复与服务重启。真实模型可通过服务端配置接入，Substrate MEMORY 工作台验收与目标用户试用见[项目交付计划](docs/course/PROJECT.md)。

<details>
<summary><strong>技术依据与原项目资料</strong></summary>

原项目在真实 Substrate MEMORY 与 Dynamo CPU Mocker 环境中验证了 **64 个有状态 Agent / 4 个 gVisor 热槽位，16× 会话复用**。正式 Gate 2 覆盖 N32 / N64、每规模五个种子、五种策略，完成 **50/50 trial、14,400/14,400 请求**。复用倍率按会话数与热槽位数计算，资源和费用使用各自的实测口径。

[调度闭环](docs/SCHEDULING.md) · [v2 算法与实验](docs/V2_EVALUATION.md) · [快照与存储](docs/STORAGE_COSTS.md) · [原项目技术说明](README.upstream.md)

</details>

## 课程交付入口

**[第 6 课 · 概要设计与投屏资料](docs/course/LESSON06.md)** · [第 5 课 · 需求分析规约](docs/course/ANALYSIS.md) · [第 12 周 · 分析建模](docs/course/WEEK12.md)

| 了解什么 | 从这里进入 |
| --- | --- |
| **产品与需求** | [选题](docs/course/PROJECT.md) · [产品故事](docs/course/PRODUCT_STORY.md) · [SRS v1.0](docs/course/SRS.md) |
| **分析与设计** | [用例](docs/course/USE_CASES.md) · [分析模型](docs/course/MODELING.md) · [系统架构](docs/ARCHITECTURE.md) |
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
