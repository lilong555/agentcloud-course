# AgentCloud · 课程交付导航

**一次派出三项修复，回来逐项验收代码。**

校园云实验室的 61 秒账单只扣了一分钟。学生开发者把计费、记录分页和日志清洗交给三个工位。分页还在等模型，排队的日志工位已经跑完首轮测试。高密度复用与成本感知调度让三项任务共享两份执行配额。

[三任务实录](../evidence/course-glm4.json)覆盖三个独立工位、两份执行配额和九项测试。[交接画面](diagrams/glm4-dispatch.png)显示谁在等待，[成果画面](diagrams/glm4-result.png)展示刷新后打开的源码与测试。

[项目首页](../../README.md) · [产品故事](PRODUCT_STORY.md) · [三分钟演示](DEMO.md) · [实机回放 HTML](deliverables/AgentCloud-replay.html) · [运行工作台](WORKBENCH.md)

## 课堂展示

[第 12 周分析建模交付](WEEK12.md) · [24 张模型图](../../models/README.md) · [六分钟讲解](WEEK12_BRIEFING.md) · [组间互查单](MODEL_REVIEW.md)

| 资料 | 用途 |
| --- | --- |
| [三分钟演示与讲稿](DEMO.md) | 操作顺序、开场、收尾与现场准备 |
| [资源执行设计](RESOURCE_EXECUTION.md) | 命令准入、实际资源采样、取消与清理、需求验收映射 |
| [SuperAgent 工具接入](SUPERAGENT.md) | DeepSeek 官方工具管线、共享目录、内核限额与后续 Ticket 接入 |
| [产品故事](PRODUCT_STORY.md) | 为谁服务、解决什么问题、用户如何完成任务 |
| [选题与交付计划](PROJECT.md) | 产品目标、核心技术、课程验收与当前重点 |
| [第 03 课交付](LESSON03.md) · [汇报材料](LESSON03_BRIEFING.md) | 课堂要求、需求评审与发布入口 |

## 从需求走到可运行产品

| 阶段 | 可交付资料 | 检查重点 |
| --- | --- | --- |
| **需求** | [SRS v1.0](SRS.md) · [PDF](deliverables/AgentCloud-SRS-v1.0.pdf) · [24 条用户故事](USER_STORIES.md) | 用户、目标、验收条件、关联 Issue |
| **调研** | [调研计划](RESEARCH_PLAN.md) · [调研报告](RESEARCH_REPORT.md) | 实际样本、匿名记录、用户反馈 |
| **分析与设计** | [17 个用例](USE_CASES.md) · [分析模型](MODELING.md) · [系统架构](../ARCHITECTURE.md) | 场景、状态、类与交互是否一致 |
| **实现** | [工作台指南](WORKBENCH.md) · [代码](../../internal/workbench/) · [Pull Requests](https://github.com/lilong555/agentcloud-course/pulls) | 操作能否完整执行，提交能否定位 |
| **验收** | [证据索引](EVIDENCE.md) · [追溯矩阵](TRACEABILITY.md) · [Course CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) | 需求、实现、测试与运行记录的对应关系 |
| **评审与发布** | [评审记录](REVIEW.md) · [变更流程](CHANGE_CONTROL.md) · [SRS 发布记录](SRS_CHANGELOG.md) | 成员评审、版本与交付材料 |

## 当前演示交付

默认工作台按“同时派单 → 查看资源 → 有序执行 → 验收成果”完成三批数据处理，每批生成并校验 20 万条样例记录。页面展示 CPU、可用内存、命令资源用量与等待原因，文件成果和操作回执持续保留。

[运行画面](diagrams/workbench-resources-active.png) · [桌面画面](diagrams/workbench-resources-desktop.png) · [手机画面](diagrams/workbench-resources-mobile.png) · [资源验收](../evidence/workbench-resources.json) · [Issue #34](https://github.com/lilong555/agentcloud-course/issues/34)

Harness 演示通过官方工具管线运行三条预设命令，在同一工作台查看内核内存峰值、回执和文件成果。[启动入口](../../adapters/superagent/README.md) · [运行画面](diagrams/workbench-harness-active.png) · [内核与工具验收](../evidence/resource-acceptance.json) · [Issue #35](https://github.com/lilong555/agentcloud-course/issues/35)。

有状态演示通过独立配置验证三项研发任务共享两个执行配额、等待期间存档让位与恢复接续。[共享配额验收](../evidence/workbench-shared.json)与[手动文件连续性验收](../evidence/workbench-browser.json)保存对应记录。

用户试用和成员认领按真实参与情况登记。当前交付围绕演示可完成性、操作流畅度、文件连续性和材料可追溯性验收。

## 团队协作

[分工](TEAM.md) · [贡献与评审规范](../../CONTRIBUTING.md) · [AI 使用记录](AI_USAGE.md) · [选题 Issue](https://github.com/lilong555/agentcloud-course/issues/1)

通过故事 Issue 认领工作，在 PR 中提供实现与验收依据，经 CI 和成员评审交付。技术背景可从[调度设计](../SCHEDULING.md)、[API](../API.md)与[原项目技术资料](../../README.upstream.md)继续阅读。

