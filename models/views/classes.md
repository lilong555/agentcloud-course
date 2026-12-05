# 领域类图

[模型目录](../README.md) · [追溯矩阵](../../docs/course/TRACEABILITY.md)

本页由 `.mmd` 源文件生成。编辑图源后运行 `python3 scripts/course_models.py render`。

- [CD-WORKSPACE · 工位与任务](#cd-workspace)
- [CD-LIFECYCLE · 调度与恢复](#cd-lifecycle)
- [CD-EVIDENCE · 用量与验证](#cd-evidence)

<a id="cd-workspace"></a>

## CD-WORKSPACE · 工位与任务

[可编辑图源](../class/workspace.mmd)

```mermaid
%% CD-WORKSPACE · 工位与任务
classDiagram
    direction LR
    class Identity["Identity · 用户身份"] {
        租户范围
        授权角色
        +核验访问范围()
    }
    class Workstation["Workstation · 工位"] {
        名称
        工位身份
        +定位工作现场()
    }
    class Session["Session · 持久会话"] {
        生命周期
        工具准入状态
        +登记执行需求()
        +提供确认状态()
    }
    class Workspace["Workspace · 工作区"] {
        工作区身份
        +列出文件()
        +约束访问路径()
    }
    class WorkspaceFile["WorkspaceFile · 文件"] {
        相对路径
        内容摘要
        +读取内容()
        +保存内容()
    }
    class AgentTask["AgentTask · 任务"] {
        任务身份
        指令
        执行阶段
        任务状态
        +推进任务()
        +汇总结果()
    }
    class ModelRequest["ModelRequest · 模型请求"] {
        请求身份
        处理状态
        +登记请求()
        +认领结果()
    }
    class ToolOperation["ToolOperation · 工具操作"] {
        操作身份
        输入绑定
        +执行受控操作()
    }
    class OperationReceipt["OperationReceipt · 操作回执"] {
        确认状态
        结果或原因
        +返回原结果()
        +提示核对依据()
    }
    Identity "1" --> "0..*" Workstation : 按租户授权
    Workstation "1" --> "1" Session : 定位
    Session "1" --> "1" Workspace : 保管
    Workspace "1" --> "0..*" WorkspaceFile : 包含
    Session "1" --> "0..*" AgentTask : 保存任务记录
    Session "1" --> "0..*" ModelRequest : 登记
    AgentTask "0..1" --> "0..*" ModelRequest : 关联
    Session "1" --> "0..*" ToolOperation : 登记
    AgentTask "0..1" --> "0..*" ToolOperation : 关联
    ToolOperation "0..1" --> "0..1" OperationReceipt : 持有
    ToolOperation "0..*" --> "1" Workspace : 访问授权现场
```

<a id="cd-lifecycle"></a>

## CD-LIFECYCLE · 调度与恢复

[可编辑图源](../class/lifecycle.mmd)

```mermaid
%% CD-LIFECYCLE · 调度与恢复
classDiagram
    direction LR
    class Session["Session · 持久会话"]
    class OperationReceipt["OperationReceipt · 操作回执"]
    class ExecutionPool["ExecutionPool · 执行资源池"] {
        容量预算
        当前占用
        +确认可用容量()
        +分配与回收份额()
    }
    class CapacityDemand["CapacityDemand · 容量需求"] {
        首次或恢复类型
        等待起点
        +保留排队身份()
        +计量等待时长()
    }
    class SchedulingDecision["SchedulingDecision · 调度决策"] {
        等待观测
        切换代价
        保留或休眠动作
        +比较执行代价()
        +说明决策依据()
    }
    class LifecycleOperation["LifecycleOperation · 存档唤醒操作"] {
        操作身份
        操作类型
        处理状态
        +形成安全点()
        +核验恢复条件()
    }
    class RecoveryPoint["RecoveryPoint · 恢复点"] {
        快照身份
        恢复保真度
        已确认结果水位
        +核对现场连续性()
    }
    ExecutionPool "1" --> "0..*" Session : 按时间共享资源
    Session "1" --> "0..*" CapacityDemand : 登记
    CapacityDemand "0..*" --> "1" ExecutionPool : 申请容量
    Session "1" --> "0..*" SchedulingDecision : 产生
    Session "1" --> "0..*" LifecycleOperation : 保存操作历史
    Session "1" --> "0..*" RecoveryPoint : 保留恢复材料
    Session "0..1" --> "0..1" RecoveryPoint : 选定当前恢复点
    LifecycleOperation "0..1" --> "1" OperationReceipt : 持有
    LifecycleOperation "0..*" --> "0..1" RecoveryPoint : 形成或使用
    SchedulingDecision "0..1" --> "0..1" LifecycleOperation : 触发休眠
```

<a id="cd-evidence"></a>

## CD-EVIDENCE · 用量与验证

[可编辑图源](../class/evidence.mmd)

```mermaid
%% CD-EVIDENCE · 用量与验证
classDiagram
    direction LR
    class Identity["Identity · 用户身份"]
    class ResourceUsage["ResourceUsage · 用量记录"] {
        授权范围
        测量窗口
        单位与覆盖率
        +聚合资源用量()
        +定位原始记录()
    }
    class PriceSchedule["PriceSchedule · 价格依据"] {
        分项价格
        计费单位
        +核对适用条件()
    }
    class CostEstimate["CostEstimate · 费用估算"] {
        数据齐备状态
        分项金额
        +核验可比基线()
        +计算比例与费用()
    }
    class ValidationRun["ValidationRun · 验证运行"] {
        运行身份
        源码与环境
        计划分母
        +冻结验证条件()
        +归档成功与失败()
    }
    class CleanupRecord["CleanupRecord · 清理记录"] {
        所属资源
        处理状态
        +核验资源归还()
        +标记后续阻断()
    }
    Identity "1" --> "0..*" ResourceUsage : 授权查看
    Identity "1" --> "0..*" ValidationRun : 授权发起或读取
    ValidationRun "0..1" --> "0..*" ResourceUsage : 采集
    ValidationRun "1" --> "0..*" CleanupRecord : 记录清理过程
    ResourceUsage "0..*" <-- "0..*" CostEstimate : 引用当前及基线用量
    PriceSchedule "0..1" <-- "0..*" CostEstimate : 引用适用价格
```
