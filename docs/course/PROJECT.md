# AgentCloud 课程项目 · ArcadeForge 游戏创作工位

**选题**　面向个人创作者和校园活动组织者的多 Agent 游戏创作工作台。用户可以从一句玩法开始，也可以从喜欢的公开作品出发，在独立工位里试玩、调参、复验和分享。

社团招新需要一局适合新手的短挑战。负责人试玩《赤砂前哨》，把三波机甲改为两波无人机。随后去星港和邮差工位，分别确认限时修改和计分修复的结果。[产品故事](PRODUCT_STORY.md) · [课程答辩 PDF](deliverables/ArcadeForge-课程答辩.pdf) · [12 分钟演示](DEMO.md)

课程应用复用 [ArcadeForge delivery-v2](https://github.com/lilong555/ArcadeForge/tree/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7) 的 React、Fastify、PostgreSQL、RustFS、动态委托、浏览器验证器和游戏运行时。课程工作包括 `cannlab` 统一模型接入、项目切换、真实分工与修复记录、截图测量、远端部署及可复查的验收。开发和测试由 [@lilong555](TEAM.md) 独立负责。

## 里程碑与验收

| 里程碑 | 用户能完成的事 | 通过条件 | 实测结果 |
| --- | --- | --- | --- |
| [M1](https://github.com/lilong555/agentcloud-course/milestone/1) · 12/26–12/31，账户与试玩 | 游客选游戏、计分、重开，作者登录后切换游戏工位 | 至少三款远端作品。公开清单和文件摘要一致。访客读取个人任务返回 401，未发布草稿的公开清单返回 404。切换工位可找回各自输入 | 公网 7 款、45 个文件，独立库 5 款、33 个文件。赤砂前哨 4305 分通关，星港 5 分通关并重开。两个草稿受到保护。跨工位草稿回填通过 |
| [M2](https://github.com/lilong555/agentcloud-course/milestone/2) · 1/1–1/7，创作与发布 | 交规则、看委托和检查、试玩与发布、基于旧版修改 | 至少一个由 `cannlab` 生成并发布的作品。有任务、工具、实际得分、重开和版本记录。制作新稿时公开版仍可玩 | 星港 30 秒版已发布、45 秒版可预览。邮差按键检查发现问题，修复一次后两局通过 |

两个里程碑按验收、试用和提交日期安排。M1 对应 US-25 至 US-27、T01 至 T03，M2 对应 US-28 至 US-30、T04 至 T06。两次验收均执行 T07，现场核对访客权限与公开文件摘要。各项实现和用例见[故事追溯](SRS_v1.1.md#新增故事与验收)。新增故事 [#42](https://github.com/lilong555/agentcloud-course/issues/42) 至 [#47](https://github.com/lilong555/agentcloud-course/issues/47) 分别归入这两个里程碑。[应用实现](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f) · [工程交付](https://github.com/lilong555/agentcloud-course/issues/52)。

**M2 创作与改编**　[#72](https://github.com/lilong555/agentcloud-course/issues/72) 结合六条游戏工位故事，覆盖从公开作品进入独立草稿、调整规则并复验、授权分享和来源追溯。通过条件包括原作保持原样、私有内容按账号隔离、重试只交付一个版本、关闭许可后拒绝新的改编请求。[对应需求与代码](SRS_v1.1.md#从试玩到授权改编) · [双账号实测](TESTING.md#授权改编与边玩边调)

**可复现的验收**　访客完成星港计分与重开，作者核对两轮复验和跨工位输入恢复。独立环境从空库完成创作、发布、改稿与重启，验证同一链接的 30 秒版、45 秒版和重新发布原版。[测试报告](TESTING.md) · [独立环境复现](TESTING.md#独立环境复现) · [实机录屏](https://github.com/lilong555/agentcloud-course/releases/download/v1.4.0/ArcadeForge.mp4)

**交付记录**　[游戏工位 v1.4.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.4.0) · [工作台首版 v0.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v0.1.0) · [游戏工位首版 v1.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.1.0) · [本轮验收 #77](https://github.com/lilong555/agentcloud-course/issues/77) · [三项 CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml)。需求基线为 [SRS v1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0)。游戏工位的范围、详细设计与迭代计划见[课程评审 #51](https://github.com/lilong555/agentcloud-course/issues/51)。

## 两轮迭代回顾

计划日期用于安排里程碑验收。下表记录已经执行的工程检查，日期按北京时间。

| 目标 | 从操作中发现的问题 | 决定与可复验结果 |
| --- | --- | --- |
| M1 · 12 月 26–27 日，选玩与返回 | [#66](https://github.com/lilong555/agentcloud-course/issues/66) 从筛选结果进入试玩后，玩家想直接返回原位置。全屏和加载阶段也要保留退出路径 | [PR #67](https://github.com/lilong555/agentcloud-course/pull/67) 让舞台在加载、失败、试玩和全屏时都能返回。桌面、手机竖屏与横屏三次核对原卡片、滚动位置和退出事件。[回归记录](TESTING.md#大厅与创作台验收) · [主线检查](https://github.com/lilong555/agentcloud-course/actions/runs/52014026995) |
| M2 · 12 月 27 日，改编、复验与发布 | [#72](https://github.com/lilong555/agentcloud-course/issues/72) 要求保留原作、允许独立发布。[#74](https://github.com/lilong555/agentcloud-course/issues/74) 暴露了只按正确顺序试玩时漏掉的计分问题 | [PR #73](https://github.com/lilong555/agentcloud-course/pull/73) 单独保存改编版本和授权来源。[PR #75](https://github.com/lilong555/agentcloud-course/pull/75) 对逐个激活的玩法增加错序和重复点击检查。隔离库发布《雪谷试飞》后原作未变，《夜幕信号》首轮按序得 6 分。[主线检查](https://github.com/lilong555/agentcloud-course/actions/runs/52075030402) · [两局操作](../evidence/arcade-acceptance.json#L184-L237) |

**复盘。** 试玩路径要从玩家找到游戏开始，直到回到原来那张卡片。游戏规则要有能区分两种实现的操作。例如按 1 到 6 的顺序点击，两种规则都能通关。先点第二座，才看得出游戏是否遵循光圈提示。[验收原文](SRS_v1.1.md#逐个激活的验收规则)

## 交付日程

| 日期 | 重点 | 完成依据 |
| --- | --- | --- |
| 12/26–27 | 确认 CR-01、CR-02 和三个 ADR，向教师核对个人项目评审方式 | [需求变更](SRS_v1.1.md)、[设计](../../models/arcade.md)与[决策](../adr/0004-0006-arcade.md)完成评审，意见可追溯 |
| 第 8 课前一天 24:00 前 | 登记 M1、M2 及故事，提交首批实现、详细设计、部署图和测试计划 | 每个里程碑有验收标准和关联 Issue，M1 有提交与 PR，设计有真实签认。区分本版评审与历史 [#38](https://github.com/lilong555/agentcloud-course/issues/38) 与 [#39](https://github.com/lilong555/agentcloud-course/pull/39) 的范围 |
| 12/28–31 | 复核 M1，按第 8 课检查点核对 CI、可运行版本与发布说明 | 演示账户和新账户分别验收，Actions 对提交通过，首个可运行版本有实际 Tag 与 Release |
| 1/1–3 | 复核 M2、试用新创意和旧稿分支 | 提交、重试、复验、发布、重新游玩均可追溯。草稿与已发布版本能独立核查 |
| 1/4–5 | 组织真实试用，逐条核对故事与审核记录 | 保存匿名观察、问题、修复依据。随机抽取 7 条检查需求、模型、代码提交与测试 |
| 1/6–7 | 按封仓候选版本复查部署，做 12 分钟演示、8 分钟问答彩排 | 八类入口、版本和 CI 记录可查。现场跑权限与完整性检查，复核备用录屏和《AI 使用报告》 |
| 2027/1/8 中午 12:00 前 | 核对课程仓库封存范围 | 以该时刻 GitHub 中的文档、Issue、PR、CI 与版本为准 |

课程版覆盖游戏创作、检查、版本发布与访问控制。创作者可逐版授权，玩家可看七日热玩、按作者浏览并分享海报。[双账号授权验收](TESTING.md#授权改编与边玩边调) · [现场演示与问答](DEMO.md) · [开源贡献](DEMO.md#开源贡献)
