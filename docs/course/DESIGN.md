# AgentCloud 概要设计规约

**第 6 课 · 第 14 周　｜　评审稿 v1　｜　教师签认待登记**

[八分钟讲解](LESSON06.md) · [需求分析规约](ANALYSIS.md) · [OpenAPI 3.1](design/openapi.yaml) · [关系验证 SQL](design/relations.sql) · [构件设计与迭代](COMPONENTS.md) · [评审 #38](https://github.com/lilong555/agentcloud-course/issues/38)

**开发者一次交代三项修复，回来逐项验收。** 校园云实验室的 61 秒错账牵出计费、记录分页和日志清洗三项独立检查。工作台保留三个工位，部署者设定两个工作区同时驻留。分页等待模型期间，日志工位接手并运行原始测试。三份成果都叫 `solution.py`，协调器以会话、任务、执行代次和回执确定各自的归属。[实机事件与测试](LESSON06.md#投屏证据)

接口和日志以 [主分支 900b087](https://github.com/lilong555/agentcloud-course/tree/900b08776ba245b853f1114606d3506e2868349d) 为基线。课堂案例使用 [PR #33 的三任务入口](https://github.com/lilong555/agentcloud-course/pull/33)与本机 GLM-4 适配器。工作台执行后端为 `local-process`，恢复保真度为 `VOLUMES`。本课展示的是有状态工位配额，命令并发预算和模型推理并发各有独立配置。

## 1　架构选型

协调器采用**分层单体**。一个 Go 进程同时提供工作台入口、会话协调、任务推进和调度。模型服务与沙箱通过适配接口接入。编写一次工位操作需要同时检查租户、执行代次、准入门和原回执，单一写入点让这些约束在一次状态转换中成立。

```mermaid
flowchart TB
    U[浏览器 · 提交任务与查看成果] -->|同源 Cookie| W
    C[外部客户端] -->|Bearer| H
    subgraph GO[Go 协调器 · 一个部署单元]
      W[Web 入口 · 登录与静态资源] --> H[HTTP 接口 · 鉴权与参数校验]
      H --> T[任务编排 · 指令与工具步骤]
      H --> Q[状态查询 · 工位与配额视图]
      T --> S[会话协调 · 准入与回执]
      T --> M[模型请求 · 登记与认领]
      S <--> P[调度策略 · 估计等待与切换代价]
      S --> B[执行适配 · 工具与快照]
      S --> J[持久化 · 提交与重载]
      M --> J
      Q --> V[已确认的内存状态]
      J -->|提交确认| V
    end
    M -->|兼容接口| L[模型服务]
    B --> X[本地工作区或 Substrate]
    J --> D[(文件日志或 PostgreSQL)]
```

图中箭头表示主要调用和确认方向。状态查询在提交闸门后复制内存视图。模型、执行后端和数据库 I/O 在协调器全局互斥锁之外进行，提交期间读写者等待提交结果。

| 模块 | 负责的决策 | 输入与输出 | 内部保留的信息 |
| --- | --- | --- | --- |
| [工作台入口](../../internal/workbench/handler.go)与[页面](../../internal/workbench/web/app.js) | 登录、选择工位、展示状态和打开文件 | 输入用户操作，输出已确认的进度与成果 | 登录映射在服务端，标签页草稿在浏览器 |
| [控制 API](../../internal/control/http.go) | 校验请求并绑定租户 | JSON 和凭据 → 业务输入或结构化错误 | 令牌映射、请求上限和错误转换 |
| [任务编排](../../internal/control/workbench.go) | 组织准备、模型轮次、工具与独立验收 | 任务身份和指令 → 阶段、步骤、目录和终态 | 工具身份派生与模型上下文 |
| [会话协调](../../internal/control/controller.go)与[队列](../../internal/control/execution_slots.go) | 判断能否执行，确认一次操作的结果 | 当前身份、配额、回执 → 准入、等待、恢复或核对 | 操作去重、回执水位、并发与重启规则 |
| [成本调度](../../internal/control/scheduler_v2.go) | 在安全的等待阶段决定驻留或存档 | 等待观测、容量压力、切换成本 → 动作与原因 | 样本支持度、候选期限和冷却条件 |
| [执行与存储适配](../../internal/control/types.go) | 组织后端调用并提交持久状态 | 工具请求、快照或实体变更 → 结果、身份、提交确认 | 文件句柄、数据库连接、后端凭据 |

**选型代价。** 一个协调器对应一个日志写入者，协调器升级会影响在途任务。按微服务拆分可以独立扩容，但要跨服务协调“工具已执行、回执已提交、现场能否释放”三件事。分层单体把一致性集中在会话协调层，后端仍可独立替换。详见 [ADR-0001](../adr/0001-coordinator.md)、[ADR-0002](../adr/0002-persistence.md)、[ADR-0003](../adr/0003-admission.md)。

**AI 协作边界。** 修改卡片只需工位视图、状态例子和浏览器验收。调整调度需要等待观测、守卫条件与恢复测试。模型处理代码任务时接收任务目录、问题、测试输出及允许的工具定义。鉴权配置、数据库连接、快照实现由宿主模块管理。本地 shell 使用宿主权限，课堂输入使用受信任的示例项目。

## 2　数据库设计

### 核心关系与 ER 图

课堂沿 **工位会话 → 后台任务 → 执行步骤** 讲三张核心逻辑表。工具回执为独立证据，用户手动读文件也会产生回执。下面用完整字段表示联合键，每组标注 `PK` 的属性共同构成主键。`FK` 按下表组成复合外键。

```mermaid
erDiagram
    work_session ||--o{ agent_task : owns
    agent_task ||--o{ task_step : records
    work_session ||--o{ tool_receipt : retains
    tool_receipt o|--o{ task_step : referenced_by
    work_session {
        text tenant_id PK
        text session_id PK
        text workspace_id
        text display_name
        text state
        text gate
        bigint epoch
    }
    agent_task {
        text tenant_id PK,FK
        text session_id PK,FK
        text task_id PK
        text prompt
        text source
        text status
        text directory
    }
    task_step {
        text tenant_id PK,FK
        text session_id PK,FK
        text task_id PK,FK
        bigint step_no PK
        text title
        text tool_op_id FK
    }
    tool_receipt {
        text tenant_id PK,FK
        text session_id PK,FK
        text tool_op_id PK
        bigint receipt_seq
        text status
        integer exit_code
    }
```

| 关系 | 主键与约束 | 业务含义 |
| --- | --- | --- |
| `work_session` | PK `(tenant_id, session_id)`，候选键 `(tenant_id, workspace_id)` | 一租户内一个工作区绑定一个会话。名称只在这里维护 |
| `agent_task` | PK `(tenant_id, session_id, task_id)`，前两列引用会话。运行中任务按前两列条件唯一 | 一会话保留多项历史任务，工作台同一工位串行推进 |
| `task_step` | PK `(tenant_id, session_id, task_id, step_no)`，前三列引用任务。`(tenant_id, session_id, tool_op_id)` 可选引用回执 | 步号从 1 开始，只在所属任务有序。准备中的任务可有零步 |
| `tool_receipt` | PK `(tenant_id, session_id, tool_op_id)`，前两列引用会话。`(tenant_id, session_id, receipt_seq)` 唯一 | 操作身份用于重放，序号用于核对确认边界。零个或多个步骤可引用同一回执 |

**样例。** 在租户 `classroom` 中，`ws-01` 的任务 `check-01` 有六个步骤。第三步的回执确认原始测试失败，第六步的回执确认独立测试通过。会话改名只涉及 `work_session.display_name`，两次测试的历史结论仍按各自操作编号读取。

### 三范式核对

| 原则 | 依赖与检验方法 |
| --- | --- |
| 第一范式 | 任务集合逐项展开，`steps` 按顺序拆成行。每个单元格只保存一个值，文件正文由工作区管理 |
| 第二范式 | `step_no` 在任务内从头编号，步骤标题由完整步骤键决定。当前会话状态只依赖会话键，保存在会话关系中 |
| 第三范式 | 步骤引用工具身份，退出码和回执状态归回执关系。任务通过会话键取得工位名称，消除“任务 → 会话 → 名称”的传递依赖。任务状态由独立验收决定，与单个工具的退出码分开维护 |

### 持久化映射

这份 ER 图是从协调器日志提取的**关系投影**。本地模式持久化 `journal.json`。PostgreSQL 模式实际创建下列两张常驻表，实体间引用由协调器维护。三范式分析适用于上面的逻辑关系。步骤摘要用于快速展示，完整工具记录用于结果核对。

| 物理表 | 实际约束 | 内容与用途 |
| --- | --- | --- |
| `agentcloud.journal` | `id` 为主键且固定为 1 | `revision` 是提交修订号，`data` 保存格式版本及事件、测量序号。单写者通过旧修订号进行条件更新 |
| `agentcloud.journal_entities` | 主键 `(kind, entity_key)`，索引 `(kind, sequence)` | `data` 为 JSONB，`updated_revision` 标注最后一次变更。不同实体可在不同修订更新，该字段表示版本戳 |

`kind=sessions` 的键为 `tenant/session`。会话 JSON 的 `tasks` 按任务 ID 组织，`steps` 按数组顺序组织。`tools`、`lifecycle`、`scheduling` 分别以 `tenant/session/操作ID` 保存。`requests` 以 `tenant/logical_request_id` 保存，并核对所属会话。`events`、`observations` 分别按序号保留有界历史。快照文件由执行后端保管，`manifest` 记录其身份、保真度与回执水位。

[SQL](design/relations.sql) 在同一可重复读事务内从真实实体日志生成临时表，应用主键、外键及唯一约束，输出每项任务的步骤数与已确认工具数，最后回滚。对已运行工作台任务的 PostgreSQL 演示库执行以下命令，连接参数沿用 `psql` 环境。

```bash
psql -X -v ON_ERROR_STOP=1 -f docs/course/design/relations.sql
```

源码依据见[表定义与本地日志](../../internal/journal/store.go)、[实体编码](../../internal/control/persistence.go)和[事务与重建](../../internal/journal/entities.go)。

## 3　接口契约

[OpenAPI 3.1 文件](design/openapi.yaml)覆盖工作台的 11 个操作。浏览器通过 `POST /auth/login` 交换 12 小时 HttpOnly Cookie。直接客户端发送 `Authorization: Bearer <token>`。租户来自凭据映射。写请求使用 `application/json`，工作台校验来源。控制接口错误形如 `{"error":{"code":"payload_conflict","message":"原任务 ID 已绑定其他输入"}}`。外层登录与来源校验错误提供 `error.message`。

### 接口 A · 提交后台任务

`POST /v1/sessions/{id}/tasks` 对应 UC-03。前置为有效工位、已开启工作台任务，真实模型路径需配置模型地址和名称。以下为基线共用字段，课堂三任务扩展另带 `template`，分别选择 `billing`、`pagination`、`logs`。

```http
POST /v1/sessions/ws-01/tasks HTTP/1.1
Content-Type: application/json
Authorization: Bearer <token>

{"task_id":"fix-01","prompt":"修复当前项目并运行测试","source":"model"}
```

```json
{"task_id":"fix-01","status":"RUNNING","phase":"准备示例项目","steps":[]}
```

- `task_id` 为 1～128 个合法 ASCII 字符。`prompt` 去空白后须有内容，原始 UTF-8 长度至多 8192 字节。`source` 必填，取值为 `model` 或 `scripted-demo`。
- `202` 表示任务已登记，服务端异步推进。相同工位、编号和输入返回原任务当前状态，已完成时也可返回 `202`。`400` 提示输入问题，`404` 提示当前租户查无该会话。
- `409 payload_conflict` 要核对输入，`task_busy` 等当前任务结束，`model_not_configured` 检查配置，`workstation_asleep` 先唤醒。`429 task_quota` 表示工位已保留 32 个任务。连接中断后沿原身份查询。

### 接口 B · 查询资源与成果

`GET /v1/workbench` 对应 UC-02、10、11、14。带登录凭据，查询参数和请求体均可省略。`200` 返回资源池、当前租户的工位、阶段和完成记录。下例为观察时刻的字段节选。

```json
{
  "pool":{"limit":2,"used":2,"peak":2,"queued":1},
  "sessions":[{"session_id":"ws-01","state":"RUNNING","gate":"OPEN","epoch":2,
    "tasks":[{"task_id":"fix-01","status":"COMPLETED","phase":"测试通过",
              "directory":"tasks/7811e4916b553b51"}]}]
}
```

- 看板的 `used`、`peak`、`slot_seconds` 来自协调器本次进程的全局观测窗口，`queued` 是本租户等待数。`queue_position` 从 1 开始，0 表示当前未排队。`limit=0` 表示由后端管理容量。
- 用 `(session_id, task_id)` 找到原任务，查看 `steps` 和 `summary`。点开代码成果时读取返回的 `directory`，在当前代次提交 `file_read`。工位休眠时先请求恢复。工具回执查询可直接读日志。
- `401 unauthorized` 重新登录。`503 journal_unavailable` 或 `shutting_down` 保留最后一次成功查询的时间，检查 `GET /readyz`，就绪后按原身份读取。

### 其余工作台操作

| 入口 | 输入 | 成功及主要异常 |
| --- | --- | --- |
| `POST /auth/login`、`POST /auth/logout` | 口令或空对象 | `200 authenticated`，登录口令无效为 `401`，来源无效为 `403` |
| `GET /readyz` | 空 | `200 ready` 或 `503 unavailable` |
| `POST /v1/sessions` | 会话、工作区编号和可选名称 | `201` 会话，容量紧张可为 `QUEUED`。`409 workspace_busy` 或 `identity_conflict`，`429 session_quota` |
| `POST /v1/sessions/{id}/tools` | 工具编号、当前代次、种类、相对路径或命令 | `200` 回执，运行中的重放为 `202`。缺失文件查 `result.error`，旧代次 `409`，准入关闭 `423` |
| `GET /v1/sessions/{id}/tools/{tool}` | 所属会话与工具编号 | `200` 原回执，`404 tool_not_found`。`OUTCOME_UNKNOWN` 保留核对依据 |
| `POST /v1/sessions/{id}/suspend` | 操作编号与预期代次 | `200` 会话。排空超时 `504 DRAIN_TIMEOUT`，未知结果按 `409` 原身份核对 |
| `POST /v1/sessions/{id}/resume` | 操作编号与预期代次 | `200` 会话。`409 resume_capacity_wait` 带 `Retry-After: 1`，等待后使用原身份。冲突或未知时按错误码处理 |
| `POST /v1/sessions/{id}/return-demand` | 操作编号、预期代次、可选模型完成条件 | `200` 返回 `PENDING` 或 `COMPLETED`。`409 return_condition_unmet` 继续查模型请求 |

### 内外边界

| 调用方 → 接收方 | 输入 | 返回与失败语义 |
| --- | --- | --- |
| 浏览器 → 工作台 | 登录、创建、派单、查询、打开成果 | 页面读取授权结果。网络恢复后按原身份查回 |
| 外部客户端 → 控制 API | Bearer、会话、模型逻辑请求或工具操作 | [服务协议](../API.md)返回持久请求、回执或结构化错误，认领需要当前代次 |
| 任务编排 → 推理服务 | `POST /v1/chat/completions`，模型、消息、可用工具 | 解析 `choices[].message` 与 `tool_calls`。派发后结果未知时保留尝试身份并停止自动重发 |
| 会话协调 → `Backend` | `Ensure`、`Tool`、`Checkpoint`、`Suspend`、`Resume` 各自携带会话快照和所需参数 | 返回 Actor、工具结果或摘要。容量拒绝核验原身份，未决副作用走 UC-13 |
| 调度策略 → 会话协调 | `KEEP` 或 `SUSPEND`、理由、待处理需求与当前代次 | 协调器重新检查安全点后执行。工具在途或存在返回需求时保持驻留 |
| 控制层 → `journal.Store` | `Load`、`Save` 或 `SaveEntities`，状态或增量实体 | 事务成功再发布视图。提交失败标记日志异常，重启从持久修订重建 |

## 4　用例与数据归属

| 用例 | 负责模块 | 数据位置与查验依据 |
| --- | --- | --- |
| UC-01、UC-02 | 工位与身份 | 令牌配置、内存登录映射、`sessions` 的工作区、名称与会话身份 |
| UC-03、UC-04 | 任务编排 | `sessions.tasks`、`requests`、`tools`，按步骤关联工具回执 |
| UC-05、UC-06 | 文件工具 | 工作区真实文件，`tools` 记录路径操作的结果，摘要用于核对 |
| UC-07、UC-08、UC-09 | 调度与恢复 | `sessions` 内的创建时间、返回需求、自主调度状态、manifest，`lifecycle` 回执及后端快照 |
| UC-10、UC-11 | 状态查询 | 已提交内存视图与重载日志，`events` 提供近期变化，按会话查询权威状态 |
| UC-12、UC-13 | 操作核对 | `tools`、`lifecycle`、`requests` 的原身份、输入绑定、未决状态和恢复提示 |
| UC-14 | 资源观测 | 进程内配额计量、`observations` 与受控运行报告，保留窗口与单位 |
| UC-15 | 费用估算设计 | 价格版本、分项用量和基线由估算输入提供。缺项标记待采集，属于 P1 需求 |
| UC-16、UC-17 | 独立验证 | [运行配置与证据](EVIDENCE.md)中的负载、种子、原始记录和清理结果，由实验目录归档 |

## 5　评审与验收

课堂核对三件事。给出一项架构取舍，说明改名时会写入的位置，用一对请求解释刷新后如何查回任务和避免重复执行。完整链条见[追溯矩阵 v1](TRACEABILITY.md)与[构件设计、验收计划](COMPONENTS.md)。

| 评审对象 | 评审内容 | 教师意见、结论与签认 |
| --- | --- | --- |
| 概要设计规约 v1 | 架构与 ADR、ER 及三范式、接口入参与结果、异常处理 | 待教师评审，使用[纸质评审页 2](deliverables/AgentCloud-review.pdf)或 [Issue #38](https://github.com/lilong555/agentcloud-course/issues/38) |
