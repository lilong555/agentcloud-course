# 课程交付导航

[游戏大厅](https://arcade.liyinlong.me/) · [创作台](https://arcade.liyinlong.me/create) · [项目首页](../../README.md) · [课堂汇报与答辩 PDF](deliverables/ArcadeForge-第7课汇报与答辩.pdf) · [实机录屏](https://github.com/lilong555/agentcloud-course/releases/download/v1.3.0/ArcadeForge-workspace.mp4) · [演示与问答](DEMO.md) · [部署与恢复](../../arcade/README.md) · [里程碑计划](PROJECT.md)

选题为个人多 Agent 游戏创作工位。玩家试玩[《赤砂前哨》](https://arcade.liyinlong.me/play/d9bba31a-0672-442e-a3c9-1416afd6b9a5)，在授权范围内制作自己的雪谷挑战。作者在《点亮星港》和《云端邮差》两个工位分别核对版本差异和计分修复。[产品故事](PRODUCT_STORY.md) · [改编与调参验收](TESTING.md#授权改编与边玩边调)

第 7 课投屏用 PDF 第 1–7 页，按详细设计 3 分钟、里程碑 3 分钟、测试和风险 2 分钟讲解。第 8–9 页是讲稿，第 10–12 页供期末演示、问答与交付核对使用。第 13 页为课堂评审单，可单独横向打印，分别记录详细设计与迭代计划的结论。

| 课程资料 | 当前材料 | 对照依据 |
| --- | --- | --- |
| 调研 | [招新场景试用](RESEARCH_PLAN.md) · [调研记录](RESEARCH_REPORT.md) | 人工反馈、同类案例、工程复测与课程试用分别登记 |
| 故事 | [基线 24 条](USER_STORIES.md) · [新增 6 条](SRS_v1.1.md#新增故事与验收) | [GitHub Issue](https://github.com/lilong555/agentcloud-course/issues) |
| 需求 | [v1.0 Release](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [当前评审稿](SRS_v1.1.md) | [30 条故事追溯](TRACEABILITY.md) · [两项变更](SRS_v1.1.md#变更申请) |
| 分析模型 | [游戏工位](../../models/arcade.md) · [图源](../../models/arcade/) | [v1.0 模型](../../models/README.md) · [原分析评审](MODEL_REVIEW.md) |
| 设计 | [架构](../../models/arcade.md#系统架构) · [构件与接口](../../models/arcade.md#构件与接口) · [数据模型](../../models/arcade.md#数据模型) | [ADR-0004 至 0006](../adr/0004-0006-arcade.md) |
| 部署 | [部署图](../../models/arcade.md#部署图) | [公网与独立库](../../arcade/README.md) · [远端管理](../../arcade/scripts/cannlab.py) |
| 测试与 CI | [测试计划与报告](TESTING.md) · [运行数据](../evidence/arcade.json) | [测试源码](../../arcade/tests/) · [CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) |
| AI 使用 | [AI 使用报告](AI_USAGE.md) | [个人职责](TEAM.md) |

## 评审与提交

| 项目 | 审核要点 | 记录状态 |
| --- | --- | --- |
| 基线 | 发布版本、故事、分析模型和变更通道 | [SRS v1.0](SRS.md) · [评审](REVIEW.md) · [发布记录](SRS_CHANGELOG.md) · [变更流程](CHANGE_CONTROL.md) |
| 范围确认 | 复用来源是否明确，CR-01、CR-02 是否覆盖全部原故事，新增目标是否可验证 | [#40](https://github.com/lilong555/agentcloud-course/issues/40)、[#41](https://github.com/lilong555/agentcloud-course/issues/41) 已登记，课程意见按实际评审填写 |
| 详细设计与迭代计划 | 抽查 UC-22 角色权限与失败复验、UC-23 发布一致性、部署图与现场主机、接口与数据归属。逐项确认 M1、M2 由谁操作、能看到什么、怎样验收 | 见 [#51](https://github.com/lilong555/agentcloud-course/issues/51)，两项结论均待评审人签认 |
| 第 8 课 | M1、M2 均挂故事，首批 Issue 关联真实提交，部署图、测试计划、详细设计签认可查 | [M1](https://github.com/lilong555/agentcloud-course/milestone/1)、[M2](https://github.com/lilong555/agentcloud-course/milestone/2) 已建，[首个应用提交 8f1bfb1](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f) 可查，签认见 [#51](https://github.com/lilong555/agentcloud-course/issues/51) |
| 期末 | [游戏工位 v1.3.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.3.0) · [试玩与创作](https://github.com/lilong555/agentcloud-course/commit/bf8711b311115d8463acad5f159f03b7dd464587) · [CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) · [交付核对 #52](https://github.com/lilong555/agentcloud-course/issues/52) | [独立环境复现](TESTING.md#独立环境复现) · [课程试用 #26](https://github.com/lilong555/agentcloud-course/issues/26) · [开源贡献与演示问答](DEMO.md#开源贡献) |

## 抽查示例

从 US-29 的 [FR-14 验收](SRS_v1.1.md#新增故事与验收) 打开 [UC-22 顺序图](../../models/arcade.md#uc-22-分工与复验)，对应 [Worker](../../arcade/apps/worker/src/harness.ts)、[委托约束测试](../../arcade/tests/unit/delegation.test.ts) 与[邮差运行记录](../evidence/arcade.json)。在「创作现场」核对首次失败以及修复后的两局操作。从 [#46](https://github.com/lilong555/agentcloud-course/issues/46) 可定位到应用提交 [8f1bfb1](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f) 和对应 PR。

历史课堂材料见[第 03 课](LESSON03.md)、[第 12 周](WEEK12.md)和[原工作台指南](WORKBENCH.md)。
