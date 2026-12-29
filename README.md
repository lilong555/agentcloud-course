# ArcadeForge · 多 Agent 游戏创作工位

**[打开创作台](https://arcade.liyinlong.me/create)**　·　[逛游戏大厅](https://arcade.liyinlong.me/)　·　[3D 射击《赤砂前哨》](https://arcade.liyinlong.me/play/d9bba31a-0672-442e-a3c9-1416afd6b9a5)　·　[试玩《点亮星港》](https://arcade.liyinlong.me/play/d5dcac35-9994-471e-935e-a7dca63bbf62)

**玩到喜欢的游戏，亲手改一局。** 从作者开放改编的作品出发，换战场、调难度，马上试玩。也可以写下一句玩法，让 AI 分工设计、制作和检查。每款游戏都有自己的工位，作者决定把哪一版交给玩家。

[![ArcadeForge 游戏大厅，试玩赤砂前哨或挑选一款像素游戏](docs/course/diagrams/arcade-cover.webp)](https://arcade.liyinlong.me/)

**[实机录屏 · 2 分 50 秒](https://github.com/lilong555/agentcloud-course/releases/download/v1.4.0/ArcadeForge.mp4)**　·　[版本 v1.4.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.4.0)　·　[部署指南](arcade/README.md)　·　[答辩 PDF](docs/course/deliverables/ArcadeForge-课程答辩.pdf)　·　[操作提纲](docs/course/DEMO.md)

## 把沙漠前哨变成雪谷挑战

1. 打开[《赤砂前哨》](https://arcade.liyinlong.me/play/d9bba31a-0672-442e-a3c9-1416afd6b9a5)，瞄准机甲开火。用创作者账号选择「制作我的版本」，确认创建独立草稿。
2. 在「边玩边调」里把开场标题改为「雪谷试飞」，选极地雪谷、两波无人机，每波四架。点「对比原稿」切回原场景。调整参数时舞台直接重开，随时可以恢复原稿。
3. 点「保存为新版本」，由独立浏览器复验首局和重开。确认发布后，玩家可以扫码试玩、查看原作和作者的其他游戏。

[![雪谷试飞的创作工位，左侧调整规则，右侧正在试玩第一波无人机](docs/course/diagrams/arcade-snow.webp)](https://arcade.liyinlong.me/create)

图中有 5 项调整待保存。左侧能看到每一项的原值，右侧已进入雪谷第一波，场上还有 4 架无人机。也可以直接选[雪谷射击灵感](https://arcade.liyinlong.me/create?new=1&idea=arena)，登录后编辑玩法。[创作与调参实测](docs/course/TESTING.md#授权改编与边玩边调) · [七日热玩](https://arcade.liyinlong.me/?order=popular)

## 从一句玩法开始

> 做一款 30 秒的海边点灯游戏。第一座灯塔在正中央，点亮后换个位置。点满五座就获胜，误点保留分数。

在[创作台](https://arcade.liyinlong.me/create)写下操作规则、胜负条件，或附上[玩法文件](arcade/examples/live-input/lantern.md)。主创按任务分配设计和实现工作。独立浏览器实际操作游戏，检查得分与重开。作者可以从历史版本继续修改，查看一轮创作中谁做了什么。

**先点第二座信标，会加分吗？** 上传[《夜幕信号》规则](arcade/examples/live-input/beacons.md)，要求每次只激活一座。在[这次创作](docs/evidence/arcade-acceptance.json#L153-L237)中，先点第二座、再点第一座、重复点第一座，分别得到 0、1、1 分。按序点完六座获胜。[创作要求](docs/course/DEMO.md#现场输入) · [从一条故事查到测试](docs/course/README.md#逐条核对故事)

## 两个工位，两次决定

| 《点亮星港》给新手多留 15 秒 | 《云端邮差》按右键能得分吗 |
| --- | --- |
| [![星港工位的 45 秒草稿](docs/course/diagrams/arcade-create.png)](docs/course/diagrams/arcade-create.png) | [![邮差首次检查与修复复验](docs/course/diagrams/arcade-team.png)](docs/course/diagrams/arcade-team.png) |
| [玩家打开的链接](https://arcade.liyinlong.me/play/d5dcac35-9994-471e-935e-a7dca63bbf62)继续提供 30 秒版。作者先试玩 45 秒稿，再决定是否换版。 | 第一次向右飞，浏览器没有收到分数。修复后重试相同操作，首局和重开各得 1 分。 |

在[星港工位](https://arcade.liyinlong.me/create/d5dcac35-9994-471e-935e-a7dca63bbf62?job=2614c79e-dd20-42dd-a1c1-05a9b04d2ed2)写下一条新想法，通过「我的工位」切到[邮差工位](https://arcade.liyinlong.me/create/bf0f4f65-d5ea-41b5-b99c-e1533a30f7fb?job=083033e1-13a5-4036-9973-68b63a91f5dd)核对两轮检查，再切回来，刚才的输入仍在。[产品故事](docs/course/PRODUCT_STORY.md) · [任务记录](docs/evidence/arcade.json)

访客可免登录试玩、收藏和分享公开作品。查看本人私稿需要登录，提交创作和发布需要创作者权限。公网应用由阿里云托管，游戏从独立域名加载，模型请求统一交给 `cannlab` 的 **Qwen4-35B-A3B**。[公网验收](docs/course/TESTING.md#公网试玩与创作授权) · [独立课程环境](arcade/README.md#独立课程环境) · [公开游戏包](arcade/examples/cannlab-live/)

## 课程交付

| 材料 | 入口 |
| --- | --- |
| 调研 | [试用计划](docs/course/RESEARCH_PLAN.md) · [调研记录](docs/course/RESEARCH_REPORT.md) |
| 用户故事 | [GitHub 故事](https://github.com/lilong555/agentcloud-course/issues?q=is%3Aissue%20label%3Astory) · [24 条基线故事](docs/course/USER_STORIES.md) · [课程变更与新增故事](docs/course/SRS_v1.1.md) |
| 需求 | [SRS v1.0 Release](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [30 条故事追溯](docs/course/TRACEABILITY.md) · [v1.1 待评审稿](docs/course/SRS_v1.1.md) |
| 分析模型源文件 | [用例、类图、状态与顺序图](models/arcade.md) · [Mermaid 源文件](models/arcade/) · [v1.0 模型库](models/) |
| 设计与 ADR | [系统架构](models/arcade.md#系统架构) · [构件与接口](models/arcade.md#构件与接口) · [数据模型](models/arcade.md#数据模型) · [架构决策](docs/adr/0004-0006-arcade.md) · [技术评审与签认入口](docs/course/REVIEW.md) |
| 部署 | [部署图](models/arcade.md#部署图) · [运行指南](arcade/README.md) |
| 测试与 CI | [测试计划和报告](docs/course/TESTING.md) · [实机验收](docs/course/TESTING.md#从空库创作到访客回访) · [Actions 记录](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) |
| AI 使用报告 | [工具、提示、审核与实测](docs/course/AI_USAGE.md) · [个人分工](docs/course/TEAM.md) |

[![Course CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml/badge.svg)](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml)　[里程碑计划](docs/course/PROJECT.md) · [M1](https://github.com/lilong555/agentcloud-course/milestone/1) · [M2](https://github.com/lilong555/agentcloud-course/milestone/2) · [Tags](https://github.com/lilong555/agentcloud-course/tags) · [课程导航](docs/course/README.md)

[首个可运行工作台 v0.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v0.1.0) · [游戏工位首版 v1.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.1.0) · [八次检查点](docs/course/README.md#八次检查点) · [开源贡献与验证](docs/course/DEMO.md#开源贡献) · Agent Sandbox [#2492](https://github.com/kubernetes-sigs/agent-sandbox/pull/2492)、[#2222](https://github.com/kubernetes-sigs/agent-sandbox/pull/2222)

## 软件工程平时作业

[2453195](平时作业/2453195/)　·　[第一题 · 需求分析](平时作业/2453195/第一题.pdf)　·　[第二题 · 设计](平时作业/2453195/第二题.pdf)　·　[第三题 · Harness 四关实践](平时作业/2453195/第三题.pdf)

第三题以《夜幕信号》的计分规则为例。下载 PDF 后，可从附件面板提取源码和配置文件，也可直接阅读正文中的代码。

[个人需求分析总结](homework/lilong555/个人需求分析总结.md)　·　[Agent 与 Harness 练习](homework/lilong555/)　·　[《萤火果园》游戏源码](homework/lilong555/example/)　·　[浏览器复验](homework/lilong555/records/harness.json)

## 源码与来源

课程应用位于 [arcade/](arcade/)，复用作者的 [ArcadeForge delivery-v2](https://github.com/lilong555/ArcadeForge/tree/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7)。课程实现涵盖远端单模型接入、多工位切换、团队交接记录、截图采样、验收和部署。AgentCloud v1.0 的原型代码、实验与设计可从[原项目说明](README.upstream.md)、[原工作台](docs/course/WORKBENCH.md)和[来源记录](NOTICE)查阅。
