# ArcadeForge · 多 Agent 游戏创作工位

**[开启星港之夜](https://arcade.liyinlong.me/show)**　·　[看制作回放](https://arcade.liyinlong.me/show?scene=studio)　·　[玩六款游戏](https://arcade.liyinlong.me/)　·　[进入创作台](https://arcade.liyinlong.me/create)

一个人负责社团招新，两个摊位都在等游戏。手机区的同学想多玩 15 秒，键盘区的邮差却收不到第一封信。**每款游戏一个工位，AI 分工制作和复验，负责人试玩后决定发布哪一版。**

<a href="https://arcade.liyinlong.me/show">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/course/diagrams/arcade-night.webp">
    <img src="docs/course/diagrams/arcade-night.gif" width="100%" alt="星港之夜实录，右边是触屏模拟，左边是同一场投影。第五盏灯亮起，海湾上空绽放烟花。">
  </picture>
</a>

**[汇报与答辩 PDF](docs/course/deliverables/ArcadeForge-第7课汇报与答辩.pdf)**　·　**[实机录屏 MP4 · 1 分 49 秒](https://github.com/lilong555/agentcloud-course/releases/download/v1.2.0/ArcadeForge-show.mp4)**　·　[12 分钟演示](docs/course/DEMO.md)　·　[版本 v1.2.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.2.0)　·　[部署指南](arcade/README.md)

## 先玩一局

**一起点灯。** 投影打开[星港之夜](https://arcade.liyinlong.me/show)，点二维码放大。观众扫码后轻触画面开始，再点中央的灯塔。全场每集齐五盏灯，海湾就放一次烟花。独自演示时点「在这里玩」。

**看它怎么做出来。** 在同一页切到「制作回放」，用方向键或翻页笔走过五个环节。点「实现」对照两个时长，点「修复」看两轮计分结果。回到大屏，继续刚才那一场。两种体验都可免登录使用。

| [在大厅挑一款游戏](https://arcade.liyinlong.me/) | [走进像素工作室](https://arcade.liyinlong.me/show?scene=studio) |
| --- | --- |
| [![游戏大厅的灯塔海湾、游戏搜索和收藏](docs/course/diagrams/arcade-home.png)](https://arcade.liyinlong.me/) | [![主创、设计、实现、试玩、修复五个角色的制作回放](docs/course/diagrams/arcade-studio.webp)](https://arcade.liyinlong.me/show?scene=studio) |

## 两个工位，两次决定

| 《点亮星港》要给新手多留 15 秒 | 《云端邮差》按右键能得分吗 |
| --- | --- |
| [![作者工位里的星港 45 秒草稿](docs/course/diagrams/arcade-create.png)](https://arcade.liyinlong.me/show?scene=studio&step=3) | [![同一次向右操作的首次失败和修复复验](docs/course/diagrams/arcade-team.png)](https://arcade.liyinlong.me/show?scene=studio&step=4) |
| [大厅版](https://arcade.liyinlong.me/play/d5dcac35-9994-471e-935e-a7dca63bbf62)继续开放 30 秒。作者可以先试玩 45 秒稿，比较两版后再发布。 | 首次检查时浏览器按下右方向键，得分尚未上报。主创委托修复，复验时首局和重开各得 1 分。 |

获授权的作者可在[星港工位](https://arcade.liyinlong.me/create/d5dcac35-9994-471e-935e-a7dca63bbf62?job=2614c79e-dd20-42dd-a1c1-05a9b04d2ed2)写下一条想法，用「我的工位」切到[邮差工位](https://arcade.liyinlong.me/create/bf0f4f65-d5ea-41b5-b99c-e1533a30f7fb?job=083033e1-13a5-4036-9973-68b63a91f5dd)查看两轮检查，再切回来找回输入。[产品故事](docs/course/PRODUCT_STORY.md) · [创作记录](docs/evidence/arcade.json)

公网应用部署在阿里云，游戏由独立域名加载。创作、改稿、修复和复核统一使用 `cannlab` 上的 **Qwen4-35B-A3B**。五幕演示回放取自已有任务。独立课程环境保留四款游戏与课堂样例。[公网验收](docs/course/TESTING.md#公网试玩与创作授权) · [场次与点灯](docs/course/TESTING.md#星港之夜现场验收) · [公开游戏包](arcade/examples/cannlab-live/)

## 课程交付

| 材料 | 入口 |
| --- | --- |
| 调研 | [试用计划](docs/course/RESEARCH_PLAN.md) · [调研记录](docs/course/RESEARCH_REPORT.md) |
| 用户故事 | [GitHub 故事](https://github.com/lilong555/agentcloud-course/issues?q=is%3Aissue%20label%3Astory) · [24 条基线故事](docs/course/USER_STORIES.md) · [课程变更与新增故事](docs/course/SRS_v1.1.md) |
| 需求 | [SRS v1.0 Release](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [30 条故事追溯](docs/course/TRACEABILITY.md) · [v1.1 待评审稿](docs/course/SRS_v1.1.md) |
| 分析模型源文件 | [用例、类图、状态与顺序图](models/arcade.md) · [Mermaid 源文件](models/arcade/) · [v1.0 模型库](models/) |
| 设计与 ADR | [系统架构](models/arcade.md#系统架构) · [构件与接口](models/arcade.md#构件与接口) · [数据模型](models/arcade.md#数据模型) · [架构决策](docs/adr/0004-0006-arcade.md) · [评审记录](https://github.com/lilong555/agentcloud-course/issues/51) |
| 部署 | [部署图](models/arcade.md#部署图) · [运行指南](arcade/README.md) |
| 测试与 CI | [测试计划和报告](docs/course/TESTING.md) · [界面验收](docs/course/TESTING.md#大厅与创作台验收) · [102 项自动化测试](https://github.com/lilong555/agentcloud-course/actions/runs/51992064771) · [Actions 记录](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) |
| AI 使用报告 | [工具、提示、审核与实测](docs/course/AI_USAGE.md) · [个人分工](docs/course/TEAM.md) |

[![Course CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml/badge.svg)](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml)　[里程碑计划](docs/course/PROJECT.md) · [M1](https://github.com/lilong555/agentcloud-course/milestone/1) · [M2](https://github.com/lilong555/agentcloud-course/milestone/2) · [Tags](https://github.com/lilong555/agentcloud-course/tags) · [课程导航](docs/course/README.md)

## 源码与来源

课程应用位于 [arcade/](arcade/)，复用作者的 [ArcadeForge delivery-v2](https://github.com/lilong555/ArcadeForge/tree/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7)。课程实现涵盖远端单模型接入、多工位切换、团队交接记录、截图采样、验收和部署。AgentCloud v1.0 的原型代码、实验与设计可从[原项目说明](README.upstream.md)、[原工作台](docs/course/WORKBENCH.md)和[来源记录](NOTICE)查阅。
