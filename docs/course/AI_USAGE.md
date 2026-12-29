# AI 使用报告

## ArcadeForge 游戏工位

日期 2026-12-26 至 30 日 · 负责人 @lilong555 · 课程实现 [8f1bfb1](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f)

| 工具与环节 | 输入和采用的输出 | 核验与调整依据 |
| --- | --- | --- |
| OpenAI Codex 辅助开发 | 根据用户提供的方案、课程标准、原应用源码整理产品范围、模型、需求追溯和部署。实现工位选择、分工记录、截图采样、单模型接入和验收脚本 | 在 `cannlab` 执行构建和测试。复查工具参数错误、长事件批次与工位切换行为。测试记录见[报告](TESTING.md) |
| Codex 辅助开发与试玩 | [《赤砂前哨》](../../arcade/examples/red-dune/)的原创场景、射击交互与触控操作。为 Qwen 设计[玩法工具](../../arcade/apps/worker/src/studio-plan.ts)、[场景与素材](../../arcade/examples/studio/)及自定义代码接口 | 浏览器实测三波通关和重开。对照创作要求复核角色、地图、时限、计分和失败条件，检查[同题创作结果](TESTING.md#qwen-同题创作) |
| Qwen4-35B-A3B 驱动创作 | 规则附件与“第一座灯塔在正中间，点一次得 1 分”生成《点亮星港》。以“30 秒改为 45 秒，保留计分和画风”从原源码制作第二稿 | [规则](../../arcade/examples/live-input/lantern.md) · [首稿源码与生成来源](../../arcade/examples/cannlab-live/) · [实际请求与结果](../evidence/arcade.json) |
| Qwen4-35B-A3B 执行修复 | 《云端邮差》要求第一次按右键就能得分。独立浏览器反馈首次没有收到分数后，主创委托修复角色修改候选 | `083033e1` 的失败和复验记录均在[运行证据](../evidence/arcade.json)。实际玩家页面再次按右键得到 1 分 |
| Qwen4-35B-A3B 编排协作回放 | 从给定成员和交接事件选取重点，填写角色职责、视觉符号和时长。程序从已保存事件读取真实姓名和交付物，校验后绘制 | [指令与校验](../../arcade/apps/worker/src/film-handoffs.ts) · 邮差和星港第二稿均通过独立审片，点击成员可查原记录。星港首稿早期影片仅保留开头 |
| OpenAI Codex 辅助验收与材料整理 | 依据课程检查点设计空库、换版、断线和跨工位测试。用实机画面、服务端事件与测试日志编排[汇报](deliverables/ArcadeForge-课程答辩.pdf) | [实机记录](TESTING.md#独立环境复现) · 首次下载超时后调整安装等待时限，转发断开后改用私有套接字重连。自动检查结果单列，用户试用与个人审阅按事实登记 |
| OpenAI Codex 辅助交互验证 | 逐一打开演示链接，使用两个登录入口和触屏模拟检查玩家的操作路径 | 星港两个历史任务复现了登录后跳到其他作品的现象。两处登录入口保留同一任务地址，触屏按游戏声明的输入方式显示提示。见[页面回归](../../arcade/tests/e2e/)和[缺陷复验](TESTING.md#自动化结果与缺陷记录) |
| [Frontend Design](https://skills.sh/anthropics/skills/frontend-design) 与 Codex | 依据六款公开游戏的主题绘制像素插画、星港全景、标题与夜空背景。用像素绘图程序制作海岸、月光、灯塔和码头，使用 CSS 驱动灯光。宣传图用于选玩，卡片悬停或键盘聚焦显示公开游戏截图 | [游戏大厅](diagrams/arcade-home.png) · [原创像素插画](../../arcade/apps/web/src/art/) · [游戏卡片](../../arcade/apps/web/src/lobby.tsx) |
| [Web Design Guidelines](https://skills.sh/vercel-labs/agent-skills/web-design-guidelines) 与 [Interaction Design](https://skills.sh/wshobson/agents/interaction-design) | 检查触屏操作、键盘焦点、减少动态效果、表单等待与错误恢复。独立代码审查发现发布响应中断可锁住弹窗 | [验收记录](TESTING.md#大厅与创作台验收)覆盖重新核对、取消、修订冲突和保留输入。[浏览器测试](../../arcade/tests/e2e/history-edit.spec.ts)统计发布写入次数并检查焦点 |
| Codex 辅助回归和实录 | 根据公开试玩、任务历史与两轮复验设计浏览器操作，录制大厅与作者工位，增加点击标记、中文字幕和章节 | 用[会话测试](../../arcade/tests/integration/play.test.mjs)核对版本、凭证与事件去重。在[真实工位](TESTING.md#公网试玩与创作授权)核查未发送输入、两轮计分结果和发布前确认 |
| Codex 辅助界面设计与验证 | 依据[页面规范与使用场景 #82](https://github.com/lilong555/agentcloud-course/issues/82)梳理标题、控件、状态与键盘操作。大厅采用公开作品数据，雪谷灵感的[预览图](../../arcade/apps/web/src/art/snow.webp)取自原创 3D 游戏的实机画面 | 对照[大厅](diagrams/arcade-cover.webp)和[调参工位](diagrams/arcade-snow.webp)，检查筛选后的名次、窄屏布局、截图异常、保存与返回焦点。见[验收记录](TESTING.md#大厅与创作台验收) |

主创、设计、实现、修复、测量复核和可选影片使用 `cannlab` 的同一模型。角色具有独立的任务和工具权限。复核输入包括浏览器检查、画布尺寸、颜色分布与前后帧变化。角色命名、检查结论与游戏代码均可能由模型生成。

### 创作台如何采用模型输出

以「在三座小岛之间驾驶飞船，收集六颗水晶，躲避无人机，撞到三次失败」为例。任务 `740ce0be` 的模型草案选了火箭。[规则核对](../../arcade/apps/worker/src/intent.ts)识别出主角为飞船。交付配置保存飞船、水晶、无人机、6 个目标和 3 次容错，工位标出调整项。独立浏览器按设计坐标实际点击并重开复测。

3D 任务由 Qwen 决定战场、编队、难度与数值，[原创游戏模块](../../arcade/examples/red-dune/)负责场景、物理、输入和结算。创作者调参或从授权版本制作副本时，程序按白名单处理配置，调用验证浏览器，保留原稿。每项任务的模型请求和检查结果分别记录。[实测与覆盖范围](TESTING.md#授权改编与边玩边调)

## 人工审阅、反馈与采用范围

| 记录来源 | 人工判断 | 关联的实现与验证 |
| --- | --- | --- |
| [项目负责人反馈 #64](https://github.com/lilong555/agentcloud-course/issues/64) | 负责人要求取消答辩专用页面，保留玩家和创作者平时使用的操作。 | [PR #65](https://github.com/lilong555/agentcloud-course/pull/65) 移除专用入口与汇总接口。创作过程从实际任务读取，玩家从大厅打开公开作品。 |
| [项目负责人反馈 #66](https://github.com/lilong555/agentcloud-course/issues/66) | 进入游戏后难以找到返回按钮，部分页面对齐和切换体验欠佳。 | Codex 辅助实现试玩区返回、浏览位置恢复与自适应布局。用[浏览器回归](TESTING.md#大厅与创作台验收)核对首屏、全屏退出、长文案和减少动态效果。 |
| 本项目负责人对选题的审阅 | 先前的 Python 单项修复场景无法展示多工位用途。负责人选定游戏创作场景，要求保留多 Agent、多工位，现场直接看成品。 | [两款作品的演示](DEMO.md) · [工位选择与历史](../../arcade/apps/web/src/create.tsx) · [工位输入恢复测试](../../arcade/tests/e2e/history-edit.spec.ts) |
| 本项目负责人的部署约束 | 公网应用由阿里云托管，独立课程环境部署在 cannlab。两套环境的模型调用都使用 cannlab 上的同一模型。此要求决定了统一端点和独立浏览器接入方式。 | [Worker 启动](../../arcade/apps/worker/src/index.ts) · [部署图](../../models/arcade.md#部署图) · [模型核验](../../arcade/scripts/check-course.mjs) |
| [同源应用的人工试玩反馈](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/evidence/ai-collaboration-log.md#L57-L65) | 玩家在《月壤温室》通关后尝试鼠标和 Enter，发现结算页无法重开。这个行为问题由人工发现。 | [修复提交](https://github.com/lilong555/ArcadeForge/commit/95b1407e367a9410db623764e39b50c9fb864189)让 SDK 独立发出重开消息，宿主核对会话和状态后加载新一局。[本版回归](../../arcade/tests/e2e/play.spec.ts)用相同作品连玩三局。 |
| [同源应用的交互审阅](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/evidence/ai-collaboration-log.md#L43-L45) | 编辑后应允许取消，确认后才能从该处生成新稿。 | [历史起点与取消](../../arcade/apps/web/src/create.tsx) · [分支事务](../../arcade/tests/integration/history.test.mjs) |

## AI 产出的代码核验

**抽查一　星港计分。** [规则文件](../../arcade/examples/live-input/lantern.md)要求首座灯塔在正中。查看 [game.js](../../arcade/examples/cannlab-live/game.js) 的 `start` 和 `update`，首个目标为画布宽高的一半，命中判断后调用 `sdk.score`。浏览器在 960 × 600 逻辑画布点击 (480, 300)，首局和重开均得到 1 分。另以触屏模拟逐次得 1–5 分，核对胜利后能够重开。

**抽查二　云端邮差。** 独立课程库事件 #175（公网 #774）显示浏览器发出右键但没有收到分数。模型调用 `read_file`、`patch_file` 和 `run_static_check` 后提交修复，事件 #196（公网 #795）显示原操作与重开后操作均得 1 分。实际记录保留在 [jobs 第四项](../evidence/arcade.json)，测试约束见[验收步骤](../../arcade/tests/unit/gameplay.test.ts)。

**抽查三　规则附件。** [#74](https://github.com/lilong555/agentcloud-course/issues/74) 的样本在正确顺序下能通关，提前点下一座也能得分。[测试用例](https://github.com/lilong555/agentcloud-course/blob/df8aac338516d3a963a589d561a13c43353bd5e4/arcade/tests/worker/studio.test.mjs#L104)让模型草案提供「任意点击」，再核对附件中的「每次只有一座处于待激活状态」是否生效。规则提取区分自由点击、逐个激活和命中换位。[20 秒任务](../evidence/arcade-acceptance.json#L749-L950)由 Qwen 完成四次调用，验证器按既定路径复验两局。Codex 辅助另做[十次点击](../evidence/arcade-acceptance.json#L184-L237)，覆盖先点第二座、重复点击和重开后先点末座。

**验收范围。** 另一份 30 秒游戏的检查只声明了第一次命中。外部脚本假设能读到六个坐标，遇到数量差异后停止。根据已生成源码提取实际坐标，对照候选摘要后用同一个包补测，得到[两局共 25 项结果](../evidence/arcade-acceptance.json#L238-L423)。这两次验证分别保留，便于审核原任务检查了哪些动作。

**责任与证据。** 产品范围、部署要求和既有人工反馈由项目负责人提供。课程版的代码编写、测试设计、执行、缺陷调整和文档编排由 Codex 辅助完成，游戏源码与复核结论由 Qwen 工具调用产生。上述抽查来自源码核对与浏览器自动化运行。课程版两款游戏的本人独立操作和教师结论，按实际发生的日期与版本写入[评审记录](https://github.com/lilong555/agentcloud-course/issues/51)。

## 提交材料与个人练习

Codex 辅助从任务事件、实机画面和 CI 记录整理[答辩 PDF](deliverables/ArcadeForge-课程答辩.pdf)及[备用录像](https://github.com/lilong555/agentcloud-course/releases/download/v1.4.0/ArcadeForge.mp4)。画面注明播放速度，时长数据使用服务端记录。核验包括逐页检查、二维码解码、章节和字幕检查，以及[追溯矩阵](README.md#逐条核对故事)的提交与测试行校对。开源贡献链接指向原仓库已合入的 PR。

[软件工程平时作业 #76](https://github.com/lilong555/agentcloud-course/issues/76) 使用同一台 cannlab 的 Qwen 生成《萤火果园》初稿。负责人确认了 `node --check game.js` 这一次命令。语法检查退出码为 0，独立浏览器发现连续输入会让蛇在第 10 步提前撞墙。Codex 辅助将转向规则改为每拍采用第一次有效输入，复验键盘和触屏的 16 个观察点。Qwen 通过 `check_round` 读取两份结果，Harness 依据工具回执给出结论。[真实调用](../../homework/lilong555/records/qwen.json) · [两版结果](../../homework/lilong555/records/harness.json) · [个人需求分析总结](../../homework/lilong555/个人需求分析总结.md)

## AgentCloud 基线记录

AI 辅助用于资料整理、文档起草、代码建议与测试设计。提交者负责核对事实、许可、运行结果和需求一致性，并在 PR 中记录采用的内容与验证方法。

| 日期 | 工具 | 辅助任务 | 产出范围 | 核验依据 |
| --- | --- | --- | --- | --- |
| 2026-12-04 | OpenAI Codex | 第 12 周项目分析建模 | 19 个领域类的职责、3 个类图视图、4 张状态图、17 张顺序图、模型追溯与再生成脚本、离线阅读页、课堂讲稿和互查表 | SRS v1.0、17 个主备选用例、生命周期与回执源码；模型引用、状态可达性、追溯生成与 Mermaid 实际渲染；邻组评审按课堂真实记录填写 |
| 2026-11-20 | OpenAI Codex | AgentCloud 个人 AI 云端工作台的产品叙事与课程规划 | 课程首页、选题、产品故事、用户调研计划、Web 工作台验收与分工；课程协作模板与 CI 配置 | 项目源码、API、架构、调度与存储协议、既有配对实验及版本锁；自动检查结果见 Course CI |
| 2026-11-27 | OpenAI Codex | 第 03 课需求基线与分析准备 | 24 条故事与 Issue、SRS、用例图及详述、追溯矩阵、变更模板、评审与发布材料、分析模型草稿 | 用户提供课程 PDF、现有需求与源码协议；文档追溯检查、图形渲染和 Course CI；用户确认评审通过，教师签字按实际记录 |
| 2026-12-03 | OpenAI Codex | 个人工作台实现与自动验收 | Web 界面、后台任务、目录工具、登录、持续启动、分析模型、需求追溯、执行配额与 FIFO 排队、自动调度和资源看板；四步演示引导、成果直达、文件核对、草稿保留、产品首页与讲稿 | Go 竞态测试、Python runtime 测试、三次浏览器完整流程、三工位共享两槽位、模型等待自动释放与接续、刷新与重启、草稿切换与刷新、文件核对、键盘焦点、1440×900 / 390×844 布局与真实截图；人工试用与成员评审按实际记录 |

用户访谈、问卷结果和成员身份由实际采集与组队信息填写。每次提交在 PR 中写明 AI 工具、使用任务、采用的输出，以及执行的检查；评审者核对涉及的事实与验收结果。
