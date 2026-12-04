# 逐用例顺序图

[模型目录](../README.md) · [追溯矩阵](../../docs/course/TRACEABILITY.md)

本页由 `.mmd` 源文件生成。编辑图源后运行 `python3 scripts/course_models.py render`。

- [SD-UC-01 · 创建工位](#sd-uc-01)
- [SD-UC-02 · 浏览工位](#sd-uc-02)
- [SD-UC-03 · 提交任务](#sd-uc-03)
- [SD-UC-04 · 查看工具结果](#sd-uc-04)
- [SD-UC-05 · 浏览文件](#sd-uc-05)
- [SD-UC-06 · 保存文件](#sd-uc-06)
- [SD-UC-07 · 智能休眠](#sd-uc-07)
- [SD-UC-08 · 唤醒工位](#sd-uc-08)
- [SD-UC-09 · 等待容量](#sd-uc-09)
- [SD-UC-10 · 查看运行状态](#sd-uc-10)
- [SD-UC-11 · 查回任务](#sd-uc-11)
- [SD-UC-12 · 复用操作回执](#sd-uc-12)
- [SD-UC-13 · 核对未知结果](#sd-uc-13)
- [SD-UC-14 · 查看资源用量](#sd-uc-14)
- [SD-UC-15 · 估算使用费用](#sd-uc-15)
- [SD-UC-16 · 对照调度策略](#sd-uc-16)
- [SD-UC-17 · 验证共享容量](#sd-uc-17)

<a id="sd-uc-01"></a>

## SD-UC-01 · 创建工位

[可编辑图源](../sequence/uc-01.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Workstation](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Session](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Workspace](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.ExecutionPool](../views/classes.md#cd-lifecycle)。

```mermaid
%% SD-UC-01 · UC-01 创建工位
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 工位管理
    participant J as 状态与回执记录
    participant S as 沙箱与快照服务
    U->>W: 输入工位名称并创建
    W->>C: 提交创建身份、名称与用户凭据
    alt 身份或输入校验失败
        C-->>W: 字段或授权原因
        W-->>U: 保留表单并提示
    else 校验通过
        C->>J: 按原创建身份登记租户、工位与工作区
        J-->>C: 已登记身份或原创建记录
        alt 已有记录
            C-->>W: 原会话与创建进度
        else 本次首次创建
            C->>S: 准备授权工作区
            S-->>C: 成功、容量原因或未知结果
            C->>J: 保存已确认状态与原创建身份
            J-->>C: 持久保存确认
            C-->>W: 工位信息或待处理原因
        end
        W-->>U: 展示卡片、等待或核对入口
    end
    Note over U,J: 响应中断后沿原身份查询；容量等待见 UC-09，未知结果见 UC-13
```

<a id="sd-uc-02"></a>

## SD-UC-02 · 浏览工位

[可编辑图源](../sequence/uc-02.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Workstation](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Session](../views/classes.md#cd-workspace)。

```mermaid
%% SD-UC-02 · UC-02 浏览工位
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 工位管理
    participant J as 状态与回执记录
    U->>W: 打开工位列表
    W->>C: 按当前身份查询
    alt 身份无效
        C-->>W: 身份配置提示
        W-->>U: 重新配置身份入口
    else 身份有效
        C->>J: 读取授权租户的工位
        J-->>C: 列表或查询故障
        C-->>W: 工位数据、时间或故障原因
        W-->>U: 卡片、空列表创建入口或故障提示
        opt 用户选择已有工位
            U->>W: 选择卡片
            W->>C: 按同一会话身份查询详情
            C->>J: 读取授权详情
            J-->>C: 详情或记录缺失
            C-->>W: 确认详情或刷新列表提示
            W-->>U: 展示原工位并保留已知身份
        end
    end
```

<a id="sd-uc-03"></a>

## SD-UC-03 · 提交任务

[可编辑图源](../sequence/uc-03.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-WORKSPACE.AgentTask](../views/classes.md#cd-workspace)、[CD-WORKSPACE.ModelRequest](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Session](../views/classes.md#cd-workspace)、[SM-TASK.Running](../views/states.md#sm-task)。

```mermaid
%% SD-UC-03 · UC-03 提交任务
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 任务协调
    participant J as 状态与回执记录
    participant M as 推理服务
    U->>W: 发送任务指令
    W->>C: 提交稳定请求身份与输入
    alt 授权或输入校验失败
        C-->>W: 明确原因
        W-->>U: 保留输入并提示
    else 请求可受理
        C->>J: 登记任务与模型请求
        J-->>C: 原请求身份与登记确认
        C-->>W: 受理状态与查询入口
        W-->>U: 展示任务进度
        Note over C,J: 需要执行环境时衔接 UC-08 / UC-09；模型等待时可触发 UC-07
        C->>M: 派发原模型请求
        M-->>C: 首 token、最终结果或模型错误
        C->>J: 保存请求结果并登记当前执行代次的认领
        J-->>C: 已确认记录或待核对状态
        W->>C: 查询原请求进度
        C-->>W: 已确认结果、工具需求或错误
        W-->>U: 展示助手结果与下一步
        Note over W,C: 工具需求衔接 UC-04；刷新后查回见 UC-11；发送未知见 UC-13
    end
```

<a id="sd-uc-04"></a>

## SD-UC-04 · 查看工具结果

[可编辑图源](../sequence/uc-04.mmd)

关联元素：[CD-WORKSPACE.AgentTask](../views/classes.md#cd-workspace)、[CD-WORKSPACE.ToolOperation](../views/classes.md#cd-workspace)、[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[SM-TOOL.Executing](../views/states.md#sm-tool)、[SM-TOOL.Confirmed](../views/states.md#sm-tool)、[SM-TOOL.Unknown](../views/states.md#sm-tool)。

```mermaid
%% SD-UC-04 · UC-04 查看工具结果
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 工具协调
    participant J as 状态与回执记录
    participant S as 工具执行服务
    Note over C,S: 已受理任务产生文件或命令操作
    C->>C: 核验输入、执行代次与工具准入
    alt 执行条件待满足
        C->>J: 记录等待原因与操作身份
        J-->>C: 记录确认
    else 允许执行
        C->>J: 登记工具身份与输入绑定
        J-->>C: 登记确认
        C->>S: 执行已登记操作
        S-->>C: 输出、退出码或错误状态
        C->>J: 保存成功、受控失败或未知回执
        J-->>C: 持久确认
    end
    U->>W: 查看工具执行记录
    W->>C: 查询原工具操作
    C->>J: 读取持久回执
    J-->>C: 原状态与结果
    C-->>W: 输出或等待、超时、超限、未知原因
    W-->>U: 展示工具结果及核对入口
    Note over U,J: 未知结果衔接 UC-13；同操作重复提交衔接 UC-12
```

<a id="sd-uc-05"></a>

## SD-UC-05 · 浏览文件

[可编辑图源](../sequence/uc-05.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-WORKSPACE.Workspace](../views/classes.md#cd-workspace)、[CD-WORKSPACE.WorkspaceFile](../views/classes.md#cd-workspace)。

```mermaid
%% SD-UC-05 · UC-05 浏览文件
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 文件访问
    participant S as 工具执行服务
    U->>W: 打开文件区
    W->>C: 请求授权工作区目录
    C->>C: 核验租户、可读状态与允许工具范围
    alt 当前需要恢复或等待容量
        C-->>W: UC-08 / UC-09 的状态与继续条件
        W-->>U: 展示等待与原工位身份
    else 当前可读
        C->>S: 列出工作区内文件
        S-->>C: 相对路径列表或读取错误
        C-->>W: 目录或错误原因
        W-->>U: 文件列表
        U->>W: 选择相对路径
        W->>C: 读取该文件
        alt 路径、授权或大小校验失败
            C-->>W: 受控访问错误
        else 文件访问合法
            C->>S: 读取授权文件
            S-->>C: 内容与大小或 FILE_NOT_FOUND
            C-->>W: 原文本、空文件或缺失原因
        end
        W-->>U: 文件内容与身份或错误提示
    end
```

<a id="sd-uc-06"></a>

## SD-UC-06 · 保存文件

[可编辑图源](../sequence/uc-06.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-WORKSPACE.WorkspaceFile](../views/classes.md#cd-workspace)、[CD-WORKSPACE.ToolOperation](../views/classes.md#cd-workspace)、[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[SM-TOOL.Confirmed](../views/states.md#sm-tool)。

```mermaid
%% SD-UC-06 · UC-06 保存文件
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 文件访问
    participant J as 状态与回执记录
    participant S as 工具执行服务
    U->>W: 编辑文件并保存
    W->>C: 稳定操作身份、路径与内容
    C->>C: 校验授权、路径、大小与写入准入
    alt 校验失败
        C-->>W: 受控错误
        W-->>U: 保留编辑文本并提示原因
    else 校验通过
        C->>J: 登记输入绑定并查询原操作
        J-->>C: 新操作或原回执
        alt 已有同身份操作
            C-->>W: UC-12 原结果或输入冲突
        else 本次首次写入
            C->>S: 执行已登记文件写入
            S-->>C: 写入确认、受控失败或未知结果
            C->>J: 保存原操作回执
            J-->>C: 持久确认
            alt 写入已确认成功
                C->>S: 读回原文件并核对摘要
                S-->>C: 文件内容与核验结果
                C-->>W: 已保存或读回核对原因
            else 写入失败或结果未知
                C-->>W: 失败原因或 UC-13 核对提示
            end
        end
        W-->>U: 展示确认结果；异常时保留草稿
    end
```

<a id="sd-uc-07"></a>

## SD-UC-07 · 智能休眠

[可编辑图源](../sequence/uc-07.mmd)

关联元素：[CD-WORKSPACE.Session](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.SchedulingDecision](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.LifecycleOperation](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.RecoveryPoint](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.ExecutionPool](../views/classes.md#cd-lifecycle)、[SM-SUSPEND.Draining](../views/states.md#sm-suspend)、[SM-SUSPEND.Saving](../views/states.md#sm-suspend)、[SM-SUSPEND.Releasing](../views/states.md#sm-suspend)、[SM-SUSPEND.Stopped](../views/states.md#sm-suspend)、[SM-SUSPEND.Unknown](../views/states.md#sm-suspend)。

```mermaid
%% SD-UC-07 · UC-07 智能休眠
sequenceDiagram
    participant C as 任务协调
    participant P as 成本调度
    participant S as 沙箱与快照服务
    participant J as 状态与回执记录
    participant W as 工作台
    Note over C,P: 真实模型等待、显式闲置或采样事件到达
    C->>P: 提供等待观测、切换成本与容量
    P-->>C: 保留或休眠决策与依据
    C->>J: 保存调度决策
    J-->>C: 记录确认
    alt 选择保留或新增执行需求使休眠条件失效
        C-->>W: 当前执行状态与决策依据
    else 选择休眠且安全条件允许
        C->>S: 关闭新工具准入并等待已准入工具结束
        S-->>C: 安全点成立、超时或未知
        alt 安全点成立
            C->>S: 保存一致快照并挂起
            S-->>C: 已提交恢复点与释放确认或未知
            C->>J: 保存恢复点、回执和资源归属
            J-->>C: 持久确认
            C-->>W: 已休眠或 UC-13 核对提示
        else 排空超时
            C->>S: 取消安全点屏障
            S-->>C: 取消已确认或结果未知
            C->>J: 确认后恢复准入并记冷却；未知时保留材料
            J-->>C: 持久确认
            C-->>W: 原运行状态或核对提示
        else 安全点结果未知
            C->>J: 保留关闭状态与未决身份
            J-->>C: 持久确认
            C-->>W: UC-13 核对提示
        end
    end
    Note over P,J: v2 样本不足时采用等待阶段两秒期限；决策仍经过安全条件核验
```

<a id="sd-uc-08"></a>

## SD-UC-08 · 唤醒工位

[可编辑图源](../sequence/uc-08.mmd)

关联元素：[CD-WORKSPACE.Session](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.LifecycleOperation](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.RecoveryPoint](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.CapacityDemand](../views/classes.md#cd-lifecycle)、[SM-RESUME.Restoring](../views/states.md#sm-resume)、[SM-RESUME.Completed](../views/states.md#sm-resume)、[SM-RESUME.Unknown](../views/states.md#sm-resume)。

```mermaid
%% SD-UC-08 · UC-08 唤醒工位
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 恢复协调
    participant J as 状态与回执记录
    participant S as 沙箱与快照服务
    U->>W: 继续休眠工位
    W->>C: 原会话身份与返回需求
    Note over W,C: 模型完成也可登记同类执行需求
    C->>J: 登记恢复身份并读取已提交恢复点
    J-->>C: 原恢复点与确认记录
    C->>S: 核验容量并尝试恢复正确现场
    S-->>C: 恢复结果、容量证明或身份冲突
    alt 恢复成功且身份、水位一致
        C->>J: 确认新执行代次与工具准入
        J-->>C: 持久确认
        C-->>W: 已就绪、保真度与恢复时长
        W-->>U: 继续任务并进入 UC-05 查看原文件
    else 容量不足且原休眠身份已确认
        C->>J: 保存恢复等待与原操作身份
        J-->>C: 记录确认
        C-->>W: UC-09 等待状态与下次观察时间
        W-->>U: 展示等待容量
    else 身份冲突或恢复结果未知
        C->>J: 保留恢复材料并关闭写入准入
        J-->>C: 持久确认
        C-->>W: UC-13 核对提示
        W-->>U: 原操作、原因与允许动作
    end
    Note over U,S: VOLUMES 核对文件；MEMORY 验收同时核对进程标记
```

<a id="sd-uc-09"></a>

## SD-UC-09 · 等待容量

[可编辑图源](../sequence/uc-09.mmd)

关联元素：[CD-LIFECYCLE.CapacityDemand](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.ExecutionPool](../views/classes.md#cd-lifecycle)、[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[SM-RESUME.Waiting](../views/states.md#sm-resume)。

```mermaid
%% SD-UC-09 · UC-09 等待容量
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 容量协调
    participant J as 状态与回执记录
    participant S as 沙箱与快照服务
    Note over C,S: 首次准入或恢复需求遇到容量紧张
    C->>J: 保存等待类型、起点与原操作身份
    J-->>C: 登记确认
    C-->>W: 等待状态与建议观察时间
    W-->>U: 显示等待时长
    U->>W: 查看进度或刷新后回来
    W->>C: 按原身份继续查询
    C->>S: 核验可用容量与原会话状态
    S-->>C: 权威状态、容量或依赖故障
    alt 容量可用且身份一致
        C->>J: 更新等待结果并登记继续需求
        J-->>C: 持久确认
        C-->>W: 沿 UC-01 或 UC-08 继续，分别计时
    else 容量仍不足或依赖暂不可用
        C-->>W: 保留原身份与当前等待或故障原因
    else 原休眠身份无法确认
        C->>J: 保留材料与待核对状态
        J-->>C: 持久确认
        C-->>W: UC-13 核对提示
    end
    W-->>U: 已确认进度与下一步
```

<a id="sd-uc-10"></a>

## SD-UC-10 · 查看运行状态

[可编辑图源](../sequence/uc-10.mmd)

关联元素：[CD-WORKSPACE.Session](../views/classes.md#cd-workspace)、[CD-WORKSPACE.ModelRequest](../views/classes.md#cd-workspace)、[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.CapacityDemand](../views/classes.md#cd-lifecycle)、[SM-TASK.Running](../views/states.md#sm-task)、[SM-RESUME.Waiting](../views/states.md#sm-resume)。

```mermaid
%% SD-UC-10 · UC-10 查看运行状态
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 状态查询
    participant J as 状态与回执记录
    U->>W: 打开页面或查看状态更新
    W->>C: 查询授权会话与原请求
    C->>J: 读取生命周期、模型与容量记录
    J-->>C: 确认记录及时间或存储故障
    alt 状态可读
        C-->>W: 三维状态、更新时间与允许动作
        W-->>U: 同步卡片与详情
        opt 事件保留窗口有缺口
            W->>C: 重新读取完整权威状态
            C->>J: 查询同一身份的最新记录
            J-->>C: 最新确认状态
            C-->>W: 完整状态快照
            W-->>U: 刷新显示
        end
    else 查询或持久存储故障
        C-->>W: 故障与服务就绪信息
        W-->>U: 保留最后更新时间并提示服务异常
    end
    Note over W,J: 未知结果显示 UC-13 入口；生命周期、模型等待和容量等待各自取数
```

<a id="sd-uc-11"></a>

## SD-UC-11 · 查回任务

[可编辑图源](../sequence/uc-11.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-WORKSPACE.AgentTask](../views/classes.md#cd-workspace)、[CD-WORKSPACE.ModelRequest](../views/classes.md#cd-workspace)、[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[SM-TASK.Completed](../views/states.md#sm-task)、[SM-TASK.Interrupted](../views/states.md#sm-task)。

```mermaid
%% SD-UC-11 · UC-11 查回任务
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 任务查询
    participant J as 状态与回执记录
    U->>W: 网络恢复、页面刷新或服务重启后回来
    W->>C: 凭原会话与请求身份查询
    alt 身份无效或服务尚未就绪
        C-->>W: 身份或服务故障原因
        W-->>U: 保留身份与最后数据时间
    else 查询条件满足
        C->>J: 读取原请求、步骤和操作回执
        J-->>C: 已确认结果、运行记录或未决身份
        C-->>W: 原状态与认领信息
        alt 结果已确认
            W-->>U: 展示原成果并继续工作
        else 原请求运行中
            W-->>U: 继续观察原请求
        else 执行中断或结果未知
            W-->>U: 展示中断点或 UC-13 核对入口
        end
    end
    Note over C,J: 查询保持原执行计数；重启后的任务按持久记录呈现
```

<a id="sd-uc-12"></a>

## SD-UC-12 · 复用操作回执

[可编辑图源](../sequence/uc-12.mmd)

关联元素：[CD-WORKSPACE.ToolOperation](../views/classes.md#cd-workspace)、[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[SM-TOOL.Confirmed](../views/states.md#sm-tool)。

```mermaid
%% SD-UC-12 · UC-12 复用操作回执
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 操作协调
    participant J as 状态与回执记录
    U->>W: 重复提交或查询原操作
    W->>C: 原操作身份与相同输入
    C->>J: 读取身份绑定与原回执
    J-->>C: 原输入绑定、状态与结果
    alt 输入与原绑定冲突
        C-->>W: 输入冲突错误
    else 已确认完成
        C-->>W: 同一持久回执与原结果
    else 原操作仍在进行
        C-->>W: 原进度与查询入口
    else 原结果未知
        C-->>W: 原未决身份与 UC-13 核对提示
    end
    W-->>U: 明确的原结果或处理状态
    Note over C,J: 已完成操作复用原结果；新操作登记独立身份并核验当前执行条件
```

<a id="sd-uc-13"></a>

## SD-UC-13 · 核对未知结果

[可编辑图源](../sequence/uc-13.mmd)

关联元素：[CD-WORKSPACE.OperationReceipt](../views/classes.md#cd-workspace)、[CD-WORKSPACE.WorkspaceFile](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.RecoveryPoint](../views/classes.md#cd-lifecycle)、[SM-RESUME.Unknown](../views/states.md#sm-resume)、[SM-TOOL.Unknown](../views/states.md#sm-tool)、[SM-TASK.Attention](../views/states.md#sm-task)、[SM-TASK.Interrupted](../views/states.md#sm-task)、[SM-SUSPEND.Unknown](../views/states.md#sm-suspend)。

```mermaid
%% SD-UC-13 · UC-13 核对未知结果
sequenceDiagram
    actor U as 个人用户
    participant W as 工作台
    participant C as 恢复核对
    participant J as 状态与回执记录
    participant S as 沙箱与快照服务
    U->>W: 打开异常详情
    W->>C: 查询原未知操作
    C->>J: 读取未决身份、恢复提示与材料
    J-->>C: 原记录或存储故障
    alt 记录可读
        C-->>W: 操作身份、原因与允许的只读范围
        W-->>U: 展示核对依据
        opt 用户选择允许的只读检查
            U->>W: 请求核对文件
            W->>C: 原身份与受限路径
            C->>S: 执行允许的只读检查
            S-->>C: 文件证据或检查条件不足
            C-->>W: 检查结果及原未决状态
            W-->>U: 可记录的核对依据
        end
        Note over U,J: 人工记录依据，后续处置按明确确认的流程继续；原写入准入保持关闭
    else 存储故障
        C-->>W: 服务就绪异常与原身份
        W-->>U: 保留故障提示与已知材料
    end
    Note over C,J: 重启后由持久记录重建同一未决身份
```

<a id="sd-uc-14"></a>

## SD-UC-14 · 查看资源用量

[可编辑图源](../sequence/uc-14.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-EVIDENCE.ResourceUsage](../views/classes.md#cd-evidence)、[CD-EVIDENCE.ValidationRun](../views/classes.md#cd-evidence)、[CD-LIFECYCLE.ExecutionPool](../views/classes.md#cd-lifecycle)。

```mermaid
%% SD-UC-14 · UC-14 查看资源用量
sequenceDiagram
    actor U as 个人用户或获授权演示者
    participant W as 资源看板
    participant C as 用量查询
    participant J as 用量与运行记录
    U->>W: 查看指定窗口的资源用量
    W->>C: 身份范围、运行身份与时间窗口
    alt 访问范围未获授权
        C-->>W: 授权原因
        W-->>U: 身份提示
    else 范围已授权
        C->>J: 聚合工位、槽位、资源积分与恢复记录
        J-->>C: 分项用量、单位、覆盖率或查询故障
        alt 查询成功
            C-->>W: 有来源的指标与缺测状态
            W-->>U: 展示用量、测量窗口与原始记录入口
        else 查询故障
            C-->>W: 故障原因
            W-->>U: 保留上次更新时间并提示
        end
    end
    Note over U,J: 个人数据使用租户范围；全局验证数据使用独立演示授权
```

<a id="sd-uc-15"></a>

## SD-UC-15 · 估算使用费用

[可编辑图源](../sequence/uc-15.mmd)

关联元素：[CD-EVIDENCE.ResourceUsage](../views/classes.md#cd-evidence)、[CD-EVIDENCE.PriceSchedule](../views/classes.md#cd-evidence)、[CD-EVIDENCE.CostEstimate](../views/classes.md#cd-evidence)。

```mermaid
%% SD-UC-15 · UC-15 估算使用费用
sequenceDiagram
    actor U as 个人用户
    participant W as 费用视图
    participant C as 费用估算
    participant R as 用量记录
    participant P as 价格依据
    U->>W: 查看资源节省与费用
    W->>C: 当前授权范围与窗口
    C->>R: 读取当前和基线用量及配置
    R-->>C: 用量、负载、窗口与采集状态
    C->>P: 查询各项价格与计费单位
    P-->>C: 适用价格或缺失状态
    alt 基线大于零且负载、配置、窗口可比
        C->>C: 计算资源比例，保留增加或减少方向
    else 适用基线不足
        C->>C: 记录比例待补条件
    end
    alt 成本用量与价格全部齐备
        C-->>W: 计算、模型、存储、I/O 分项与合计
    else 部分数据缺测
        C-->>W: 可用分项与待采集原因
    end
    W-->>U: 展示公式、输入来源与估算状态
```

<a id="sd-uc-16"></a>

## SD-UC-16 · 对照调度策略

[可编辑图源](../sequence/uc-16.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.SchedulingDecision](../views/classes.md#cd-lifecycle)、[CD-EVIDENCE.ValidationRun](../views/classes.md#cd-evidence)、[CD-EVIDENCE.ResourceUsage](../views/classes.md#cd-evidence)、[CD-EVIDENCE.CleanupRecord](../views/classes.md#cd-evidence)。

```mermaid
%% SD-UC-16 · UC-16 对照调度策略
sequenceDiagram
    actor U as 课程演示者或测试成员
    participant C as 验证管理
    participant E as 受控执行与推理环境
    participant J as 用量与运行记录
    participant A as 结果分析
    U->>C: 提交冻结配置或指定历史运行
    alt 读取历史结果
        C->>J: 读取源码、环境与原始记录
        J-->>C: 原运行证据
        C-->>U: 带运行条件的结果
    else 启动获授权的受控验证
        C->>J: 登记种子对、全部计划请求与运行身份
        J-->>C: 登记确认
        C->>E: 同机同负载执行 TTL 与 v2
        E-->>C: 用量、时延、成功及失败记录
        C->>J: 保存完整分母与采样覆盖率
        J-->>C: 保存确认
        C->>E: 清理本次所属资源
        E-->>C: 清理确认或残留资源
        C->>J: 保存清理状态
        J-->>C: 归档确认
        alt 清理完成且配对证据齐备
            C->>A: 提交逐种子配对记录
            A-->>C: 配对差、区间与复算入口
            C-->>U: 资源和交互结果及完整来源
        else 清理失败或采样不足
            C-->>U: 失败分母、缺测原因；清理失败时阻断后续运行
        end
    end
```

<a id="sd-uc-17"></a>

## SD-UC-17 · 验证共享容量

[可编辑图源](../sequence/uc-17.mmd)

关联元素：[CD-WORKSPACE.Identity](../views/classes.md#cd-workspace)、[CD-LIFECYCLE.ExecutionPool](../views/classes.md#cd-lifecycle)、[CD-LIFECYCLE.RecoveryPoint](../views/classes.md#cd-lifecycle)、[CD-EVIDENCE.ValidationRun](../views/classes.md#cd-evidence)、[CD-EVIDENCE.ResourceUsage](../views/classes.md#cd-evidence)、[CD-EVIDENCE.CleanupRecord](../views/classes.md#cd-evidence)。

```mermaid
%% SD-UC-17 · UC-17 验证共享容量
sequenceDiagram
    actor U as 测试成员
    participant C as 验证管理
    participant S as 沙箱与快照服务
    participant M as 推理服务
    participant J as 用量与运行记录
    U->>C: 指定 MEMORY 环境、预算、会话数与负载
    C->>J: 登记设备、实际规模与完整计划分母
    J-->>C: 冻结配置确认
    C->>S: 准备各会话恢复点与共享容量预算
    S-->>C: 准备结果与恢复材料
    alt 环境与预算满足场景
        C->>M: 执行冻结的六轮任务负载
        M-->>C: 完整请求结果及失败记录
        C->>S: 读取实际占用并核对文件、进程标记
        S-->>C: 峰值、恢复校验与缺测状态
        C->>J: 保存会话数、槽位数、请求分母与状态证据
        J-->>C: 保存确认
    else 准备失败
        C->>J: 保存失败原因与已分配资源身份
        J-->>C: 保存确认
    end
    C->>S: 按本次身份清理所属资源
    S-->>C: 清理完成或残留资源
    C->>J: 归档清理结果；失败时标记后续阻断
    J-->>C: 归档确认
    C-->>U: 实际复用倍率、完整分母、连续性与清理报告
    Note over U,J: 预算调整在运行前登记；容量规模与参与试用人数分别记录
```
