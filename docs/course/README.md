# AgentCloud · 课程交付导航

**一次派出三项修复，回来逐项验收代码。**

校园云实验室的 61 秒账单只扣了一分钟。学生开发者把计费、记录分页和日志清洗交给三个工位。分页还在等模型，排队的日志工位已经跑完首轮测试。高密度复用与成本感知调度让三项任务共享两份执行配额。

[三任务实录](../evidence/course-glm4.json)覆盖三个独立工位、两份执行配额和九项测试。[交接画面](diagrams/glm4-dispatch.png)显示谁在等待，[成果画面](diagrams/glm4-result.png)展示刷新后打开的源码与测试。

[项目首页](../../README.md) · [产品故事](PRODUCT_STORY.md) · [三分钟演示](DEMO.md) · [实机回放 HTML](deliverables/AgentCloud-replay.html) · [运行工作台](WORKBENCH.md)

## 课堂展示

**[第 6 课 · 概要设计与八分钟汇报](LESSON06.md)** · [设计规约](DESIGN.md) · [接口契约](design/openapi.yaml) · [架构决策](../adr/)

[第 5 课 · 需求分析规约](ANALYSIS.md) · [追溯矩阵 v1](TRACEABILITY.md) · [两份评审签字页](deliverables/AgentCloud-review.pdf)

[第 12 周分析建模交付](WEEK12.md) · [24 张模型图](../../models/README.md) · [六分钟讲解](WEEK12_BRIEFING.md) · [组间互查单](MODEL_REVIEW.md)

| 资料 | 用途 |
| --- | --- |
| [三分钟演示与讲稿](DEMO.md) | 操作顺序、开场、收尾与现场准备 |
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

工作台支持三个工位共享两个执行槽位，按页面指引完成“创建工位 → 完成任务 → 保存现场 → 回来继续”。成果文件直达、存档后内容核对、草稿保留与桌面 / 手机布局都有浏览器验收记录。

[桌面实机画面](diagrams/workbench-shared-desktop.png) · [手机实机画面](diagrams/workbench-shared-mobile.png) · [共享槽位验收](../evidence/workbench-shared.json) · [手动流程验收](../evidence/workbench-browser.json)

用户试用和成员认领按真实参与情况登记。当前交付围绕演示可完成性、操作流畅度、文件连续性和材料可追溯性验收。

## 团队协作

[分工](TEAM.md) · [贡献与评审规范](../../CONTRIBUTING.md) · [AI 使用记录](AI_USAGE.md) · [选题 Issue](https://github.com/lilong555/agentcloud-course/issues/1)

通过故事 Issue 认领工作，在 PR 中提供实现与验收依据，经 CI 和成员评审交付。技术背景可从[调度设计](../SCHEDULING.md)、[API](../API.md)与[原项目技术资料](../../README.upstream.md)继续阅读。
