# AgentCloud · ArcadeForge 游戏创作工位

**[打开游戏大厅](https://arcade.liyinlong.me/)** · **[直接玩《点亮星港》](https://arcade.liyinlong.me/play/d5dcac35-9994-471e-935e-a7dca63bbf62)** · [进入创作台](https://arcade.liyinlong.me/create) · [手机扫码](docs/course/diagrams/arcade-qr.png)

社团招新要在两个摊位上做互动游戏。手机上的《点亮星港》已经开玩，想给新手多留 15 秒。另一边，《云端邮差》按右键却没得分。一个人如何同时管好两款作品，改完再交给玩家？

**每款游戏有自己的工位。** 写下规则，主创就能委托不同的 Agent 设计玩法、修改代码和复核结果。你可以直接试玩，查看哪一次检查发现了问题，选定满意的版本后再发布。

**[课堂汇报与答辩 PDF](docs/course/deliverables/ArcadeForge-第7课汇报与答辩.pdf)** · **[v1.1.0 实机录屏 · 80.8 秒](https://github.com/lilong555/agentcloud-course/releases/download/v1.1.0/ArcadeForge-demo.webm)** · [可运行版本 v1.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.1.0) · [演示步骤](docs/course/DEMO.md) · [产品故事](docs/course/PRODUCT_STORY.md) · [部署指南](arcade/README.md)

[![ArcadeForge 游戏大厅，点击即可试玩](docs/course/diagrams/arcade-home.png)](https://arcade.liyinlong.me/)

## 现场体验

<a href="https://arcade.liyinlong.me/"><img align="right" width="148" src="docs/course/diagrams/arcade-qr.png" alt="扫描二维码打开游戏大厅"></a>

**选一款玩。** [游戏大厅](https://arcade.liyinlong.me/) 可免登录试玩六款游戏，支持按游戏名、作者和标签查找。悬停或用键盘聚焦卡片可以看实机画面。点击爱心将游戏收藏在当前浏览器，试玩后返回原来的筛选结果。

**带一个想法来。** 在[创作台](https://arcade.liyinlong.me/create)选一个灵感，登录后补充规则。玩家可在当前标签页保存想法。获授权的创作者可上传素材、发送任务和发布游戏。从「我的工位」切换作品，在「任务历史」查看每一轮要求、分工和成品。同一标签页保留各工位的输入和上次查看的分支。

**验证两件事。** 访客可以直接[点亮第一座灯塔](https://arcade.liyinlong.me/play/d5dcac35-9994-471e-935e-a7dca63bbf62)。登录演示账号后，打开[星港 45 秒稿](https://arcade.liyinlong.me/create/d5dcac35-9994-471e-935e-a7dca63bbf62?job=2614c79e-dd20-42dd-a1c1-05a9b04d2ed2)，点「试玩大厅版 v1」比较两版。再到[邮差工位](https://arcade.liyinlong.me/create/bf0f4f65-d5ea-41b5-b99c-e1533a30f7fb?job=083033e1-13a5-4036-9973-68b63a91f5dd)，从「创作现场」查看修复前后的截图，按一次右键核对得分。

<br clear="right">

| 试玩与改稿 | 团队与验收 |
| --- | --- |
| [![点亮星港创作台](docs/course/diagrams/arcade-create.png)](docs/course/DEMO.md) | [![云端邮差的检查与修复](docs/course/diagrams/arcade-team.png)](docs/course/TESTING.md) |
| 《点亮星港》已发布 30 秒版，45 秒版留在草稿。两版能分别试玩。 | 《云端邮差》首次检查发现向右移动后未上报分数。修复后，首局和重开均得到 1 分。 |

公网版由阿里云托管，游戏文件通过独立域名加载。课程创作、改稿、修复、复核和协作回放使用 `cannlab` 的 **Qwen4-35B-A3B**。四款游戏的独立课程环境及启动命令见[部署指南](arcade/README.md)。[公网验收](docs/course/TESTING.md#公网试玩与创作授权) · [运行证据](docs/evidence/arcade.json) · [空库创作与换版实测](docs/course/TESTING.md#独立环境复现) · [游戏包与生成记录](arcade/examples/cannlab-live/)

## 课程交付

| 材料 | 入口 |
| --- | --- |
| 调研 | [试用计划](docs/course/RESEARCH_PLAN.md) · [调研记录](docs/course/RESEARCH_REPORT.md) |
| 用户故事 | [GitHub 故事](https://github.com/lilong555/agentcloud-course/issues?q=is%3Aissue%20label%3Astory) · [24 条基线故事](docs/course/USER_STORIES.md) · [课程变更与新增故事](docs/course/SRS_v1.1.md) |
| 需求 | [SRS v1.0 Release](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [30 条故事追溯](docs/course/TRACEABILITY.md) · [v1.1 待评审稿](docs/course/SRS_v1.1.md) |
| 分析模型源文件 | [用例、类图、状态与顺序图](models/arcade.md) · [Mermaid 源文件](models/arcade/) · [v1.0 模型库](models/) |
| 设计与 ADR | [系统架构](models/arcade.md#系统架构) · [构件与接口](models/arcade.md#构件与接口) · [数据模型](models/arcade.md#数据模型) · [架构决策](docs/adr/0004-0006-arcade.md) · [评审记录](https://github.com/lilong555/agentcloud-course/issues/51) |
| 部署 | [部署图](models/arcade.md#部署图) · [运行指南](arcade/README.md) |
| 测试与 CI | [测试计划和报告](docs/course/TESTING.md) · [界面验收](docs/course/TESTING.md#大厅与创作台验收) · [PR #55 检查](https://github.com/lilong555/agentcloud-course/pull/55/checks) · [Actions 记录](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) |
| AI 使用报告 | [工具、提示、审核与实测](docs/course/AI_USAGE.md) · [个人分工](docs/course/TEAM.md) |

[![Course CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml/badge.svg)](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml)　[里程碑计划](docs/course/PROJECT.md) · [M1](https://github.com/lilong555/agentcloud-course/milestone/1) · [M2](https://github.com/lilong555/agentcloud-course/milestone/2) · [Tags](https://github.com/lilong555/agentcloud-course/tags) · [课程导航](docs/course/README.md)

## 源码与来源

课程应用位于 [arcade/](arcade/)，复用作者的 [ArcadeForge delivery-v2](https://github.com/lilong555/ArcadeForge/tree/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7)。课程实现涵盖远端单模型接入、多工位切换、团队交接记录、截图采样、验收和部署。AgentCloud v1.0 的原型代码、实验与设计可从[原项目说明](README.upstream.md)、[原工作台](docs/course/WORKBENCH.md)和[来源记录](NOTICE)查阅。
