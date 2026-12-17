<p align="center">
  <img src="docs/assets/agentcloud-cover.svg" alt="AgentCloud：今天的任务，回来接着做" width="100%">
</p>

<p align="center">
  <a href="https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml"><img src="https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml/badge.svg" alt="Course CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-28543d" alt="Apache-2.0"></a>
  <a href="docs/course/README.md"><img src="https://img.shields.io/badge/course-Software_Engineering-75865d" alt="软件工程课程项目"></a>
</p>

<p align="center">
  <a href="#本地体验">开始体验</a> · <a href="docs/course/DEMO.md">三分钟课堂演示</a> · <a href="docs/course/PRODUCT_STORY.md">产品故事</a> · <a href="docs/course/README.md">课程交付</a> · <a href="docs/ARCHITECTURE.md">技术架构</a>
</p>

**AgentCloud 是面向学生与个人开发者的个人 AI 云端工作台。** 为每个任务留一个独立空间：代码和任务记录留在工位里，空闲时保存现场、让出执行槽位，需要继续时唤醒。**高密度复用与成本感知调度**让有限算力服务更多个人任务。

> 下课前，把 Python 作业交给工位；回来时，打开修复后的代码，接着完成下一步。

[![工作台实机画面：任务结果、修复代码与存档核对](docs/course/diagrams/workbench-demo.png)](docs/course/WORKBENCH.md)

*浏览器实际运行画面。示例按固定方案修复平均值计算，实际读写文件、运行 Python 测试，并核对 VOLUMES 存档恢复后的内容。*

## 从一份作业开始

| 留一个工位 | 让任务完成 | 保存工作现场 | 回来接着做 |
| :--- | :--- | :--- | :--- |
| 创建“课程作业、课外练习、课后复习”三个空间 | 查看失败测试、修复步骤和通过结果 | 闲置工位自动存档，释放执行槽位 | 一键打开原代码，核对恢复前后的文件 |

工作台会根据真实进度提示下一步。点击 **开始体验 → 查看修复成果 → 存档并继续**，即可完成核心演示。文件可直接编辑，切换工位与刷新页面保留当前标签页草稿，保存后由服务端持久保管。

## 本地体验

在 Linux x86_64 / WSL2 Ubuntu 中准备 Git、Python 3.10+、Make 和 C 编译器：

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
