# ArcadeForge 课程交付导航

[游戏大厅](https://arcade.liyinlong.me/) · [创作台](https://arcade.liyinlong.me/create) · [答辩 PDF](deliverables/ArcadeForge-课程答辩.pdf) · [现场操作与问答](DEMO.md) · [备用录屏](https://github.com/lilong555/agentcloud-course/releases/download/v1.4.0/ArcadeForge.mp4) · [部署与恢复](../../arcade/README.md) · [项目首页](../../README.md)

**从试玩到发布。** 社团负责人给新手准备一局短挑战。用《赤砂前哨》的授权版本制作《雪谷试飞》，让老玩家照常从原链接进入。新游戏《夜幕信号》从一份[规则附件](../../arcade/examples/live-input/beacons.md)开始，创作者先试错序点击，再决定是否采用这份草稿。[产品故事](PRODUCT_STORY.md) · [从空库创作到访客回访](TESTING.md#从空库创作到访客回访)

**投屏顺序。** PDF 第 1–3 页讲场景、改编和复验，第 4–7 页讲 M1、M2、部署与权限，第 8–9 页从信标点击追到实现和测试。第 10 页是 12 分钟操作路线，第 11 页为问答，第 12 页查交付物，第 13 页为评审单，第 14 页打开 [Agent Sandbox 已合入的两项贡献](DEMO.md#开源贡献)。

## 八类交付物

| 课程资料 | 当前材料 | 对照依据 |
| --- | --- | --- |
| 调研 | [招新场景试用](RESEARCH_PLAN.md) · [调研记录](RESEARCH_REPORT.md) | 人工反馈、同类案例、工程复测与课程试用分别登记 |
| 故事 | [基线 24 条](USER_STORIES.md) · [新增 6 条](SRS_v1.1.md#新增故事与验收) | [GitHub Issue](https://github.com/lilong555/agentcloud-course/issues) |
| 需求 | [v1.0 Release](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [当前评审稿](SRS_v1.1.md) | [30 条故事追溯](TRACEABILITY.md) · [两项变更](SRS_v1.1.md#变更申请) |
| 分析模型 | [游戏工位](../../models/arcade.md) · [图源](../../models/arcade/) | [v1.0 模型](../../models/README.md) · [原分析评审](MODEL_REVIEW.md) |
| 设计 | [架构](../../models/arcade.md#系统架构) · [构件与接口](../../models/arcade.md#构件与接口) · [数据模型](../../models/arcade.md#数据模型) | [ADR-0004 至 0006](../adr/0004-0006-arcade.md) |
| 部署 | [部署图](../../models/arcade.md#部署图) | [公网与独立库](../../arcade/README.md) · [远端管理](../../arcade/scripts/cannlab.py) |
| 测试与 CI | [测试计划与报告](TESTING.md) · [星港与邮差](../evidence/arcade.json) · [信标与改编](../evidence/arcade-acceptance.json) | [测试源码](../../arcade/tests/) · [CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) |
| AI 使用 | [AI 使用报告](AI_USAGE.md) | [个人职责](TEAM.md) |

## 八次检查点

| 课次 | 查什么 | 仓库记录 |
| --- | --- | --- |
| 1 · 选题与建仓 | 项目目标、个人职责、分支与 PR | [选题 #1](https://github.com/lilong555/agentcloud-course/issues/1) · [仓库与验证 #2](https://github.com/lilong555/agentcloud-course/pull/2) · [产品场景 #4](https://github.com/lilong555/agentcloud-course/pull/4) · [职责](TEAM.md) |
| 2 · 需求获取 | 调研依据、角色、用户目标与验收条件 | [调研](RESEARCH_REPORT.md) · [基线故事 #6 至 #29](USER_STORIES.md) · [故事 Issue](https://github.com/lilong555/agentcloud-course/issues?q=is%3Aissue%20label%3Astory) |
| 3 · 需求规格 | 需求基线、用例、变更通道与版本 | [任务 #5](https://github.com/lilong555/agentcloud-course/issues/5) · [PR #30](https://github.com/lilong555/agentcloud-course/pull/30) · [SRS v1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [变更流程](CHANGE_CONTROL.md) |
| 4 · 分析建模 | 类图、状态图、逐用例顺序图 | [任务 #36](https://github.com/lilong555/agentcloud-course/issues/36) · [模型 PR #37](https://github.com/lilong555/agentcloud-course/pull/37) · [图源](../../models/) |
| 5 · 需求分析评审 | 对照用例核对模型、异常路径及追溯 | [分析与评审 #38](https://github.com/lilong555/agentcloud-course/issues/38) · [基线资料](MODEL_REVIEW.md) · [交付矩阵](TRACEABILITY.md) |
| 6 · 概要设计 | 架构、数据、接口、ADR 与方案取舍 | [历史设计稿 #39](https://github.com/lilong555/agentcloud-course/pull/39) · [游戏工位 PR #53](https://github.com/lilong555/agentcloud-course/pull/53) · [架构与接口](../../models/arcade.md#构件与接口) · [三项 ADR](../adr/0004-0006-arcade.md) |
| 7 · 详细设计与迭代 | Worker 复验流程、两轮目标、测试人、部署 | [技术核对](REVIEW.md) · [评审 #51](https://github.com/lilong555/agentcloud-course/issues/51) · [M1](https://github.com/lilong555/agentcloud-course/milestone/1) · [M2](https://github.com/lilong555/agentcloud-course/milestone/2) · [首批实现](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f) |
| 8 · 持续集成与版本 | 运行测试，复现两次迭代和发布 | [CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) · [工作台首版 v0.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v0.1.0) · [游戏工位首版 v1.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.1.0) · [v1.4.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.4.0) · [交付 #77](https://github.com/lilong555/agentcloud-course/issues/77) |

## 逐条核对故事

[交付矩阵](TRACEABILITY.md#游戏工位交付追溯)中有 30 行。现行计划涵盖 M1 的 9 条、M2 的 14 条，另 7 条归档提案保留 v1.0 的模型与实现。对照[基线故事逐项影响](SRS_v1.1.md#基线故事逐项影响)可查原需求的沿用范围。

例如 [US-29 #46](https://github.com/lilong555/agentcloud-course/issues/46) 要看见生成结果经过了哪些检查。沿 [FR-14](SRS_v1.1.md#逐个激活的验收规则) → [UC-22](../../models/arcade.md#uc-22-分工与复验) → [提交 df8aac3](https://github.com/lilong555/agentcloud-course/commit/df8aac338516d3a963a589d561a13c43353bd5e4) → [测试第 104 行](https://github.com/lilong555/agentcloud-course/blob/df8aac338516d3a963a589d561a13c43353bd5e4/arcade/tests/worker/studio.test.mjs#L104) → [实机操作](../evidence/arcade-acceptance.json#L184-L237)，可以看到按序操作、错序和重开的结果。

在完整 Git 仓库根目录执行以下命令。需要 Python 3、Git 和已登录的 GitHub CLI。`--history` 逐个检查提交、源码路径与测试行。`--issues-json` 核对 GitHub 上的故事、负责人、优先级、里程碑与验收链接。

```bash
(
  set -e
  stories=$(mktemp)
  trap 'rm -f "$stories"' EXIT
  gh issue list -R lilong555/agentcloud-course --state all --label story --limit 100 \
    --json number,title,body,labels,assignees,milestone > "$stories"
  python3 scripts/course_requirements.py check --published --history --issues-json "$stories"
  python3 scripts/course_models.py check
)
```

## 评审与交付

[变更记录](SRS_CHANGELOG.md)收录 [CR-01](https://github.com/lilong555/agentcloud-course/issues/40) 与 [CR-02](https://github.com/lilong555/agentcloud-course/issues/41) 的申请、影响分析与技术交付。正式需求基线为 SRS v1.0，游戏工位采用 v1.1 评审稿的验收条目。技术核验、[课程评审 #38](https://github.com/lilong555/agentcloud-course/issues/38)、[详细设计与迭代计划签认 #51](https://github.com/lilong555/agentcloud-course/issues/51) 和[独立试用 #26](https://github.com/lilong555/agentcloud-course/issues/26) 分开登记。

[里程碑与复盘](PROJECT.md) · [2027 年 1 月 8 日 12:00 封存前核对](PROJECT.md#交付日程) · [软件工程个人作业](../../homework/lilong555/) · [第 03 课](LESSON03.md) · [第 12 周](WEEK12.md) · [早期工作台](WORKBENCH.md)
