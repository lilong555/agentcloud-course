# 游戏工位分析与设计

[需求与验收](../docs/course/SRS_v1.1.md) · [架构决策](../docs/adr/0004-0006-arcade.md) · [运行指南](../arcade/README.md)

## 用例图

[可编辑图源](arcade/use-cases.mmd)

```mermaid
%% USE-CASES · 用例图
flowchart LR
  Guest[访客]
  Author[创作者]
  subgraph Product[ArcadeForge 游戏工位]
    Login([UC-18 登录与访问])
    Lobby([UC-19 浏览大厅])
    Play([UC-20 试玩与重开])
    Submit([UC-21 提交创作])
    Team([UC-22 分工与复验])
    Release([UC-23 基于旧稿修改并发布])
  end
  Model[模型服务]
  Check[独立浏览器]
  Guest --- Lobby
  Guest --- Play
  Author --- Login
  Author --- Submit
  Author --- Team
  Author --- Release
  Release -. 从历史继续 .-> Submit
  Submit -. 受理后制作 .-> Team
  Team --- Model
  Team --- Check
```

M1 由访客试玩公开游戏，创作者登录并切换工位。M2 由创作者提交规则、查看复验并发布选定稿。下列 UC-18 至 UC-23 各有一张顺序图，分别对应 [US-25 至 US-30](../docs/course/SRS_v1.1.md#新增故事与验收)。图源保存在 [arcade/](arcade/)，编辑后用 `python3 scripts/course_models.py render` 同步本页。

## 领域类图

[可编辑图源](arcade/domain.mmd)

```mermaid
%% DOMAIN · 领域类图
classDiagram
  class Account {
    displayName
    signIn()
    openWorkspace()
  }
  class Game {
    title
    revision
    publish()
  }
  class Message {
    role
    text
    continueFrom()
  }
  class Asset {
    kind
    usage
    read()
  }
  class Job {
    status
    stage
    cancel()
    retry()
  }
  class AgentRun {
    role
    model
    deliver()
  }
  class Event {
    sequence
    kind
    summary
  }
  class Version {
    number
    status
    preview()
  }
  class PlaySession {
    startedAt
    showId
    recordResult()
  }
  Account "1" --> "0..*" Game : owns
  Account "1" --> "0..*" Asset : uploads
  Game "1" *-- "0..*" Message : history
  Game "1" *-- "0..*" Version : versions
  Game "1" *-- "0..*" Job : requests
  Message "0..1" <-- "0..*" Message : parent
  Version "0..1" <-- "0..*" Version : base
  Job "0..*" --> "0..*" Asset : references
  Job "0..1" --> "1" Version : produces
  Job "1" *-- "0..*" AgentRun : delegates
  Job "1" *-- "1..*" Event : records
  AgentRun "0..1" --> "0..*" Event : emits
  Version "1" <-- "0..*" PlaySession : pins
  Account "0..1" <-- "0..*" PlaySession : player
```

一个游戏工位拥有一条或多条消息分支。新版本指向选定的基础版本，已有版本可派生多份草稿。每个游戏最多指向一个当前公开版本，预置或导入的作品可以直接附带可用版本。试玩会话固定打开时的具体版本，访客身份可为空。扫码参与点灯时，试玩会话附带场次标识。

## 任务状态

[可编辑图源](arcade/job.mmd)

```mermaid
%% JOB · 任务状态
stateDiagram-v2
  state "待处理 pending" as pending
  state "创作中 running" as running
  state "已交付 succeeded" as succeeded
  state "失败 failed" as failed
  state "已取消 canceled" as canceled
  [*] --> pending : 接收创作要求
  pending --> running : Worker 领取且未过期
  pending --> canceled : 作者取消
  pending --> failed : 超过总期限
  running --> running : 检查失败且仍有修复机会 / 反馈给主创
  running --> succeeded : 检查通过且包已写入 / 确认草稿
  running --> failed : 超时、预算耗尽、上传失败或执行器重启
  running --> canceled : 检测到取消请求 / 停止本次操作
  failed --> [*] : 记录原因与失败回执
  canceled --> [*] : 保留历史起点
  succeeded --> [*] : 可按版本预览
```

重试创建关联原任务的新任务。浏览器断线只影响进度显示，重连按事件序号补读。服务重启时执行器核对未终结任务。可玩版本处于 `ready`，公开动作更新游戏指针和发布时间。失败候选只留检查记录与失败状态。[任务生命周期](../arcade/apps/worker/src/job-state.ts) · [结束事务](../arcade/packages/db/src/jobs.ts)

## UC-18 登录与访问

[可编辑图源](arcade/uc-18.mmd)

```mermaid
%% UC-18 · 登录与访问
sequenceDiagram
  actor A as 创作者
  participant W as Web
  participant S as 账户服务
  participant D as PostgreSQL
  A->>W: 提交邮箱和密码
  W->>S: 请求登录
  S->>D: 按邮箱读取账户
  D-->>S: 账户和密码摘要或空结果
  alt 身份验证成功
    S->>D: 保存会话令牌摘要
    D-->>S: 已保存
    S-->>W: HttpOnly 会话和账户资料
    W-->>A: 打开个人工位
  else 验证失败
    S-->>W: 401
    W-->>A: 提示检查登录信息
  end
```

## UC-19 浏览大厅

[可编辑图源](arcade/uc-19.mmd)

```mermaid
%% UC-19 · 浏览大厅
sequenceDiagram
  actor P as 访客
  participant W as 大厅
  participant A as 游戏服务
  participant D as PostgreSQL
  P->>W: 打开大厅或查看更多
  W->>A: 按偏移量请求作品
  A->>D: 查公开且版本可用的作品
  D-->>A: 按发布时间排序的游戏
  A-->>W: 卡片、封面地址与下一页位置
  W-->>P: 展示可玩作品
```

页面加载失败时保留已有卡片，重试复用原位置，返回项按游戏编号去重。

## UC-20 试玩与重开

[可编辑图源](arcade/uc-20.mmd)

```mermaid
%% UC-20 · 试玩与重开
sequenceDiagram
  actor P as 访客
  participant W as 试玩页
  participant A as 业务 API
  participant R as Runtime
  participant F as 隔离游戏舞台
  participant D as 现场大屏
  alt 加入现场
    D-->>P: 显示本场二维码
    P->>W: 扫码打开星港邀请
    W->>A: 创建会话并附上场次
  else 普通试玩
    P->>W: 选择作品
    W->>A: 创建试玩会话
  end
  A-->>W: 公开版本、清单地址与摘要
  W->>R: 获取清单和资源
  R-->>W: 核验后的包内容
  alt 清单与版本匹配
    W->>F: 加载入口和本轮加载标识
    F-->>W: READY
    P->>F: 开始并操作
    F-->>W: 分数或结算
    W->>A: 提交试玩事件
    A-->>W: 收到事件
    opt 本场点灯
      D->>A: 按场次查询最近两小时的结果
      A-->>D: 各局最高分之和、试玩局数与通关局数
      D-->>P: 显示星星，累计每五盏庆祝一次
    end
    P->>W: 重新开始
    W->>F: 以新加载标识重载同一版本
    F-->>W: 新一局 READY
  else 资源缺失或摘要错误
    W-->>P: 显示加载失败和重试入口
  end
```

[星港之夜](https://arcade.liyinlong.me/show)以本场最近两小时内开始的会话为范围。每次加载且收到就绪事件算一局，每局取最高分。观众重开时大屏保留之前的分数。大屏重新连接后读取当前汇总，退出时清除轮询和动画。[场次验收](../docs/course/TESTING.md#星港之夜现场验收)

## UC-21 提交创作

[可编辑图源](arcade/uc-21.mmd)

```mermaid
%% UC-21 · 提交创作
sequenceDiagram
  actor C as 作者
  participant W as 创作台
  participant A as 任务服务
  participant O as RustFS
  participant D as PostgreSQL
  C->>W: 添加规则文档并提交创意
  W->>A: 上传素材
  A->>O: 写入校验后的文件
  O-->>A: 对象已保存
  A-->>W: 素材编号与用途
  W->>A: 请求编号、创意、素材、可选基础版本
  A->>D: 核对身份、重复请求、素材和版本归属
  D-->>A: 已有任务或可受理
  alt 同编号且内容相同
    A-->>W: 已有任务回执
  else 新请求
    A->>D: 同一事务保存版本、任务、消息和首条事件
    D-->>A: 已提交
    A-->>W: 202 和任务、游戏、版本编号
  end
  W-->>C: 打开对应游戏的创作现场
```

同一编号更换正文返回 409。已有活动任务时，另一个新请求返回 429。来源、基础版本和附件必须归当前账号使用。

## UC-22 分工与复验

[可编辑图源](arcade/uc-22.mmd)

```mermaid
%% UC-22 · 分工与复验
sequenceDiagram
  participant W as 创作台
  participant A as API 与事件库
  participant H as 主创执行器
  participant Q as cannlab Qwen
  participant B as 独立浏览器
  participant O as RustFS
  W->>A: 按任务号订阅进度
  H->>A: 领取任务和基础版本
  A-->>H: 目标与已授权输入
  H->>Q: 选择专家、生成或沿用规则
  Q-->>H: 委托及验收动作
  loop 首次制作和至多两次修复
    H->>Q: 编码任务与检查反馈
    Q-->>H: 受限文件工具调用
    H->>A: 记录委托和工具结果
    A-->>W: 推送交接事件
    opt 静态检查通过
      H->>B: 递交候选包与固定操作
      B-->>H: 首局、重开、截图与失败原因
      H->>O: 按任务和轮次保存本次截图
      O-->>H: 已保存的截图编号
    end
    H->>A: 记录本轮结果、具体步骤及截图编号
    A-->>W: 分轮显示首次检查和复验
    opt 试玩通过
      H->>Q: 复核得分和两帧采样指标
      Q-->>H: 返回结构化结论
    end
  end
  alt 候选通过全部检查
    H->>O: 写入版本包和清单
    O-->>H: 写入确认
    H->>A: 事务保存可用版本和主创回复
    A-->>W: 草稿可试玩
  else 已耗尽机会或失败
    H->>A: 保存失败结果
    A-->>W: 展示重试入口
  end
```

## UC-23 基于旧稿修改并发布

[可编辑图源](arcade/uc-23.mmd)

```mermaid
%% UC-23 · 基于旧稿修改并发布
sequenceDiagram
  actor C as 创作者
  participant W as 创作台
  participant A as 版本服务
  participant D as PostgreSQL
  C->>W: 从历史回复继续
  W->>A: 按消息与版本建立新任务
  A->>D: 查父链并建立新版本
  D-->>A: 基础版本及新任务
  A-->>W: 交给 UC-22 制作
  W->>A: 请求已完成草稿的预览授权
  A-->>W: 有时限的清单和舞台地址
  W-->>C: 试玩新版本
  C->>W: 确认发布
  W->>A: 选定版本、展示信息、预期修订号
  A->>D: 锁定游戏并核对归属及修订号
  D-->>A: 当前发布信息
  alt 内容与当前发布完全相同
    A-->>W: 原发布回执
  else 修订号冲突
    A-->>W: 409 请刷新后重试
  else 已通过核对
    A->>D: 记录发布时间并切换公开版本
    D-->>A: 已提交
    A-->>W: 新公开版本与试玩链接
  end
```

## 系统架构

[可编辑图源](arcade/architecture.mmd)

```mermaid
%% ARCHITECTURE · 系统架构
flowchart TB
  Web["Web · 大厅、试玩与创作台"] <-->|提交、预览与发布| API["业务 API · 账号与版本"]
  Screen["星港之夜 · 现场大屏"] <-->|场次与匿名汇总| API
  Screen -.->|扫码邀请| Web
  Web <-->|启动与计分| Stage["隔离游戏舞台"]
  Stage -->|请求版本文件| Runtime["Runtime · 资源校验"]
  API --> DB[("PostgreSQL · 任务与版本")]
  API --> Objects[("RustFS · 素材与游戏包")]
  Runtime --> DB
  Runtime --> Objects
  Worker["Worker · 创作执行器"] <--> DB
  Worker <--> Objects
  Worker <-->|委托与工具调用| Model["Qwen · 主创与专家"]
  Worker <-->|候选与检查结果| Check["独立浏览器验证器"]
```

业务 API 管理账号、对话、预览授权与发布。创作执行器从数据库领取任务，生成结果与检查记录独立保存。游戏舞台从独立来源加载版本文件，通过 SDK 把分数和结算事件交给宿主页。主创委托、工具调用和检查步骤见 [UC-22](#uc-22-分工与复验)，服务所在主机见[部署图](#部署图)。

## 构件与接口

核心构件是 [Worker](../arcade/apps/worker/src/harness.ts)。输入为一次已授权的请求、素材快照、所选游戏版本和最近最多 12 条祖先消息。主创指定任务名、职责、验收目标及引用的已完成成果。设计角色提交玩法蓝图，编码角色通过文件工具生成候选，测量复核角色只读检查结果。执行器限制每项创作为 600 秒、最多 8 项专家委托和 40 次模型请求，累计已报告 token 达 100,000 后停止发起新请求。每个候选最多经历首次制作和两轮修复。输出为可试玩版本或可查询的失败记录。[委托约束](../arcade/apps/worker/src/delegation.ts) · [工具](../arcade/apps/worker/src/tools.ts) · [模型调用](../arcade/apps/worker/src/model.ts)

| 调用 | 输入及正常结果 | 失败处理 |
| --- | --- | --- |
| `POST /api/auth/login` | 邮箱、密码，返回账号与会话 | 凭据错误 401 |
| `GET /api/games` | 按 `offset` 与 `limit` 分页取公开游戏 | 客户端原页重试 |
| `POST /api/assets` | `file` 与 `usage`，返回素材编号 | 内容与类型不符 415 |
| `POST /api/jobs` | `clientRequestId`、`message`、`assets`，可指定 `gameId`、`baseVersionId`、`historyFrom` 或 `retryOfJobId`。返回 202 和 `jobId`、`gameId`、`versionId`、`status` | 编号内容冲突 409，账户忙 429 |
| `GET /api/jobs`、`GET /api/jobs/:id`、`POST /api/jobs/:id/cancel` | 读取个人任务列表、单项阶段与用量，或请求取消并取得 `cancelRequested` | 匿名 401，访问他人任务 404。失败或取消后重试使用新请求编号 |
| `GET /api/games/:id/chat`、`GET /api/games/:id/versions` | 按 `offset` 分页读取消息和版本。指定 `jobId` 可沿所选消息分支读取对话 | 仅作者可读。跨游戏的历史起点或基础版本会被拒绝 |
| `GET /api/jobs/:id/events`、`GET /api/jobs/:id/stream` | 按 `afterSeq` 查历史或订阅新事件，SSE 重连接受 `Last-Event-ID` | 先按原任务核对权限，再补读缺失事件 |
| `GET /api/jobs/:id/evidence/:evidenceId` | 按任务及轮次获取进入游戏或实际操作后的 PNG 截图 | 只接受该任务可读的截图名，跨账号读取返回 404 |
| `POST /api/jobs/:id/film`、`GET /api/jobs/:id/film` | 作者申请影片，按 `afterId` 读取追加片段、状态与 `canRetry`。角色名、事件序号和交接来自已保存记录 | 审片失败后保留已完成片段，重试受次数及模型预算约束 |
| `POST /api/games/:id/versions/:vid/preview-token` | 作者申请指定草稿的临时预览地址 | 作品或版本归属不符 404 |
| `POST /api/games/:id/publish` | `versionId`、`expectedRevision`、标题、简介、标签，返回公开链接 | 过期修订号引发实际变更时返回 409 |
| `POST /api/games/:id/play-sessions`、`POST /api/play-sessions/:id/events` | 锁定试玩版本。星港可带 `showId` 加入现场。按会话、序号记录首帧、得分、结算和退出 | 客户端分批发送，按唯一序号去重 |
| `GET /api/shows/:id` | 返回点灯数 `lights`、就绪局数 `rounds`、通关局数 `wins`。每局贡献 0 至 5 分 | 同场并发读请求共享进行中的查询。大屏临时失联时保留上次结果，恢复后刷新 |

[账户](../arcade/apps/api/src/auth.ts) · [素材](../arcade/apps/api/src/assets.ts) · [作业和 SSE](../arcade/apps/api/src/jobs.ts) · [发布与运行时](../arcade/apps/api/src/play.ts) · [契约](../arcade/packages/contracts/src/schemas.ts)

### 工位、版本与运行包

- 工位以游戏编号标识。工位选择器读取本人的任务，按游戏分组，任务历史只列出所选游戏的轮次。已提交的消息由服务端保存，未发送输入按账号和工位保存在当前标签页。[工位选择](../arcade/apps/web/src/create.tsx) · [草稿键](../arcade/apps/web/src/create-session.ts) · [T03 交互](../arcade/tests/e2e/history-edit.spec.ts)
- 从用户原话编辑时，沿用该条要求提交前的基础版本与父消息。从主创回复继续时，选取这条回复交付的版本并纳入历史。两者都生成新任务和新版本。重复发布完全相同的内容时复用修订号，修改公开信息时核对预期修订号。
- [清单](../arcade/examples/cannlab-live/manifest.json)声明 `arcadeforge.canvas2d.v1`、画布、控制方式、入口和文件摘要。每个版本包含 `index.html`、`runtime-sdk.js`、`style.css`、`game.js` 和 `cover.png`，可附加脚本与图片。最多 32 个文件、总计 10 MiB。公开入口为 `/g/{gameId}/v/{versionId}/manifest.json`。草稿在路径前附加由作者申请的短期预览签名。
- 宿主页核对清单摘要后加载舞台，以 `gameId`、`versionId`、`loadId` 关联本次加载的 `READY`、`SCORE`、`GAME_OVER` 和 `ERROR`。重开产生新加载标识。公开试玩事件使用会话凭证提交，按会话与序号去重。[消息处理](../arcade/apps/web/src/scene.tsx) · [运行包校验](../arcade/packages/runtime/src/bundle.ts)

### 现场演示与作者工位

[现场大屏](../arcade/apps/web/src/show.tsx)生成场次和邀请地址，手机扫码后由 [Scene](../arcade/apps/web/src/scene.tsx)加载公开版本。大屏只读取三个汇总数字。正常更新间隔约为 1.2 秒，隐藏页面时暂停。手动暂停或设备设置减少动态效果时，用静态星星展示进度。

[五幕制作回放](../arcade/apps/web/src/making.tsx)按公开检查记录与实拍组织讲解。完整角色事件、对话、协作影片和私有版本由原作者在创作台读取。

## 数据模型

[可编辑图源](arcade/data.mmd)

```mermaid
%% DATA · 数据模型
erDiagram
  users ||--o{ sessions : authenticates
  users ||--o{ games : owns
  users ||--o{ assets : uploads
  games ||--o{ game_versions : contains
  games ||--o{ chat_messages : retains
  games ||--o{ generation_jobs : requests
  game_versions ||--o| generation_jobs : output
  game_versions o|--o{ game_versions : base
  chat_messages o|--o{ chat_messages : parent
  generation_jobs ||--o{ agent_runs : delegates
  generation_jobs ||--o{ agent_events : records
  generation_jobs ||--o| crew_film_jobs : optional
  crew_film_jobs ||--o{ crew_film_clips : appends
  game_versions ||--o{ play_sessions : binds
  play_sessions ||--o{ play_events : receives
```

[迁移脚本](../arcade/packages/db/migrations/)定义存储约束。任务按 `owner_id + client_request_id` 去重，版本按游戏及版号唯一。输入快照引用素材，消息保留父节点，游戏指向当前公开版本。`agent_runs` 保存角色、模型与工具摘要，`agent_events` 支持按序回查。文件内容存放在 RustFS，版本记录保存对象路径和清单摘要。

## 部署图

[可编辑图源](arcade/deployment.mmd)

```mermaid
%% DEPLOYMENT · 部署图
flowchart TB
  subgraph Client[浏览器]
    UI["手机、作者工位与投影"]
    Frame["游戏舞台 · sandbox"]
    UI -->|iframe| Frame
  end
  subgraph Cloud[阿里云 · 公网版]
    Caddy["Caddy · HTTPS"]
    Web["Web 与静态制作回放"]
    API["Fastify · 账号、版本与现场汇总"]
    Runtime["Runtime · 独立游戏资源域名"]
    Data[("PostgreSQL 16 · 任务、版本、试玩事件")]
    Store[("RustFS · 游戏包与证据")]
    Worker["Worker · 创作执行器"]
    Verify["私网 Chromium · 按键与复验"]
    Caddy -->|主站| Web
    Web -->|/api| API
    Caddy -->|游戏域| Runtime
    API --> Data
    API --> Store
    Runtime --> Data
    Runtime --> Store
    Worker <--> Data
    Worker <--> Store
    Worker <-->|候选与结果| Verify
  end
  subgraph Lab[cannlab · ARM64]
    Q["Qwen4-35B-A3B"]
    Course["独立课程环境 · 应用、数据库与对象存储"]
    Course <-->|本机调用| Q
  end
  UI -->|arcade.liyinlong.me| Caddy
  Frame -->|games.liyinlong.me| Caddy
  Worker <-->|服务器间鉴权通道| Q
  UI -.->|备用入口 · SSH 转发| Course
  Course <-.->|演示端转发| Verify
```

公网主站为 `arcade.liyinlong.me`，游戏资源域名为 `games.liyinlong.me`。公开版按发布状态授权，预览版按短期签名授权。父页检查清单摘要、事件来源、游戏编号、版本和本次加载标识。游戏页运行于 `sandbox="allow-scripts"`，CSP 限制外连。私网验证器接收候选文件与操作脚本。

[独立课程环境](../arcade/README.md#独立课程环境)提供另一套应用与存储，使用 `localhost:13080` 与 `127.0.0.1:14100` 两个入口。该环境的 Worker 通过本机回环地址访问模型，通过演示终端的 SSH 转发连接私网浏览器。公网版独立连接模型和验证器，现场投影只需浏览器。
