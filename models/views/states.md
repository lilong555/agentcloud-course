# 对象状态图

[模型目录](../README.md) · [追溯矩阵](../../docs/course/TRACEABILITY.md)

本页由 `.mmd` 源文件生成。编辑图源后运行 `python3 scripts/course_models.py render`。

- [SM-TASK · 一次任务执行](#sm-task)
- [SM-SUSPEND · 一次休眠操作](#sm-suspend)
- [SM-RESUME · 一次唤醒操作](#sm-resume)
- [SM-TOOL · 一次工具操作尝试](#sm-tool)

<a id="sm-task"></a>

## SM-TASK · 一次任务执行

[可编辑图源](../state/task.mmd)

分析对象：[CD-WORKSPACE.AgentTask](../views/classes.md#cd-workspace)。终态含义见图内说明。

```mermaid
%% SM-TASK · 一次任务执行；关联类 AgentTask
stateDiagram-v2
    direction LR
    state "执行中 RUNNING" as Running
    state "已完成 COMPLETED" as Completed
    state "需查看 NEEDS_ATTENTION" as Attention
    state "已中断 INTERRUPTED" as Interrupted
    [*] --> Running : 任务受理 [身份与输入已登记] / 保存执行起点
    Running --> Running : 模型或工具进度到达 / 保存确认步骤
    Running --> Running : 浏览器断网或刷新 / 后台继续执行
    Running --> Completed : 最终验证完成 [验收通过] / 保存成果
    Running --> Attention : 错误或验证失败 / 保存原因与原回执
    Running --> Interrupted : 服务停止或重启发现遗留任务 / 保存中断点
    Completed --> [*] : 本次执行结束 / 保留成果供 UC-11 查询
    Attention --> [*] : 本次执行结束 / 保留依据供 UC-13 核对
    Interrupted --> [*] : 本次执行结束 / 保留原步骤与文件
    note right of Interrupted
        终态表示本次任务执行结束。
        记录与工作区继续保留；
        后续新任务具有独立身份。
    end note
```

<a id="sm-suspend"></a>

## SM-SUSPEND · 一次休眠操作

[可编辑图源](../state/suspend.mmd)

分析对象：[CD-LIFECYCLE.LifecycleOperation](../views/classes.md#cd-lifecycle)。终态含义见图内说明。

```mermaid
%% SM-SUSPEND · 一次休眠操作；关联类 LifecycleOperation
stateDiagram-v2
    state "已登记" as Registered
    state "等待安全点" as Draining
    state "正在存档" as Saving
    state "正在释放" as Releasing
    state "已确认完成" as Completed
    state "已确认终止" as Stopped
    state "结果待核对" as Unknown
    [*] --> Registered : 接受休眠操作 / 登记原身份
    Registered --> Draining : 准备安全点 / 关闭新工具准入
    Draining --> Saving : 工具排空 [安全点成立] / 存档
    Draining --> Stopped : 排空超时 [取消已确认] / 恢复准入并冷却
    Draining --> Unknown : 取消未知 / 保留屏障
    Saving --> Releasing : 快照提交 / 绑定恢复点
    Saving --> Unknown : 快照未知 / 保留原操作
    Releasing --> Completed : 释放确认 / 记录休眠
    Releasing --> Unknown : 挂起未知 / 保留资源归属
    Completed --> [*] : 发布回执 / 本次结束
    Stopped --> [*] : 发布原因 / 本次结束
    Unknown --> [*] : 转 UC-13 / 保留未决记录
    note right of Unknown
        本次自动推进结束后，
        会话、快照和未决回执仍保留。
        人工按明确流程核对处置。
    end note
```

<a id="sm-resume"></a>

## SM-RESUME · 一次唤醒操作

[可编辑图源](../state/resume.mmd)

分析对象：[CD-LIFECYCLE.LifecycleOperation](../views/classes.md#cd-lifecycle)。终态含义见图内说明。

```mermaid
%% SM-RESUME · 一次唤醒操作；关联类 LifecycleOperation
stateDiagram-v2
    state "已登记" as Registered
    state "等待容量" as Waiting
    state "正在恢复" as Restoring
    state "容量拒绝已确认" as CapacityRejected
    state "已确认完成" as Completed
    state "结果待核对" as Unknown
    [*] --> Registered : 接受唤醒操作 / 登记原身份
    Registered --> Waiting : 登记返回需求 / 保留恢复点
    Waiting --> Waiting : 容量不足或依赖故障 / 保留身份
    Waiting --> Restoring : 容量可用 [恢复点有效] / 恢复
    Waiting --> Unknown : 原身份未知 / 保留材料
    Restoring --> CapacityRejected : 容量拒绝 [原身份保持] / 保存证明
    CapacityRejected --> Waiting : 继续等待 / 沿原操作
    Restoring --> Completed : 恢复成功 [身份与水位一致] / 开放准入
    Restoring --> Unknown : 身份冲突或恢复未知 / 关闭写入
    Completed --> [*] : 发布回执 / 本次结束
    Unknown --> [*] : 转 UC-13 / 保留未决记录
    note right of Unknown
        本次自动推进结束后，
        会话、恢复点和未决回执仍保留。
        人工按明确流程核对处置。
    end note
```

<a id="sm-tool"></a>

## SM-TOOL · 一次工具操作尝试

[可编辑图源](../state/tool.mmd)

分析对象：[CD-WORKSPACE.ToolOperation](../views/classes.md#cd-workspace)。终态含义见图内说明。

```mermaid
%% SM-TOOL · 一次工具操作尝试；关联类 ToolOperation
stateDiagram-v2
    direction LR
    state "身份已确定" as Registered
    state "等待执行条件" as Waiting
    state "执行中" as Executing
    state "结果已确认" as Confirmed
    state "结果未知" as Unknown
    [*] --> Registered : 接受合法操作 / 保留原身份与输入
    Registered --> Waiting : 执行条件待满足 / 沿原身份观察
    Registered --> Executing : 准入通过 [当前执行代次且工具准入开放] / 登记回执
    Waiting --> Waiting : 重复查询或页面断网 / 保留原状态
    Waiting --> Executing : 执行条件满足 / 准入原操作并登记回执
    Waiting --> Confirmed : 确认准入失败 / 保存原因
    Executing --> Confirmed : 成功或受控失败已确认 / 保存输出与原因
    Executing --> Confirmed : 超时 [执行终止已确认] / 保存超时结果
    Executing --> Unknown : 执行服务返回未知或重启后结果待核对 / 保留身份并关闭写入
    Confirmed --> [*] : 本次操作结束 / 原回执供 UC-12 复用
    Unknown --> [*] : 转 UC-13 / 保留未决回执
    note right of Confirmed
        确认结果包含成功与受控错误。
        同身份且同输入读取原回执；
        输入冲突在准入前拒绝。
    end note
```
