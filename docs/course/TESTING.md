# 游戏创作工位 · 测试计划与报告

[公网试玩与创作授权](#公网试玩与创作授权)核对 6 款游戏、33 个文件和两份草稿。五组自动化测试共 **98 项**，详见[测试统计](#自动化结果与缺陷记录)和 [Course CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml)。

公网应用在阿里云，游戏使用独立域名。独立课程库使用 `cannlab` 上的 Node 22.22.0、PostgreSQL 16 和 RustFS 1.1.0。两套环境都调用 `cannlab` 的 Qwen4-35B-A3B，并用阿里云私网 Chromium 检查候选游戏。用例编写与执行负责人均为 @lilong555，Codex 辅助执行。真实创作、浏览器自动化与同学试用分开记录。

## 验收计划

| 编号 | 对应故事 | 执行操作与预期 | 测试入口 |
| --- | --- | --- | --- |
| T01 · M1 | US-25、US-23 | 注册、刷新、退出。另一个账号读取原素材返回 404，跨来源写入返回 403 | [access](../../arcade/tests/e2e/access.spec.ts) · [play](../../arcade/tests/e2e/play.spec.ts) |
| T02 · M1 | US-26、US-27 | 访客选择作品、得分、重开与分享。会话固定公开版本，重传同一事件时分数只记录一次 | [交互](../../arcade/tests/e2e/interaction-design.spec.ts) · [试玩](../../arcade/tests/e2e/play.spec.ts) · [会话](../../arcade/tests/integration/play.test.mjs) |
| T03 · M1 | US-01、US-02、US-11 | 两个游戏分别编辑输入，往返切换与刷新。各自的任务、版本和本标签页草稿独立 | [工位与历史](../../arcade/tests/e2e/history-edit.spec.ts) |
| T04 · M2 | US-28、US-12 | 上传规则，按同一请求编号重发。相同正文获得同一回执，更换正文返回 409 | [提交与重放](../../arcade/scripts/smoke-live.mjs) · [事务](../../arcade/tests/integration/history.test.mjs) |
| T05 · M2 | US-29、US-04、US-10 | 看成员和交接。候选必须满足得分或胜负断言，重新加载后重复检查。修复任务保留最初失败原因 | [委托](../../arcade/tests/unit/delegation.test.ts) · [进度](../../arcade/tests/e2e/create-progress.spec.ts) · [真实复验](../evidence/arcade.json) |
| T06 · M2 | US-30、US-08、US-18 | 从历史继续、编辑、取消与重试，预览新版本。未确认时大厅保留原版。重复发布相同版本及元数据时修订号不变 | [分支](../../arcade/tests/integration/history.test.mjs) · [实测](../../arcade/scripts/smoke-live.mjs) |
| T07 · 两个里程碑 | NFR-08 至 NFR-11 | 匿名访问、私稿、隔离状态、公开清单和文件逐项核验，检查模型来源与版本关系 | [检查脚本](../../arcade/scripts/check-course.mjs) · [运行时测试](../../arcade/tests/unit/runtime.test.ts) |

每次改动执行相关回归，交付前重新执行全部检查。游戏规则、归属、公开数据、存储摘要与预期任一不符时先保留任务和错误，复验通过后再发布。目标用户独立完成情况按[调研计划](RESEARCH_PLAN.md)另行收集。

## 试玩会话验收

[会话集成测试](../../arcade/tests/integration/play.test.mjs)通过 Fastify 的 `inject` 向同一公开作品发出两次试玩请求，确认两个会话各自绑定该作品的发布版本。一个会话先得 2 分，重复上报相同序号后重开得 1 分，数据库保留先后两次有效记录。另一个会话单独得 5 分。会话凭证交叉使用和过期上报均返回 401，另一会话仍能提交。

## 公网试玩与创作授权

2026-12-26，从 `bohrium` 和 `cannlab` 通过 HTTPS 访问[公网大厅](https://arcade.liyinlong.me/)。两处均逐项核对六款游戏的清单、版本号和 33 个文件的长度与 SHA-256。原有五款游戏的版本、清单摘要与交付页保持一致。

| 路径 | 观察结果 |
| --- | --- |
| 访客与玩家 | 浏览器免登录进入星港 30 秒版，点亮中心灯塔得到 1 分，重新开始后分数复位。模拟手机完成搜索、收藏、触屏得分与返回列表 |
| 创作台 | 使用课程作者账号登录，星港 45 秒稿可以试玩。取消发布后大厅保留 v1。切换到邮差，按右键得 1 分，打开 10 秒协作回放并查到修复成员，再返回星港找回输入 |
| 事件与版本 | 邮差任务 `083033e1` 的首次检查和复验在公网库对应 #774 和 #795，独立课程库对应 #175 和 #196。两份记录均显示首次未收到分数，修复后首局和重开得分 |
| 权限 | 匿名会话、任务接口返回 401，两份私稿的无签名地址和游戏域的业务接口返回 404。跨来源发起试玩被拒绝。注册、登录、会话刷新与写入授权由[数据库集成测试](../../arcade/tests/integration/creator-access.test.mjs)覆盖 |
| 创作预演 | 在隔离库用 `cannlab` 的 Qwen4-35B-A3B 生成《收集萤火》。并行运行两套服务时，首次任务在浏览器检查阶段超时并耗尽修复次数。分时运行预演服务后，任务 `02f214c1` 完成 7 条角色运行、19 项检查。私稿公开地址返回 404，隔离库确认发布后同一版本可读 |

[大厅与玩家操作](../../arcade/tests/e2e/lobby.spec.ts)包含六张封面加载、键盘轮换、玩家草稿保留、附件与发送快捷键的权限检查。[公网二维码](diagrams/arcade-qr.png)在 120、148、216 和 444 像素四种尺寸下均解码到 HTTPS 主站。

## 大厅与创作台验收

[星港夜景](diagrams/arcade-home.png)在 320 至 2560 像素宽的 Chromium 视口检查了 26 个页面状态。可用暂停按钮停止背景光束和星光，刷新后保持选择。启用系统的「减少动态效果」时显示静态海湾。手机竖屏和投影的试玩入口均在首屏。见[轮播与动效回归](../../arcade/tests/e2e/lobby.spec.ts)。

[页面回归](../../arcade/tests/e2e/)含 36 项 Chromium 用例。真实浏览器验证公开试玩、登录和跨工位编辑，合成输入覆盖异常、超时和权限冲突。

| 操作 | 验收结果 |
| --- | --- |
| [玩家查找与返回](../../arcade/tests/e2e/lobby.spec.ts) | 可用方向键切换推荐，按作者或标签查找跨页游戏。刷新后保留收藏，返回大厅后焦点回到原卡片。浏览器拒绝写入时提示存储失败 |
| [登录与切换工位](../../arcade/tests/e2e/history-edit.spec.ts) | 登录带回选中的灵感，已有内容需确认追加。星港从旧任务切到邮差再返回，原分支和未发送的内容仍在 |
| [发布与回查](../../arcade/apps/web/src/publication.tsx) | 正常发布后焦点返回操作按钮。发生修订冲突时保留输入。模拟服务端已写入、响应丢失，15 秒后可关闭或只读核对版本、标题、简介及标签，整个场景仅发出一次发布请求。同一版本的旧文案会提示重新核对 |
| [投屏](diagrams/arcade-create.png)与[窄屏](../../arcade/tests/e2e/interaction-design.spec.ts) | 1366 × 768 下，公开舞台底边在第 658 像素。星港第二稿发送按钮和发布区底边分别在第 686 和 735 像素，均在首屏。创作台与入口的 27 个页面状态覆盖 320 至 1600 像素的 15 种宽度，横向溢出和未捕获错误均为 0 |
| 触屏操作 | Chromium 模拟 390 × 844 触屏。从收藏进入星港，在大厅 v1 与作者草稿 v2 各点亮一座灯塔并得 1 分。打开发布窗口，取消后回到创作台 |

## 实际创作记录

| 任务编号前缀 | 操作 | 受理至结束 | 模型请求 | 结果 |
| --- | --- | ---: | ---: | --- |
| `2ca97c3e` | 初次读取 SDK 示例 | 29.615 秒 | 21 | `read_reference` 反复返回 `invalid_arguments`，最终 `role_budget`，任务失败 |
| `ba134552` | 规则文件生成《点亮星港》 | 82.110 秒 | 10 | 14 次交接，9 项检查通过，v1 已发布。重复提交与重复发布回执一致 |
| `2614c79e` | 基于 v1 修改时长 | 24.820 秒 | 8 | 读取源码后定点修改，9 项检查通过。v2 为 45 秒稿，访客仍进入 30 秒版 |
| `083033e1` | 从网页提交《云端邮差》 | 80.902 秒 | 15 | 18 次交接，首次按右键没有收到分数。主创委托修复，复验 9 项通过，保留为私稿 |

时长按服务端 `finishedAt − createdAt` 计算。模型请求计入同一任务的各个角色，附加影片单独计量。首局与重开的 9 项检查覆盖启动、输入、得分与复位。测量复核以 96 × 64 个采样点核对颜色和帧变化。画面排版、提示可读性和完整玩法仍需人试玩。

**实机走查**　演示终端使用真实页面和接口完成星港 5 分胜利、重开、查看交接、选择 v2、切换邮差、右键得 1 分、查看初次失败与复验、返回星港找回输入、重新核对大厅 v1。浏览器记录到的未捕获页面异常为 0。另开两个浏览器页面，分别核对两版开场提示和初始倒计时，开始后等待自然超时。从点击开始到宿主页显示“挑战结束”，30 秒版用时 30.445 秒，45 秒版用时 45.499 秒。[星港工位](diagrams/arcade-create.png) · [邮差检查](diagrams/arcade-team.png)

**投屏链接与触屏**　从 PDF 提取的 6 个演示地址均经浏览器逐一打开。通过两处登录入口回到对应历史任务，星港 v2 可在新标签打开大厅 v1。Chromium 模拟 390 × 844 触屏、像素比 2，逐一轻触灯塔获得 1 至 5 分，显示胜利并能重开。无横向溢出，见 `browser.touch`。

**复验与回放**　邮差事件 #175 的第 2 步要求分数至少为 1，浏览器尚未收到分数。事件 #196 的同一步实得 1 分，重开后也得 1 分。页面可在两轮中分别切换「进入游戏时」和「操作之后」。320 至 1366 像素的 10 个窗口宽度均通过横向溢出检查。协作影片中可选中修复成员，查看该时刻的职责和记录。邮差 10 秒回放覆盖至事件 #218，星港第二稿 9 秒回放覆盖至 #142。每段均由独立浏览器检查 6 个采样点。

## 独立环境复现

按[运行指南](../../arcade/README.md#从源码部署)在 `cannlab` 建立独立目录、端口、工具链、数据库和对象存储。复用已部署的 Qwen 和独立 Chromium。每轮从真实浏览器提交，核对服务端事件与版本号。证据位于 `cleanStart`，演示库的账号和发布记录独立保留。

| 步骤 | 可核对的结果 | 证据字段 |
| --- | --- | --- |
| 安装与空库启动 | 4 个迁移已应用。导入 4 款作品、21 个文件，角色执行记录与私稿均为 0 | `initial`、`audit.migrations` |
| 注册并上传 [lantern.md](../../arcade/examples/live-input/lantern.md) | 419 字节。任务 `0f1d68e7` 用时 52.376 秒，10 次模型请求、13 次交接，9 项检查通过。相同请求返回相同任务，改正文沿用编号得到 409 | `authorAndGuest.jobs[0]` |
| 发布 v1，并从原回复继续 | 首次发布修订号 1，重复确认仍为 1，过期写入得到 409。`6a497a1f` 读取并修改原文件，19.754 秒生成 v2，8 次请求、10 次交接。作者玩 v2 时访客仍可在 v1 得分 | `authorAndGuest.release`、`authorAndGuest.jobs[1]` |
| 重启 Web、API、Worker、PostgreSQL 和 RustFS | 重启前后除采样时刻外，5 款作品、26 个文件及摘要、12 条角色记录、1 份私稿和权限检查完全一致。重新读取附件内容一致，作者与访客分别在原版本得 1 分 | `restart`、`authorAndGuest.afterRestart` |
| 计时与公开换版 | 两版分别在 30.242 秒、45.265 秒结束。确认发布 v2 后修订号 2，旧窗口继续 v1，新窗口进入 v2。再次发布 v1 后修订号 3，入口地址相同。三次操作均得 1 分 | `timedPlay`、`publish` |
| 生成期间切换工位 | 《晨光采茶》任务 `7a2279e8` 在规划阶段出现第一个片段。切回星港找回输入，再返回查看进展。69.261 秒完成创作，按键得 1 分。7 段回放共 49 秒，可回看 #339 并定位至 #394 | `liveCreation`、`audit.films` |
| 最终检查 | 6 个任务均完成，含一次修复和两次修复后通过的各 1 个。46 条角色执行记录使用同一模型。4 份私稿的公开地址均返回 404，5 款公开作品的 26 个文件通过校验 | `audit.jobs`、`final` |

独立环境实测覆盖上述目录安装方式。整套 Compose 配置已通过解析检查。备用录屏为 1440 × 950 的 80.8 秒无声实机操作，截取 23 个画面核对，摘要见 `browser.backupVideo`。

## 可现场复测的非功能要求

先按[部署说明](../../arcade/README.md)打开通道，在仓库根目录执行 `python3 scripts/arcade.py check --brief`。去掉 `--brief` 可查看完整 JSON。每项检查由断言判定，任一失败返回非零退出码。下表取自演示库的 `runtime` 记录。

| 证据字段 | 当次实际结果 | 核验含义 |
| --- | --- | --- |
| `anonymousSession`、`anonymousJobs` | 401、401 | 访客查询个人会话和任务受到身份校验 |
| `protectedDrafts` | 2 | 按创建时间取最新至多 10 份可用且从未发布的草稿，逐份从公开路径请求清单，均返回 404 |
| `runtimeBusinessRoute`、`chromiumSandbox` | 404、true | 游戏域没有业务列表接口，独立浏览器启用沙箱 |
| `checkedGames`、`checkedFiles` | 4、21 | 清单与数据库摘要一致，所列文件的长度与 SHA-256 全部匹配。清单文件单独核对 |
| `runs` | 25 条角色执行记录，统一为 Qwen4-35B-A3B | 角色执行可包含多次请求。附加影片的模型字段也在检查范围内 |

## 自动化结果与缺陷记录

下表按 [Course CI](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) 的 Node 测试报告和 Playwright 结果计数。数据库集成用例使用独立 schema，浏览器用例在可丢弃的应用实例执行。

| 测试组 | 执行方式与范围 | 通过数 |
| --- | --- | ---: |
| [单元](../../arcade/tests/unit/) | `pnpm test`，模型错误恢复、工具权限、检查流程与运行包 | 26 |
| [数据库集成](../../arcade/tests/integration/) | `pnpm test:integration`，按 Node 输出计入父测试与子测试。覆盖账户、事务、迁移、分支、试玩凭证与重传 | 23 |
| [Worker](../../arcade/tests/worker/) | `pnpm test:film`，验证通道重试、取消、事件编排、影片持久化与进程退出 | 4 |
| [隔离浏览器](../../arcade/tests/verifier/) | 在验证容器检查实际按键、画面和回放 | 9 |
| [页面回归](../../arcade/tests/e2e/) | 对启动后的应用执行 Playwright，核对登录、触屏、作品切换、协作影片、发布和异常恢复 | 36 |

远端静态检查、类型检查与构建通过。访问控制、超时、断线恢复和进度回放含合成输入。[创作与复验原始证据](../evidence/arcade.json)保留了 v1.1.0 的四次任务及当次 `suites` 统计。

**NFR-08 账户隔离**　[所有者校验用例](../../arcade/tests/integration/history.test.mjs)在临时数据库内创建两个账户和三轮历史。对三轮的任务、事件、对话和游戏版本列表共 10 个地址逐一核对。作者 10 次均为 200，另一个账号 10 次均为 404，匿名 10 次均为 401。20 个拒绝响应只包含错误和请求标识，未出现作者、游戏、附件、任务、消息、版本的标识或输入内容。另一账号按该游戏筛选任务，返回空列表。以上断言计入数据库集成组。

| 现象 | 处理与复验 | 状态 |
| --- | --- | --- |
| [#50](https://github.com/lilong555/agentcloud-course/issues/50) 星港首轮工具参数被拒 | [工具测试](../../arcade/tests/unit/gameplay.test.ts)检查有效作用域、缺失参数、其他工位和额外字段，重跑读取、写入、静态检查和两局试玩均通过 | 复验通过 |
| 邮差右键得分未上报 | 同一任务自动修复一次，独立浏览器两次得到 1 分，演示页面再次按键得到 1 分 | 复验通过 |
| [#48](https://github.com/lilong555/agentcloud-course/issues/48) 打开星港工位后从右上角登录，进入了最近的邮差任务 | 两个登录入口共用包含游戏与任务编号的返回地址。在新会话中分别打开星港 v1、v2 并登录，均回到原任务和对应版本 | [回归](../../arcade/tests/e2e/interaction-design.spec.ts)和真实账号复验通过 |
| 协作影片出现事件、角色或布局错误 | Qwen 从真实分工中选择成员和交接，程序校验编号与顺序、生成画面。星港第二稿和邮差均已完成，独立库 5 份影片均覆盖任务末事件 | 星港首稿旧影片耗尽重试次数，仅保留 4 秒开头。游戏与完整分工记录可查 |
| [#49](https://github.com/lilong555/agentcloud-course/issues/49) 转发中断导致页面加载与审片请求失败 | 采用每次连接独立的私有套接字。主动中断 SSH 后，新发出的页面请求 2.620 秒恢复，同一片段的审片请求在 4.102 秒后完成 6 个采样点。结果见 `browser.disconnect` | 单次断线复验通过，长时间离线时按任务编号回查 |
| 首次下载 RustFS 超过 300 秒 | 安装脚本保留摘要验证，下载时限 1200 秒，低速时重试。在独立目录重新下载、安装并完成空库创作 | 复验通过 |

## 持续集成

[Course CI](../../.github/workflows/course.yml) 保留原基线检查，`arcade-check` 校验锁定依赖、静态分析、类型、构建、单元、集成和 Worker 测试。`arcade-browser` 使用独立 Compose 测试库、内置作品和导入游戏，验证可用性、Chromium 沙箱、两类浏览器用例与清理。CI 使用关闭模型调用的配置，真实创作记录来源为 cannlab。每次运行的状态以 [GitHub Actions](https://github.com/lilong555/agentcloud-course/actions/workflows/course.yml) 为准。

[首次全栈运行](https://github.com/lilong555/agentcloud-course/actions/runs/51939461187)的[编译与数据库用例](https://github.com/lilong555/agentcloud-course/actions/runs/51939461187/job/160586442545)、[容器与浏览器用例](https://github.com/lilong555/agentcloud-course/actions/runs/51939461187/job/160586442796)和[课程基线检查](https://github.com/lilong555/agentcloud-course/actions/runs/51939461187/job/160586442770)均通过。[PR #53 检查](https://github.com/lilong555/agentcloud-course/pull/53/checks)与[版本记录](https://github.com/lilong555/agentcloud-course/issues/52)可定位交付提交。

[交付事项](https://github.com/lilong555/agentcloud-course/issues/52) · [原始测试证据](../evidence/arcade.json) · [调研与人工反馈](RESEARCH_REPORT.md)
