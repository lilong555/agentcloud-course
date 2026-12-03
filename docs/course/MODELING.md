# 个人工作台分析模型

分析对象为“个人工位执行任务、保存现场并继续工作”。模型依据 [SRS](SRS.md)、UC-03 和 [UC-08](USE_CASES.md#uc-08-唤醒工位)，描述领域关系、任务与会话状态、实际接口和容量恢复目标。Workstation 是工作台展示对象，名称保存在 Session；任务类型见[后台任务](../../internal/control/workbench.go)，生命周期字段见[控制器类型](../../internal/control/types.go)。运行和验收映射见[工作台交付](WORKBENCH.md)。

## 类图

```mermaid
classDiagram
    class Tenant {
        tenantID
    }
    class Workstation {
        displayName
        workspaceID
        sessionID
    }
    class Session {
        displayName
        state
        gate
        epoch
        actorUID
    }
    class WorkbenchTask {
        taskID
        prompt
        source
        status
        phase
        directory
        steps
    }
    class ModelRequest {
        logicalRequestID
        status
        claimedEpoch
    }
    class ToolReceipt {
        toolOpID
        payloadHash
        status
        result
    }
    class LifecycleReceipt {
        operationID
        action
        status
        retryAfter
    }
    class Manifest {
        snapshotUUID
        fidelity
        receiptWatermark
        retainedTagUID
    }
    class SchedulingDecision {
        policy
        observedWaiting
        switchingCost
        action
    }
    Tenant "1" --> "0..*" Workstation : 拥有
    Workstation "1" --> "1" Session : 关联
    Session "1" --> "0..32" WorkbenchTask : 持久保存
    WorkbenchTask "1" --> "0..*" ModelRequest : 提交并认领
    WorkbenchTask "1" --> "0..*" ToolReceipt : 关联实际执行
    Session "1" --> "0..*" ModelRequest : 登记
    Session "1" --> "0..*" ToolReceipt : 保存
    Session "1" --> "0..*" LifecycleReceipt : 记录
    Session "1" --> "0..1" Manifest : 引用当前恢复点
    Session "1" --> "0..*" SchedulingDecision : 产生
    LifecycleReceipt "0..*" --> "0..1" Manifest : 关联
```

领域不变量：一个 workspace 对应一个持久会话；操作 ID 绑定输入；每条请求和回执属于确定租户及会话；恢复基于已提交 manifest 与身份围栏。同一工位同时执行一个任务，任务步骤引用工具回执；完成条件包含最终测试通过。

## 任务状态与执行顺序

```mermaid
stateDiagram-v2
    [*] --> RUNNING : 任务身份与输入持久登记
    RUNNING --> COMPLETED : 工具结束且最终测试通过
    RUNNING --> NEEDS_ATTENTION : 模型或工具结果需核对 / 超时 / 测试失败
    RUNNING --> INTERRUPTED : 服务启动发现遗留执行中任务
    COMPLETED --> COMPLETED : 原任务身份重复查询或提交
```

任务执行期间依次更新准备项目、原始测试、等待模型、工具执行、最终验证等阶段。浏览器连接中断后，服务端任务继续运行；服务重启保留已确认步骤，遗留执行中任务显示中断记录。NEEDS_ATTENTION 与 INTERRUPTED 通过查看原请求、回执与文件核对实际结果。

```mermaid
sequenceDiagram
    actor U as 学生
    participant W as Web工作台
    participant C as 协调器与后台任务
    participant J as 持久日志
    participant M as 模型服务
    participant T as 工具执行环境
    U->>W: 提交 Python 修复任务
    W->>C: POST tasks（稳定 task_id、输入、来源）
    C->>J: 保存 RUNNING 任务
    C-->>W: 202 与原任务身份
    C->>T: 写入示例并执行原始测试
    T-->>C: 文件回执与失败输出
    C->>J: 保存步骤与回执
    loop 最多 12 轮真实模型交互
        C->>M: 持久登记模型请求并派发
        M-->>C: 助手消息与工具调用
        C->>T: 使用稳定操作身份执行工具
        T-->>C: 原始输出与执行回执
        C->>J: 保存结果与阶段
    end
    C->>T: 恢复验收测试并执行最终验证
    T-->>C: 测试退出码
    C->>J: COMPLETED 或 NEEDS_ATTENTION
    W->>C: GET workbench（刷新后仍用原会话）
    C-->>W: 已确认任务结果和步骤
    W-->>U: 展示代码、测试与任务状态
```

固定修复示例按预设代码执行工具步骤，真实模型任务按上图调用模型。每个步骤的文件与测试均来自实际工具输出。

## 会话状态图

```mermaid
stateDiagram-v2
    [*] --> QUEUED : 持久登记创建身份
    QUEUED --> CREATING : 获得执行配额
    CREATING --> RUNNING : 环境准备并持久确认
    CREATING --> RECOVERY_REQUIRED : 创建结果未知
    RUNNING --> QUIESCING : 决定存档并关闭新工具准入
    QUIESCING --> CHECKPOINTED : 工具排空且快照已提交
    QUIESCING --> SUSPENDED : 存档挂起已确认
    QUIESCING --> RUNNING : 排空超时后取消屏障已确认
    CHECKPOINTED --> SUSPENDED : 复用安全点挂起
    CHECKPOINTED --> RESUMING : 恢复准备
    SUSPENDED --> SUSPENDED : 持久登记返回需求并等待配额
    SUSPENDED --> RESUMING : 获得配额且后端容量可用
    RESUMING --> RUNNING : 身份校验通过并推进 epoch
    RESUMING --> SUSPENDED : 权威确认容量拒绝且原身份保持
    RUNNING --> RECOVERY_REQUIRED : 工具结果未知
    QUIESCING --> RECOVERY_REQUIRED : 取消或快照结果未知
    RESUMING --> RECOVERY_REQUIRED : 恢复结果未知
    CHECKPOINTED --> RECOVERY_REQUIRED : 持久状态需核对
```

会话生命周期中每条箭头表示一个条件明确的流程。SUSPENDING 等实现中间态可在详细设计继续展开。RECOVERY_REQUIRED 的后续处置依赖核对结果，当前用例保存材料并提示人工处理。

工作台采用三个正交维度组合文字状态：生命周期、模型请求状态、容量等待。模型等待可以发生在 RUNNING 或 SUSPENDED；恢复容量回执可以是 WAITING_CAPACITY，确认容量拒绝后会话保持 SUSPENDED。首次准入采用 QUEUED，和已登记唤醒需求按持久时间共用 FIFO 队列；创建与恢复在同一锁内预留执行槽位。页面据三者展示“工作中”“等待模型”“已休眠”“唤醒中”“等待容量”或“需要核对”。

执行配额占用覆盖 CREATING、RUNNING、QUIESCING、CHECKPOINTED、RESUMING 和 RECOVERY_REQUIRED。SUSPENDED 与 QUEUED 等待配额。工具阶段通过活动工具与任务阶段确认安全点，等待模型时允许调度器存档；未知结果持续保留原配额，供后续核对。

## 容量恢复顺序图

```mermaid
sequenceDiagram
    actor U as 个人用户
    participant W as Web工作台
    participant C as 协调器
    participant J as 持久日志
    participant S as 沙箱与快照服务
    U->>W: 继续休眠工位（UC-08）
    W->>C: 原会话身份与返回需求
    C->>J: 持久登记需求及操作身份
    C->>C: 按 FIFO 等待并预留执行槽位
    C->>S: 查询后端容量并尝试恢复
    alt 权威确认容量不足且原快照身份保持
        S-->>C: 容量拒绝及原 SUSPENDED 身份
        C->>J: WAITING_CAPACITY 和 Retry-After
        C-->>W: 等待容量
        W-->>U: 队列位置与状态
        W->>C: 按约定时间查询或复用原操作
        C->>S: 继续恢复
    end
    alt 恢复明确成功
        S-->>C: 恢复身份、fidelity 和水位
        C->>J: 校验并提交新 epoch、RUNNING / OPEN
        C-->>W: 确认运行及恢复耗时
        W->>C: 读取原标记文件
        C->>S: file_read（新 epoch）
        S-->>C: 内容和工具结果
        C->>J: 保存工具回执
        C-->>W: 文件内容和持久结果
        W-->>U: 原文件与继续任务入口
    else 恢复或身份结果未知
        C->>J: 保留原身份和 RECOVERY_REQUIRED
        C-->>W: 核对提示与允许的后续动作
        W-->>U: 查看异常详情（UC-13）
    end
```

评审重点：领域对象与需求一致；图中的每条事件有明确来源；容量等待和未知结果均有备选流；Web 状态来自已确认记录。后续设计继续细化接口、并发和恢复围栏，图与需求变更同步进入 PR。
