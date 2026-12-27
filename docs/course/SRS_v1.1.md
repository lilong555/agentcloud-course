# AgentCloud 游戏创作工位 · SRS v1.1 评审稿

维护人 [@lilong555](TEAM.md) · 提案日期 2026-12-26 · 当前发布基线 [SRS v1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0)

## 变更申请

| 编号 | 用户场景与申请内容 | 影响与验收 | 评审状态 |
| --- | --- | --- | --- |
| CR-01 [#40](https://github.com/lilong555/agentcloud-course/issues/40) 产品范围 | 校园活动负责人想独立制作、试玩和更新多款短游戏。工位对应游戏项目，保留任务、对话、素材、历史版本和成果。访客从大厅进入公开作品 | 影响 FR-05 至 FR-08，引入 FR-10 至 FR-15、UC-18 至 UC-23。用两个工位验证独立草稿、分工检查与显式发布 | 技术核对见 [#51](https://github.com/lilong555/agentcloud-course/issues/51)，课程确认待签认 |
| CR-02 [#41](https://github.com/lilong555/agentcloud-course/issues/41) 部署与验收 | 创作者要在课程机上演示真实生成，且私稿仅对本人开放。采用 `cannlab` 单模型、独立浏览器和不可变游戏包。申请将通用计算环境、资源实验和费用测算归入 v1.0 历史范围 | 影响 FR-01 至 FR-05、FR-08、FR-09 及 NFR-01 至 NFR-07。以 NFR-08 至 NFR-11 验证访问控制、完整性、一致性和可追溯性。原数据与接口独立保存 | 技术核对见 [#51](https://github.com/lilong555/agentcloud-course/issues/51)，课程确认待签认 |

两项申请按[变更流程](CHANGE_CONTROL.md)登记。[技术交付](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f)覆盖游戏工位，课堂确认分别登记在 [#40](https://github.com/lilong555/agentcloud-course/issues/40)、[#41](https://github.com/lilong555/agentcloud-course/issues/41) 与 [#51](https://github.com/lilong555/agentcloud-course/issues/51)。当前已发布需求基线保留 [v1.0 的故事身份](USER_STORIES.md)和[原用例与模型映射](TRACEABILITY.md)。

## 新增故事与验收

参与者包括访客、登录创作者、模型服务和独立浏览器验证器。每个登录账号可保存多个游戏项目，同一时刻可有一个待处理或进行中的创作任务。访客只能进入已公开作品。下表中的故事均已登记至对应里程碑，代码与测试相对于 [arcade/](../../arcade/)。

| 故事与里程碑 | 需求、用例与模型 | 前提、操作与预期 | 实现 | 验收用例 |
| --- | --- | --- | --- | --- |
| US-25 · M1 [#42](https://github.com/lilong555/agentcloud-course/issues/42) 登录并保护创作内容 | FR-10 · [UC-18](../../models/arcade.md#uc-18-登录与访问) · Account | 访客注册并登录后刷新，仍能打开自己的工位。退出后请求个人任务返回 401，其他账号读私有素材返回 404 | [auth](../../arcade/apps/api/src/auth.ts) · [assets](../../arcade/apps/api/src/assets.ts) | [注册、刷新、退出](../../arcade/tests/e2e/play.spec.ts) · [跨账号访问](../../arcade/tests/e2e/access.spec.ts) |
| US-26 · M1 [#43](https://github.com/lilong555/agentcloud-course/issues/43) 在大厅选择作品 | FR-11 · [UC-19](../../models/arcade.md#uc-19-浏览大厅) · Game | 存在公开作品和私稿时，访客浏览大厅只看见公开版本。加载下一页失败后重试能接着浏览 | [Home](../../arcade/apps/web/src/index.tsx) · [gameRoutes](../../arcade/apps/api/src/play.ts) | [分页去重与重试](../../arcade/tests/e2e/interaction-design.spec.ts) |
| US-27 · M1 [#44](https://github.com/lilong555/agentcloud-course/issues/44) 直接玩和重开 | FR-12 · [UC-20](../../models/arcade.md#uc-20-试玩与重开) · PlaySession | 点击公开游戏后看到可玩舞台。实际操作能得分，重开回到初始状态，诊断可查版本与事件 | [Scene](../../arcade/apps/web/src/scene.tsx) · [运行时](../../arcade/packages/runtime/src/) | [隔离舞台、缩放点击和遥测](../../arcade/tests/e2e/play.spec.ts) · [会话隔离与重传](../../arcade/tests/integration/play.test.mjs) |
| US-28 · M2 [#45](https://github.com/lilong555/agentcloud-course/issues/45) 提交规则与素材 | FR-13 · [UC-21](../../models/arcade.md#uc-21-提交创作) · Asset、Job | 登录后添加规则文档或贴图并发送要求，得到任务和版本编号。无效内容被拒绝，相同请求重发复用任务 | [上传](../../arcade/apps/api/src/assets.ts) · [任务受理](../../arcade/apps/api/src/jobs.ts) | [非法文件与归属](../../arcade/tests/e2e/access.spec.ts) · [文档创作与重发](../../arcade/scripts/smoke-live.mjs) |
| US-29 · M2 [#46](https://github.com/lilong555/agentcloud-course/issues/46) 看分工并核对修复 | FR-14 · [UC-22](../../models/arcade.md#uc-22-分工与复验) · AgentRun、Event | 已提交一条可操作规则时，作者可查看成员职责和交接。出现计分错误时保留失败断言，修复后用原步骤重测。只有通过各项检查的候选进入可玩草稿 | [主创流程](../../arcade/apps/worker/src/harness.ts) · [分工记录](../../arcade/apps/web/src/crew.tsx) | [委托与交付条件](../../arcade/tests/unit/delegation.test.ts) · [邮差实测](../evidence/arcade.json) |
| US-30 · M2 [#47](https://github.com/lilong555/agentcloud-course/issues/47) 从历史继续、预览与发布 | FR-15 · [UC-23](../../models/arcade.md#uc-23-基于旧稿修改并发布) · Version、Message | v1 已发布时，作者从旧回复继续，生成可预览的新稿。访客仍玩 v1。作者确认发布后，新会话进入选定版本，重复确认保持同一修订号 | [分支](../../arcade/apps/api/src/jobs.ts) · [发布](../../arcade/apps/api/src/play.ts) | [历史起点与权限](../../arcade/tests/integration/history.test.mjs) · [发布重放](../../arcade/scripts/smoke-live.mjs) |

**输入约束**　图片支持 PNG、JPEG、WebP，单张最多 5 MiB，每次最多 5 张。规则支持 UTF-8 的 MD、TXT、JSON，单份最多 256 KiB，每次最多 3 份。图片可作为游戏贴图，模型使用用途、尺寸和颜色统计。游戏运行于隔离舞台和受限 SDK，支持 Canvas 2D 及原创 3D 战场。[共享契约](../../arcade/packages/contracts/src/)

**验收定位**　M1 依次执行 T01 至 T03，M2 依次执行 T04 至 T06。US-27 在公开作品中核对计分、重开和分享。US-29 在邮差工位查找公网 #774 与 #795（独立课程库 #175 与 #196），核对同一操作的首次失败和两局得分。US-30 在两个窗口观察新旧会话的版本，确认发布和重新发布后入口地址保持一致。[验收计划](TESTING.md#验收计划) · [检查记录与交互](../../arcade/tests/e2e/history-edit.spec.ts) · [重启、换版与跨工位实测](TESTING.md#独立环境复现)

## 从试玩到授权改编

[M2 任务 #72](https://github.com/lilong555/agentcloud-course/issues/72) 贯穿以下六个用例，沿用[主追溯矩阵](TRACEABILITY.md#游戏工位交付追溯)的故事和用例编号。

| 故事、需求、用例 | 用户可核对的行为 | 模型元素与实现 | 检查 |
| --- | --- | --- | --- |
| US-25 · FR-10 · UC-18 | 访客可以试玩。登录后仍需确认创建副本，写入要求创作者权限 | Account · [改编确认](../../arcade/apps/web/src/share.tsx) | [身份与入口](../../arcade/tests/e2e/workshop.spec.ts) |
| US-26 · FR-11 · UC-19 | 从七日热玩和作者页发现作品。每个就绪后出现正分或有效胜负的会话最多计一局 | Game、PlaySession · [公开列表](../../arcade/apps/api/src/play.ts) | [统计去重](../../arcade/tests/integration/workshop.test.mjs) |
| US-27 · FR-12 · UC-20 | 进入游戏、重开并返回原列表。分享海报中的二维码指向公开试玩地址 | PlaySession · [分享](../../arcade/apps/web/src/share.tsx) | [舞台与返回](../../arcade/tests/e2e/play.spec.ts) |
| US-28 · FR-13 · UC-21 | 从描述或已授权的公开版本新建作品。重复请求复用原回执，草稿归当前创作者 | Job、Game · [任务受理](../../arcade/apps/api/src/jobs.ts) | [版本授权与归属](../../arcade/tests/integration/workshop.test.mjs) |
| US-29 · FR-14 · UC-22 | 对照角色、规则与胜负要求，查看调整依据。更改参数后可试玩、对比和恢复原稿 | AgentRun、Event · [规则核对](../../arcade/apps/worker/src/intent.ts) | [参数检查](../../arcade/tests/worker/workshop.test.mjs) |
| US-30 · FR-15 · UC-23 | 保存后复验新版本。发布时逐版授权，改编作品标明来源，关闭授权后保留已交付的副本 | Version、Game · [版本与来源](../../arcade/packages/db/migrations/006_workshop.sql) | [保存与发布](../../arcade/tests/e2e/workshop.spec.ts) |

## 逐个激活的验收规则

[US-28 #45](https://github.com/lilong555/agentcloud-course/issues/45) 负责接收附件，[US-29 #46](https://github.com/lilong555/agentcloud-course/issues/46) 的 FR-14 要求能查到操作和复验结果。[UC-22](../../models/arcade.md#uc-22-分工与复验) 在该场景中检查三种容易混淆的操作。对应 [#74](https://github.com/lilong555/agentcloud-course/issues/74) 和 [PR #75](https://github.com/lilong555/agentcloud-course/pull/75)。

| 前提 | 玩家操作 | 期望结果 |
| --- | --- | --- |
| [规则文件](../../arcade/examples/live-input/beacons.md)要求六座信标依次激活，第一座位于中央 | 先点第二座，再点中央，重复点中央 | 分数依次为 0、1、1，已点亮的信标保留原样 |
| 同一轮仍在倒计时内 | 按提示点完其余五座，重新开始后先点末座，再点中央 | 首轮 6 分获胜。第二轮回到初始状态，末座未得分，中央得 1 分 |
| 规则明确允许任意顺序，或每次只显示一个换位目标 | 自由点选时先点第二座，换位时点击目标的旧位置 | 自由点选首次命中加分，换位后点旧位置保持分数 |

[规则提取](https://github.com/lilong555/agentcloud-course/blob/df8aac338516d3a963a589d561a13c43353bd5e4/arcade/apps/worker/src/intent.ts#L89-L110) · [逐个激活测试](https://github.com/lilong555/agentcloud-course/blob/df8aac338516d3a963a589d561a13c43353bd5e4/arcade/tests/worker/studio.test.mjs#L104) · [三种玩法的浏览器结果](TESTING.md#点击顺序与实际计分)

## 非功能验收

| 需求 | 可重复的判据 | 证据与用例 |
| --- | --- | --- |
| NFR-08 身份和隔离 | 匿名会话查询与任务列表均为 401。跨账号私有素材、未经签名的未发布草稿和 Runtime 业务路由均为 404。游戏 iframe 仅含 `allow-scripts` | [访问测试](../../arcade/tests/e2e/access.spec.ts) · [现场检查](../../arcade/scripts/check-course.mjs) |
| NFR-09 交付完整性 | 本次演示库每一款公开游戏的清单与数据库 SHA-256 匹配，清单内文件长度与摘要逐一匹配，任一差异报错退出 | [清单测试](../../arcade/tests/unit/runtime.test.ts) · [现场检查](../../arcade/scripts/check-course.mjs) |
| NFR-10 写入一致性 | 同一作者、同一请求编号和输入重复提交，任务号和版本号均相同。更改正文沿用编号返回 409。重复发布相同内容只产生一次修订 | [历史事务](../../arcade/tests/integration/history.test.mjs) · [实测脚本](../../arcade/scripts/smoke-live.mjs) |
| NFR-11 结果可追溯 | 成功任务可查委托、候选检查、重开结果和版本。每次实际模型请求均由 `cannlab` 的 Qwen4-35B-A3B 处理。页面刷新后按原任务编号读回记录 | [模型入口](../../arcade/apps/worker/src/index.ts) · [任务记录](../evidence/arcade.json) · [改编和生成的请求明细](../evidence/arcade-acceptance.json#L425) · [刷新与分支](../../arcade/tests/e2e/history-edit.spec.ts) |

## 基线故事逐项影响

“沿用”表示相同用户目标继续验收，“部分”表示需按列出的目标重新约定验收范围，“归档申请”表示请求保留为历史课题。原 Issue 的正式状态以 GitHub 为准。沿用和部分项的实现、用例与测试见上表对应故事，归档申请项通过[原矩阵](TRACEABILITY.md)回到原模型和证据。

| v1.0 故事 | 原需求 | 提议 | 课程目标或归档依据 |
| --- | --- | --- | --- |
| [US-01 #6](https://github.com/lilong555/agentcloud-course/issues/6) | FR-06 | 沿用 | [UC-21](../../models/arcade.md#uc-21-提交创作) 新建游戏时建立独立工位。[任务入口](../../arcade/apps/api/src/jobs.ts) · [T03](../../arcade/tests/e2e/history-edit.spec.ts) |
| [US-02 #7](https://github.com/lilong555/agentcloud-course/issues/7) | FR-06 | 沿用 | [UC-23](../../models/arcade.md#uc-23-基于旧稿修改并发布) 从所选游戏的历史继续。[我的工位](../../arcade/apps/web/src/create.tsx) · [T03](../../arcade/tests/e2e/history-edit.spec.ts) |
| [US-03 #8](https://github.com/lilong555/agentcloud-course/issues/8) | FR-07 | 沿用 | US-28、US-29，创作要求对应一份可试玩成果 |
| [US-04 #9](https://github.com/lilong555/agentcloud-course/issues/9) | FR-07 | 部分 | US-29，核对工具操作和检查反馈 |
| [US-05 #10](https://github.com/lilong555/agentcloud-course/issues/10) | FR-08 | 部分 | US-28，用户查看附件，编码角色读取选定版本源码 |
| [US-06 #11](https://github.com/lilong555/agentcloud-course/issues/11) | FR-08 | 部分 | US-30，以草稿版本与清单核对成果 |
| [US-07 #12](https://github.com/lilong555/agentcloud-course/issues/12) | FR-02 | 归档申请 | CR-02，原运行环境的自动存档实验 |
| [US-08 #13](https://github.com/lilong555/agentcloud-course/issues/13) | FR-08 | 部分 | US-30，按版本找回规则、源码和对话，重新启动游戏 |
| [US-09 #14](https://github.com/lilong555/agentcloud-course/issues/14) | FR-03 | 归档申请 | CR-02，原容量等待回执 |
| [US-10 #15](https://github.com/lilong555/agentcloud-course/issues/15) | FR-05 | 部分 | US-29，展示当前创作阶段、检查结果与任务结束状态 |
| [US-11 #16](https://github.com/lilong555/agentcloud-course/issues/16) | FR-07 | 沿用 | US-29、US-30，刷新按任务找回记录与版本 |
| [US-12 #17](https://github.com/lilong555/agentcloud-course/issues/17) | FR-07、NFR-01 | 部分 | US-28、NFR-10，作用于创作提交和发布 |
| [US-13 #18](https://github.com/lilong555/agentcloud-course/issues/18) | FR-07、NFR-01 | 部分 | US-29，按编号查任务及事件，故障后再决定重试 |
| [US-14 #19](https://github.com/lilong555/agentcloud-course/issues/19) | FR-05 | 归档申请 | CR-02，原资源用量看板 |
| [US-15 #20](https://github.com/lilong555/agentcloud-course/issues/20) | FR-09 | 归档申请 | CR-02，费用测算与价格依据 |
| [US-16 #21](https://github.com/lilong555/agentcloud-course/issues/21) | FR-04 | 归档申请 | CR-02，原策略对照实验 |
| [US-17 #22](https://github.com/lilong555/agentcloud-course/issues/22) | FR-01 | 归档申请 | CR-02，原共享环境实验 |
| [US-18 #23](https://github.com/lilong555/agentcloud-course/issues/23) | NFR-01 | 部分 | NFR-09、NFR-10，验证版本和重复操作的一致性 |
| [US-19 #24](https://github.com/lilong555/agentcloud-course/issues/24) | NFR-02 | 归档申请 | CR-02，资源消耗与等待联合评价 |
| [US-20 #25](https://github.com/lilong555/agentcloud-course/issues/25) | NFR-03 | 部分 | NFR-09，依据锁文件和留存样例重建游戏大厅 |
| [US-21 #26](https://github.com/lilong555/agentcloud-course/issues/26) | NFR-04 | 部分 | US-26 至 US-30，[实际用户试用](RESEARCH_PLAN.md)待执行 |
| [US-22 #27](https://github.com/lilong555/agentcloud-course/issues/27) | NFR-05 | 部分 | US-29，阶段事件和断线回查。原性能指标单列于基线 |
| [US-23 #28](https://github.com/lilong555/agentcloud-course/issues/28) | NFR-06 | 沿用 | NFR-08，按所有者保护任务、素材与草稿 |
| [US-24 #29](https://github.com/lilong555/agentcloud-course/issues/29) | NFR-07 | 部分 | US-29、NFR-11，已完成结果可查，执行器重启标记中断，可由作者重试 |

**提交定位**　[课程基线](https://github.com/lilong555/agentcloud-course/tree/900b08776ba245b853f1114606d3506e2868349d) · [复用源码](https://github.com/lilong555/ArcadeForge/tree/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7) · [应用实现 8f1bfb1](https://github.com/lilong555/agentcloud-course/commit/8f1bfb173943a1309acb3966e4782e70929a7a0f) · [PR #53](https://github.com/lilong555/agentcloud-course/pull/53) · [工程交付](https://github.com/lilong555/agentcloud-course/issues/52) · [评审记录](https://github.com/lilong555/agentcloud-course/issues/51)。
