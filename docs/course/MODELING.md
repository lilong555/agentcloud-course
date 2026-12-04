# AgentCloud 分析模型

**分析对象是个人用户管理多项 AI 任务的完整工作过程：建工位、发任务、读写文件、等待与恢复、查回结果。** [模型目录](../../models/README.md)包含 3 个类图视图、4 张对象状态图和 17 张顺序图，覆盖 [SRS v1.0](SRS.md) 的 16 项需求与 [17 个用例](USE_CASES.md)。

[第 12 周交付](WEEK12.md) · [六分钟讲解稿](WEEK12_BRIEFING.md) · [模型评审](MODEL_REVIEW.md) · [需求追溯](TRACEABILITY.md)

## 类图与职责

领域类通过名词分析和职责划分得到。个人用户、课程演示者与测试成员的访问资格由 Identity 表达；推理服务和沙箱服务作为顺序图中的外部协作者。工作台负责展示，业务协调对象负责组织用例，持久记录保存确认结果。

| 领域类 | 责任 | 主要协作者 | 用例依据 |
| --- | --- | --- | --- |
| Identity 用户身份 | 确认租户范围与访问角色 | Workstation、ResourceUsage、ValidationRun | UC-01～03、05～06、11、14、16～17 |
| Workstation 工位 | 为一个工作现场提供稳定入口 | Identity、Session | UC-01～02 |
| Session 持久会话 | 保存生命周期、请求归属与执行需求 | Workspace、AgentTask、CapacityDemand | UC-01～03、07～10 |
| Workspace 工作区 | 管理文件归属与相对路径范围 | Session、WorkspaceFile | UC-01、05～06 |
| WorkspaceFile 文件 | 提供内容读取、保存与摘要核验 | Workspace、ToolOperation | UC-05～06、13 |
| AgentTask 任务 | 推进任务并保留阶段与成果 | ModelRequest、ToolOperation | UC-03～04、11 |
| ModelRequest 模型请求 | 以稳定身份登记请求和认领结果 | Session、AgentTask | UC-03、10～11 |
| ToolOperation 工具操作 | 绑定输入并执行合法文件或命令操作 | Workspace、OperationReceipt | UC-04、06、12 |
| OperationReceipt 操作回执 | 保留原结果、输入绑定与核对提示 | ToolOperation、LifecycleOperation | UC-04、06、09～13 |
| ExecutionPool 执行资源池 | 管理部署提供的并发资源预算 | Session、CapacityDemand | UC-01、07、09、14、17 |
| CapacityDemand 容量需求 | 保留首次或恢复等待身份与计时 | Session、ExecutionPool | UC-08～10 |
| SchedulingDecision 调度决策 | 依据等待与切换成本选择保留或休眠 | Session、LifecycleOperation | UC-07、16 |
| LifecycleOperation 存档唤醒操作 | 组织安全点、存档、释放和恢复核验 | Session、RecoveryPoint、OperationReceipt | UC-07～08 |
| RecoveryPoint 恢复点 | 关联快照身份、保真度和已确认结果 | Session、LifecycleOperation | UC-07～08、13、17 |
| ResourceUsage 用量记录 | 聚合单位明确、窗口可回查的观测 | Identity、ValidationRun、CostEstimate | UC-14～17 |
| PriceSchedule 价格依据 | 保存分项价格、单位和适用条件 | CostEstimate | UC-15 |
| CostEstimate 费用估算 | 核验可比基线并计算已知分项 | ResourceUsage、PriceSchedule | UC-15 |
| ValidationRun 验证运行 | 固定环境并保存完整成功、失败分母 | ResourceUsage、CleanupRecord | UC-14、16～17 |
| CleanupRecord 清理记录 | 记录所属资源归还和后续阻断 | ValidationRun | UC-16～17 |

完整属性、操作和多重性见[类图阅读页](../../models/views/classes.md)。同一用户身份可以访问多个工位，每个工位对应一个持久会话，一个会话保存多条历史任务。模型把“休眠、运行、待核对”作为状态属性，把“文件、请求、回执、恢复点”作为具有独立职责的对象。

<a id="状态图草稿"></a>

## 对象状态与会话状态

本节提供 SRS 的状态索引，正式源文件见[状态图阅读页](../../models/views/states.md)。

| 状态图 | 对象及生命周期范围 | 正常终点 | 异常路径与后续 |
| --- | --- | --- | --- |
| SM-TASK | 一次 AgentTask 执行 | 最终验证通过，保留成果 | 模型或工具错误进入需查看；服务停止或遗留执行进入已中断；原步骤供 UC-11 / UC-13 查询 |
| SM-SUSPEND | 一次休眠 LifecycleOperation | 快照与资源释放均确认 | 排空超时需确认屏障取消；快照或挂起未知转 UC-13 |
| SM-RESUME | 一次唤醒 LifecycleOperation | 恢复身份与水位核验通过 | 容量不足保留原需求；身份冲突或恢复未知转 UC-13 |
| SM-TOOL | 一次 ToolOperation 尝试 | 成功或受控错误已确认 | 准入等待、执行超时、执行服务结果未知；原回执由 UC-12 复用、UC-13 核对 |

持久会话通过多次生命周期操作持续存在。工作台显示由三个维度组合而成：**会话生命周期、模型请求状态、容量等待**。例如模型等待可发生在 RUNNING 或 SUSPENDED，恢复容量不足时会话保留已确认的 SUSPENDED 状态与原恢复点。

一次休眠操作经过安全点、快照与释放；对应会话的 QUIESCING、CHECKPOINTED / SUSPENDING、SUSPENDED。一次唤醒操作经过容量等待、恢复、核验；对应 SUSPENDED、RESUMING、RUNNING。结果未知时会话进入 RECOVERY_REQUIRED，工具写入准入保持关闭，恢复材料供核对。

四个状态图的终态表示本次自动执行结束。未知结果的终态保留未决状态，人工处置依照明确确认的流程继续。浏览器刷新只改变观察连接，后台任务和持久记录按服务端状态继续。

## 用例与协作

每个用例使用一张以 `SD-UC-xx` 编号的[顺序图](../../models/views/sequences.md)。分析参与者使用业务职责命名，例如工位管理、任务协调、文件访问、恢复协调；详细设计可以将相关职责放在同一服务中实现。

| 用例组 | 顺序图 | 主要交互 |
| --- | --- | --- |
| 工位与任务 | SD-UC-01～04 | 身份校验、持久登记、模型生成、工具执行、结果查询 |
| 文件与资源流转 | SD-UC-05～09 | 合法路径、文件写入、工具安全点、快照、恢复、容量等待 |
| 状态与可靠性 | SD-UC-10～13 | 确认状态、刷新查回、复用回执、未知结果只读核对 |
| 用量与受控验证 | SD-UC-14～17 | 授权数据、采样窗口、费用输入、完整分母、资源清理 |

所有读写与查询继承用例的身份前置条件。文件访问进一步校验路径和大小；副作用操作使用稳定身份绑定输入，复用原回执。状态记录在业务调用后返回确认，图中保留成功、等待、受控失败及未知分支。

## 追溯与核验

[追溯矩阵](TRACEABILITY.md)从需求指向用例和顺序图，再从用例指向领域类、关键状态与故事 Issue。每个模型元素使用稳定标识，例如 `CD-LIFECYCLE.RecoveryPoint`、`SM-RESUME.Unknown`、`SD-UC-08`。

生成与检查命令、固定渲染器和离线页面见[模型目录](../../models/README.md)。模型自查和课堂互查分别记录在[模型评审](MODEL_REVIEW.md)。课程验收目标与实际交付证据按 [SRS](SRS.md)、[证据索引](EVIDENCE.md)和故事 Issue 核对。
