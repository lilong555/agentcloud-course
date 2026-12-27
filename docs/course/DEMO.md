# 12 分钟演示与 8 分钟问答

[答辩 PDF](deliverables/ArcadeForge-课程答辩.pdf) 第 10 页可点击跳转，第 11 页为问答，第 14 页附两项开源贡献。[备用实机录屏](https://github.com/lilong555/agentcloud-course/releases/download/v1.4.0/ArcadeForge.mp4)带 7 个章节和中文字幕。

> 游戏社招新时，老玩家想打三波机甲，新手想先试一局。我准备了两个入口。原来的链接让老玩家继续玩，我用自己的工位做一局短挑战。先请大家点亮一座灯塔，再看作者怎样把新规则交到玩家手里。

## 开场准备

**公开试玩**　[游戏大厅](https://arcade.liyinlong.me/)与 PDF 封面二维码可直接用手机打开。扫码进入的是公开原作[《赤砂前哨》](https://arcade.liyinlong.me/play/d9bba31a-0672-442e-a3c9-1416afd6b9a5)。

**现场创作和发布**　用[独立课程库](../../arcade/README.md#连接课程演示库)。演示终端从仓库根目录执行下方命令，演示期间保持连接。应用和 Qwen 位于 cannlab，独立浏览器位于验证主机。公开站点与课程库分别保存数据。

```bash
python3 scripts/arcade.py open
```

普通窗口打开[课程库创作台](http://localhost:13080/create)，使用有权查看星港和邮差历史记录的作者账号。无痕窗口打开[课程库大厅](http://localhost:13080/)，作为访客。将[信标规则](../../arcade/examples/live-input/beacons.md)放在便于上传的位置。准备好第二个终端、[US-29](https://github.com/lilong555/agentcloud-course/issues/46) 和 [PDF 第 14 页](deliverables/ArcadeForge-课程答辩.pdf#page=14)。

## 现场操作

| 时间 | 现场动作 | 看什么 |
| --- | --- | --- |
| 0:00–0:50 | 执行启动命令，说明社团要准备两种难度。展示作者和访客两个窗口 | 远端应用就绪，访客看见公开游戏，作者可以进入自己的工位 |
| 0:50–2:10 | 访客搜索[星港](http://localhost:13080/play/d5dcac35-9994-471e-935e-a7dca63bbf62)，点画面开局，再点中间。跟随光圈点满五盏，重开并返回大厅 | 30 秒版首击 1 分，5 分胜利，重开复位。返回后仍在原浏览位置 |
| 2:10–3:20 | 作者打开[星港 45 秒稿](http://localhost:13080/create/d5dcac35-9994-471e-935e-a7dca63bbf62?job=2614c79e-dd20-42dd-a1c1-05a9b04d2ed2)，写下「给第一次玩的同学加一个提示」。同一标签页用「我的工位」切到邮差再返回 | 大厅继续提供 v1，作者预览 v2。两个工位各有任务历史，星港未发送的输入仍在 |
| 3:20–4:40 | 点「新建游戏」，上传 `beacons.md`，发送下方要求。打开「创作现场」，指认主创、设计、制作和检查 | 可查任务号、交接和实际操作。生成期间可以先看邮差，稍后按原任务回到新作 |
| 4:40–6:00 | 新作按 Enter 开局。先点未轮到的信标，再点中间并重复点击。切到[邮差工位](http://localhost:13080/create/bf0f4f65-d5ea-41b5-b99c-e1533a30f7fb?job=083033e1-13a5-4036-9973-68b63a91f5dd)，按 Enter、右方向键，再看两轮检查 | 信标应依次为 0、1、1 分。邮差首次未收到分数，复验与重开各 1 分。课程库事件 #175、#196 对应公网 #774、#795 |
| 6:00–7:40 | 在作者窗口打开[赤砂前哨](http://localhost:13080/play/d9bba31a-0672-442e-a3c9-1416afd6b9a5)，选「制作我的版本 → 创建独立草稿」。在「边玩边调」按下方参数改稿，比较原稿并「保存为新版本」 | 原作三波机甲，副本两波无人机。两个版本可选，保存后已重新验证。改编和调参复用既有资源 |
| 7:40–9:15 | 先在终端执行下方的访客查询，在无痕窗口试开副本的 `/play/游戏编号`。作者点击「发布此版本 → 确认公开发布」。在终端重复查询。访客重新打开同一地址，点击战场后向中央无人机开火 | 访客可玩新作，原作仍在沙漠。发布前后两次请求的 HTTP 状态见下方。保留原作者署名 |
| 9:15–10:35 | 现场执行权限检查，查看 401、404、清单和文件摘要 | 把终端输出与 NFR-08、NFR-09 对照，说明当前库和独立复验数据的区别 |
| 10:35–11:15 | 从 #46 走到 FR-14、UC-22、提交 `df8aac3` 和测试第 104 行 | 打开第 8–9 页，说明只测正确点击会漏掉什么 |
| 11:15–12:00 | 切到第 14 页，打开 Agent Sandbox 两个 Merged 链接 | 一次读请求为何变成六次、文件接口遇到命名管道该怎样处理 |

## 现场输入

**《夜幕信号》**　上传 [beacons.md](../../arcade/examples/live-input/beacons.md)，再输入下面这段话。

> 做一个叫《夜幕信号》的原创点击游戏，让玩家按提示激活 6 个信标。按附件的细节实现，要有漂亮的夜景。

[实测任务 4d7319d2](../evidence/arcade-acceptance.json#L153-L237)的逻辑画布为 1280 × 720，第一座在中心，第二座在左上。现场新作按实际画面选一个尚未激活的目标。该次请求用时 17.182 秒，含 4 次模型请求和首局、重开共 19 项浏览器检查。开局时按 Enter。先错序点击，再重复点击已激活的目标，核对分数。

**《雪谷试飞》**　标题填「雪谷试飞」，战场选极地雪谷，编队选无人机，难度选轻松，波数 2，每波 4 架。先「对比原稿」，再「看调整效果」。操作与本次发布结果见[隔离库记录](../evidence/arcade-acceptance.json#L121-L152)。

**星港首稿**　从空库开始时上传 [lantern.md](../../arcade/examples/live-input/lantern.md)，用下面的创作要求建立自己的星港。试玩后先公开 30 秒版，再改稿。

> 按附件制作《点亮星港》。第一座灯塔在正中间，点一次得 1 分，点满五座获胜。请检查重开后第一盏灯仍能得分。

**星港改稿**　从[首稿](http://localhost:13080/create/d5dcac35-9994-471e-935e-a7dca63bbf62?job=ba134552-aacb-45b1-835f-c9e079c2b844)的主创回复选「从这里继续」，保留公开版本。

> 把时长从 30 秒改成 45 秒，更新开场提示和倒计时，保留灯塔位置、计分和画风。核对第一盏灯能得分，重开再试一次。

## 现场核验权限与文件

第二个终端从仓库根目录执行。下列命令只读取状态。

```bash
python3 scripts/arcade.py check --brief
```

| 检查点 | 操作和判据 |
| --- | --- |
| NFR-08 身份 | 访客查会话、查个人任务均为 401。游戏资源域查业务接口为 404。检查显示独立 Chromium 沙箱启用 |
| NFR-08 版本 | 从未发布的草稿通过无签名清单地址读取时返回 404。副本发布后，访客查询已发布版本返回 200 |
| NFR-09 完整性 | 每款公开作品的清单与数据库摘要匹配，逐文件验证长度和 SHA-256。任何差异都会使检查返回失败 |

要在同一个作品上对照发布前后，可在作者窗口的创作台地址中复制 `/create/` 与 `?job=` 之间的副本编号。发布前运行下面三行，发布后在同一终端再执行最后一行。请求不带登录 Cookie。

```bash
read -r -p '副本的游戏编号  ' game_id
url="http://localhost:13080/api/games/$game_id"
curl --noproxy localhost -sS -o /dev/null -w '%{http_code}\n' "$url"
```

[12 月 27 日课程库](../evidence/arcade-acceptance.json#L5)采样时有 5 款公开作品、33 个文件、2 份私稿。新建或发布后的数量会变化。核对状态码和校验结果，按现场数据讲解。

## 演示衔接与问答

- **生成较慢**　打开另一个工位核对已有任务。失败时记录失败阶段与任务号，按界面提示重试。网络中断时先核对大厅修订号和任务历史，再决定是否重新提交。
- **从空库复现**　用[星港规则](../../arcade/examples/live-input/lantern.md)新建自己的星港。独立新账号从自己的任务开始，既有邮差的失败与复验可通过[留存事件](../evidence/arcade.json#L441)核对。
- **为什么多个角色可以共用一个模型？** 每次委托限定目标、输入、工具和交付条件。模型用文本与结构化工具工作，独立浏览器实际操作。见 [ADR-0005](../adr/0004-0006-arcade.md)。
- **怎么保住正在玩的版本？** 会话绑定版本和文件清单。发布事务更新公开版本，新打开的窗口使用新稿，已开局的窗口保持原版。见 [UC-23](../../models/arcade.md#uc-23-基于旧稿修改并发布)。
- **怎样从故事找到一条实际测试？** 从 [#46](https://github.com/lilong555/agentcloud-course/issues/46) 打开 [FR-14](SRS_v1.1.md#新增故事与验收)、[UC-22](../../models/arcade.md#uc-22-分工与复验)、[代码](https://github.com/lilong555/agentcloud-course/blob/df8aac338516d3a963a589d561a13c43353bd5e4/arcade/apps/worker/src/intent.ts#L89-L110)和[测试第 104 行](https://github.com/lilong555/agentcloud-course/blob/df8aac338516d3a963a589d561a13c43353bd5e4/arcade/tests/worker/studio.test.mjs#L104)。先点第二座就能分辨任意点击与逐个激活。
- **哪里有人工判断？** [#66](https://github.com/lilong555/agentcloud-course/issues/66) 来自我对返回入口和页面切换的反馈。验收要看玩家能否回到同一张卡片继续浏览。见[个人总结](../../homework/lilong555/个人需求分析总结.md)和[AI 使用报告](AI_USAGE.md#人工审阅反馈与采用范围)。

备用录屏按章节播放。00:04 大厅试玩，00:26 星港与邮差，01:12 信标创作，01:47 授权改编，02:16 发布与访客回访，02:38 权限核对。实机片段按画面注明的速度播放，模型时长按服务器任务记录计。

## 开源贡献

[PDF 末页](deliverables/ArcadeForge-课程答辩.pdf#page=14)包含两条可点击链接及二维码。原仓库为公开项目 [kubernetes-sigs/agent-sandbox](https://github.com/kubernetes-sigs/agent-sandbox)，2026-12-27 核验时有 5,014 个 Star。两个 PR 作者均为 [@lilong555](https://github.com/lilong555)，均已合入原仓库 `main`。日期按 UTC 记录。

| 原仓库 PR | 为什么做 | 具体贡献与核验 |
| --- | --- | --- |
| [#2492 · Merged](https://github.com/kubernetes-sigs/agent-sandbox/pull/2492)　代码与测试　2026-12-08 | 读取路径时缺少父目录的搜索权限，服务却返回 500，Go SDK 把持久的权限问题当成临时故障反复请求 | [路径解析复用文件错误映射](https://github.com/kubernetes-sigs/agent-sandbox/pull/2492/files)，返回 403 / PERMISSION_DENIED。一次读取实测从 6 次请求降为 1 次。覆盖读取、删除、移动源路径与复制目标路径，恢复权限后能继续读取。[合并提交](https://github.com/kubernetes-sigs/agent-sandbox/commit/33f2c61bba72b915b476939bd083aecf2a41f5d9) |
| [#2222 · Merged](https://github.com/kubernetes-sigs/agent-sandbox/pull/2222)　代码、测试与接口文档　2026-11-08 | 文件接口打开命名管道可能等待读写方。有读端时，追加写还可能把请求内容送入管道 | [非阻塞打开并检查文件类型](https://github.com/kubernetes-sigs/agent-sandbox/pull/2222/files)，用 [OpenAPI](https://github.com/kubernetes-sigs/agent-sandbox/blob/1bae8858991eb2798652a577c55a47da2945845d/packages/sandboxd/spec/filesystem/v1/filesystem.yaml#L49-L54) 说明特殊文件返回 400。普通路径、指向管道的符号链接分别测试 GET、HEAD、无读端追加和有读端追加，8 项回归覆盖响应、管道保留与零字节写入。[合并提交](https://github.com/kubernetes-sigs/agent-sandbox/commit/1bae8858991eb2798652a577c55a47da2945845d) |
