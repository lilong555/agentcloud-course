# 游戏工位调研记录

**改动有没有生效？玩家会打开哪一版？** 这两个调研问题对应“点灯时间多 15 秒”和“方向键收信能否计分”两个任务。下列资料截至 2026-12-27，社团招新用作演示情境。

## 课程版负责人反馈

| 实际反馈 | 用什么方式验证 | 确认的产品行为 |
| --- | --- | --- |
| [#64](https://github.com/lilong555/agentcloud-course/issues/64) 作品要从普通用户的操作进入，主界面只保留通用创作与试玩 | 从大厅选一款作品，用普通创作者账号查看自己的任务，再从公开链接试玩 | [PR #65](https://github.com/lilong555/agentcloud-course/pull/65) 将单局计分、重开和分享留在玩家流程，分工与复验由真实任务提供。[实机验收](TESTING.md#公网试玩与创作授权) |
| [#66](https://github.com/lilong555/agentcloud-course/issues/66) 进入游戏后难以找到返回入口，页面有错位，切换生硬 | 桌面及手机横竖屏分别从筛选结果进入，试全屏返回、浏览器后退和原卡片焦点 | [PR #67](https://github.com/lilong555/agentcloud-course/pull/67) 将返回放进舞台控制区。三种视口回到原滚动位置，1366 × 768 下舞台与说明栏上下对齐。[检查数据](TESTING.md#大厅与创作台验收) |

两项反馈来自同一位项目负责人。浏览器走查用于复核行为，独立参与者按实际人数另行计数。

## 一次人工试玩如何改变产品

[原 ArcadeForge 的人工试玩记录](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/evidence/ai-collaboration-log.md#L57-L65)记载，玩家在《月壤温室》收齐 6/6 枚种晶，碰撞 0/3，倒计时还剩 29 秒。在结算画面点鼠标和按 Enter 都无法开始下一局。对招新摊位而言，第一位同学能通关，下一位同学却接不上。

| 需要核实的问题 | 证据与处置 |
| --- | --- |
| 错误发生在哪里 | 游戏已结算，绘制循环已停。重开需要一条独立于游戏帧更新的输入路径。 |
| 怎样保留已验证的游戏代码 | [原实现提交 95b1407](https://github.com/lilong555/ArcadeForge/commit/95b1407e367a9410db623764e39b50c9fb864189) 让 SDK 在结算后发出重开请求，宿主检查来源、版本和加载标识，再以新实例开始。 |
| 原问题是否解决 | [三局复验数据](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/evidence/delivery/terminal-restart.json) 中首局 6 分，Enter 和鼠标两次重开均先复位到 0 分，随后再次达到 6 分。 |
| 课程版能否复现修复结果 | 课程库公开版本 `3912da5f` 与上述记录的完整版本编号一致。实际加载的游戏源码与[导入游戏](../../arcade/examples/imported-live/game.js)一致，舞台使用[当前 SDK](../../arcade/packages/runtime/public/runtime-sdk.js)。[T02](../../arcade/tests/e2e/play.spec.ts) 在课程服务重复三局通过，见 [suites.browser](../evidence/arcade.json)。 |

## 创作者反馈与需求选择

| 可核对的输入 | 对应产品选择 | 验收 |
| --- | --- | --- |
| [创作者反馈](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/evidence/ai-collaboration-log.md#L43-L45)指出点编辑后还可能取消，也希望从过去的一条要求继续 | 编辑、取消、从历史回复继续分别处理。取消恢复未发送输入，提交后保留原分支 | [US-30](https://github.com/lilong555/agentcloud-course/issues/47) · [历史编辑回归](../../arcade/tests/e2e/history-edit.spec.ts) |
| [协作画面的原始反馈](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/evidence/ai-collaboration-log.md#L99-L103)要求展示谁负责哪个任务 | 成员有职责、接收的成果和实际操作记录。按同一任务的轮次并排检查失败和复验 | [US-29](https://github.com/lilong555/agentcloud-course/issues/46) · [邮差记录](TESTING.md#实际创作记录) |
| 课程项目负责人要求把多 Agent、多工位和最终成果放在演示中心，模型统一使用 cannlab | 一个游戏一个工位，真实试玩和公开版本直接可见。主创、专家与影片共用一个模型 | [范围提案](SRS_v1.1.md#变更申请) · [模型来源核验](../../arcade/scripts/check-course.mjs) |

## 同类产品的公开问题

筛选标准为浏览器小游戏、有明确操作和可观察结果、问题与本课程任务直接对应。以下是外部报告当时描述的现象，用于设计验收场景。

| 原始来源 | 用户报告的现象 | 在本项目复查什么 |
| --- | --- | --- |
| [GDevelop #3147](https://github.com/4ian/GDevelop/issues/3147) · 2021-10-07 | 改变浏览器高度或设备方向后，游戏画面偏移和变形 | 缩放时核对画布逻辑坐标。390 × 844 触屏模拟从 1 分至 5 分，窗口缩放后仍可点击预定目标 |
| [itch.io #72](https://github.com/itchio/itch.io/issues/72) · 2014-11-13 | 上传新包后刷新仍看到旧文件 | 同一入口换版时核对会话版本及资源路径。公开版 30 秒、新版 45 秒，切回旧版仍能得分 |
| [itch.io #1481](https://github.com/itchio/itch.io/issues/1481) · 2023-09-08 | 上传包内有图片，浏览器仍报图片加载错误 | 从玩家实际访问的地址读取清单和所列文件，检查长度、摘要及贴图加载结果 |

## 样本与后续观察

以上资料包括课程版负责人反馈、同源项目记录的一次人工通关反馈、创作者交互意见、三条外部问题和本课程的自动化复验。原记录未提供独立受访者总人数。课程版同学试用目前收到 **0 份可计入的独立记录**，独立完成率尚无样本。按 [US-21](https://github.com/lilong555/agentcloud-course/issues/26) 的独立测试要求，实际任务、用时、求助点和分母按[试用计划](RESEARCH_PLAN.md)登记。
