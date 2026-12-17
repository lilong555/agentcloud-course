# AgentCloud 需求分析规约

**第 5 课 · 第 13 周　｜　评审稿 v1　｜　教师签认待登记**

[需求基线 SRS v1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [模型源文件](../../models/) · [追溯矩阵 v1](TRACEABILITY.md) · [纸质评审页 1](deliverables/AgentCloud-review.pdf) · [线上签认 #38](https://github.com/lilong555/agentcloud-course/issues/38)

## 分析范围

学生开发者在发布检查中发现，61 秒的使用记录只扣了一分钟。查账时又碰到首页漏记录和日志空行。她希望一次交代三项独立修复，继续做其他检查。回来后能查到谁在排队，哪项测试失败过，以及各自改了哪份文件。系统按工位保留工作区，在等待期间安排执行资源，并按原操作身份提供结果。[课堂案例](PRODUCT_STORY.md)

| 参与者 | 目标及可观察结果 | 范围 |
| --- | --- | --- |
| 个人用户 | 建工位、派任务、读写并找回文件，识别等待、休眠和异常 | UC-01～15 |
| 推理服务 | 接收登记的请求，交回模型消息或工具调用 | UC-03、07、08 |
| 沙箱与快照服务 | 执行工具，保存、释放与恢复现场，报告容量或身份冲突 | UC-04～09、13、17 |
| 课程演示者与测试成员 | 读取授权用量，核对运行条件、完整分母与清理记录 | UC-14、16、17 |

规约纳入 [16 项需求](SRS.md)、[24 条故事及验收条件](USER_STORIES.md)、[17 个用例及主备选流](USE_CASES.md)。功能优先级与质量门槛以 SRS 为准。EV-01 标记用户假设，EV-13、EV-14 记录工作台与共享配额验证。访谈与试用依据见[调研报告](RESEARCH_REPORT.md)与[证据索引](EVIDENCE.md)。

## 领域职责与协作

[19 个类的 CRC 职责表](MODELING.md#类图与职责)给出每个类负责的业务、协作者和用例。类图分成三个视图，重复出现的类共享同一身份。

| 类图 | 职责和多重性 | 现场追问 |
| --- | --- | --- |
| [工位与任务](../../models/class/workspace.mmd) | 一个身份可访问多个工位。每个工位有一个持久会话，会话保存多项历史任务，同一时刻推进至多一项工作台任务 | 刷新后从何处找回任务？沿身份、会话与任务编号查询 |
| [调度与恢复](../../models/class/lifecycle.mmd) | 一个资源池为多个会话分配额度。调度决策提出动作，生命周期操作核验安全点和恢复点 | 模型仍在等待时，工位能休眠吗？准入关闭、工具排空、快照和释放确认后可以 |
| [用量与验证](../../models/class/evidence.mmd) | 用量按观察窗口归档，价格依据服务于费用估算，验证运行关联清理记录 | 费用从何而来？按相同口径的用量与有效单价计算已知分项 |

### CRC 接力演练 · UC-08 唤醒工位

| 角色卡 | 对下一个协作者说的话 | 交回的依据 |
| --- | --- | --- |
| Session | 用户要继续这个工位，请沿原身份登记执行需求 | 会话、当前代次和所选恢复点 |
| CapacityDemand | 请资源池按申请时间安排恢复 | 等待位置或准入机会 |
| LifecycleOperation | 请恢复点提供已确认的快照和工具进度，再请执行服务恢复 | 实际身份、保真度和回执水位 |
| RecoveryPoint | 请对照本次执行身份、快照代次和上一次确认的操作边界 | 一致时交回可继续的现场，冲突时保留核对依据 |
| Session | 核验成功，发布新代次，请工作区读回原文件 | 用户可继续编辑，异常时转 UC-09 或 UC-13 |

## 行为与异常

| 对象 | 正常变化 | 异常、网络中断与后续 |
| --- | --- | --- |
| [任务](../../models/state/task.mmd) | 受理后执行，独立验证通过后完成 | 工具或模型错误进入需查看。服务重启发现遗留执行，标记中断。页面断网后沿 UC-11 查询 |
| [休眠操作](../../models/state/suspend.mmd) | 登记 → 等待安全点 → 存档 → 释放 → 确认完成 | 排空超时且取消确认，恢复准入并冷却。取消、快照或挂起结果未知，保留材料转 UC-13 |
| [唤醒操作](../../models/state/resume.mmd) | 登记 → 等待容量 → 正在恢复 → 核验成功 | 明确容量拒绝且原身份保持，沿原操作继续等待。身份冲突或结果未知，关闭写入并转 UC-13 |
| [工具操作](../../models/state/tool.mmd) | 确定身份 → 准入 → 执行 → 结果确认 | 受控失败或已确认的超时保留错误。副作用未知时保留原回执，按允许范围只读核对 |

一次操作可以结束，任务历史和工作区仍归原会话。任务执行中、模型等待、会话已休眠可以同时成立。用户再次提交相同操作时，系统核对输入和原回执。需要改变输入时使用新身份。

## 交互与追溯

[顺序图目录](../../models/views/sequences.md)逐一对应 UC-01～17。现场从任一类、状态或交互反查时，先在[矩阵的反向追溯](TRACEABILITY.md#反向追溯)定位元素，再查需求行中的故事和证据。

| 需求 | 用例与模型元素 | 可验收结果与证据 |
| --- | --- | --- |
| FR-07、NFR-01 | [UC-12](../../models/sequence/uc-12.mmd) · ToolOperation、OperationReceipt、SM-TOOL.Confirmed | 同输入同身份返回原回执，输入冲突说明原因。[US-12](https://github.com/lilong555/agentcloud-course/issues/17) · EV-02、EV-03 |
| FR-08、NFR-01 | [UC-08](../../models/sequence/uc-08.mmd) · RecoveryPoint、LifecycleOperation、SM-RESUME.Completed | 继续原工位，读回相同文件。VOLUMES 核对文件摘要，MEMORY 同时核对进程标记。[US-08](https://github.com/lilong555/agentcloud-course/issues/13) · EV-03、EV-13 |
| FR-03 | [UC-09](../../models/sequence/uc-09.mmd) · CapacityDemand、SM-RESUME.Waiting | 首次等待、恢复等待分别说明，保留请求身份。[US-09](https://github.com/lilong555/agentcloud-course/issues/14) · EV-14 |
| FR-07、NFR-07 | [UC-13](../../models/sequence/uc-13.mmd) · OperationReceipt、SM-TOOL.Unknown | 保留原操作和核对提示，写入准入关闭。[US-13](https://github.com/lilong555/agentcloud-course/issues/18) · EV-03 |

## 第 5 课八分钟讲解

**0～3 分钟，类的职责。** 展示三个类图视图，从用户、工位、会话讲到任务、工具和回执。用上面的 CRC 接力说明资源池、返回需求和恢复点如何协作。最后说明验证运行记录用量与清理结果。

**3～6 分钟，唤醒操作的一生。** 指着 SM-RESUME 依次走正常恢复、容量明确不足、身份冲突三条路线。追问断网时，切到 SM-TASK，说明浏览器重连后查询原任务。追问超时时，切到 SM-SUSPEND，指出已确认取消和待核对的不同终点。

**6～8 分钟，交互与证据。** 报出 UC-08，从用户请求讲到恢复确认。沿备选流进入 UC-09 或 UC-13。打开反向矩阵搜索 `CD-LIFECYCLE.RecoveryPoint`，定位 FR-08、US-08，再查 EV-13 的文件恢复记录。

## 评审签认

分析模型源文件已通过 [PR #37](https://github.com/lilong555/agentcloud-course/pull/37) 合入。评审对象为本规约、三类模型源文件和矩阵 v1。核验范围包括类职责与多重性、状态可达性及异常出口、17 张顺序图和需求双向追溯。[自查与邻组意见](MODEL_REVIEW.md) · [需求变更流程](CHANGE_CONTROL.md)

| 评审对象 | 教师意见与结论 | 签名、日期及依据 |
| --- | --- | --- |
| 需求分析规约 v1 | 待教师评审 | [Issue #38](https://github.com/lilong555/agentcloud-course/issues/38) 或纸质评审页 1 签字件 |
