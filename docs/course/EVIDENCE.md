# 需求证据索引

本表区分用户需求假设、已有技术资料和课程验收目标。访谈、问卷和试用按真实采集记录补充，当前用户场景来自产品定位与已有调研计划。故事 Issue 使用本表编号关联依据。

| 编号 | 资料与定位 | 证据性质 | 支撑内容 |
| --- | --- | --- | --- |
| EV-01 | [需求报告：用户场景与待验证假设](RESEARCH_REPORT.md#用户场景与待验证假设) | 需求假设，待用户调研验证 | 多工位、继续任务、等待与预算需求 |
| EV-02 | [服务 API](../API.md#接口)及[持久语义](../API.md#持久语义) | 已有接口与协议 | 会话、工具、请求、状态、身份与回执 |
| EV-03 | [架构：安全点与恢复](../ARCHITECTURE.md#安全点与恢复)及[故障处理](../ARCHITECTURE.md#故障处理) | 已有设计与源码依据 | 工作现场连续性、安全点、未知结果与租户身份 |
| EV-04 | [自主生命周期调度](../SCHEDULING.md) | 已有调度协议 | 等待窗口、成本决策、挂起和返回需求 |
| EV-05 | [v2 决策、同机对照与联合验收](../V2_EVALUATION.md) | 已有算法和实验协议 | 条件成本、两秒期限、配对实验与联合指标 |
| EV-06 | [原项目技术说明](../../README.upstream.md)及[架构：实测拓扑](../ARCHITECTURE.md#实测拓扑) | 原项目历史实验 | MEMORY、64 Agent / 4 槽位、16× 会话复用 |
| EV-07 | [快照与存储成本](../STORAGE_COSTS.md#指标口径) | 已有指标口径与缺测记录 | GB·s、快照、恢复与费用估算依据 |
| EV-08 | [正式留出结果](../V2_EVALUATION.md#正式留出结果) | 原项目历史结果 | 50/50 trial、14,400/14,400 请求；策略与基线取舍 |
| EV-09 | [Course CI](../../.github/workflows/course.yml)、[演示脚本](../../scripts/demo.py)与[版本锁](../evidence/upstream-lock.json) | 工程交付依据 | 自动检查、VOLUMES 演示、运行来源与锁定依赖 |
| EV-10 | [调研与工作台试用计划](RESEARCH_PLAN.md#原型与工作台试用) | 计划目标，待实际测量 | 个人任务闭环、等待容忍度和试用标准 |
| EV-11 | [认证入口](../../internal/control/http.go)、[持久化](../../internal/control/persistence.go)与[工作区](../../internal/control/local.go) | 已有源码依据 | 租户身份、readiness、重启与路径访问约束 |
| EV-12 | 《第03课-教师与学生的对话》，第 1～3 页 | 本课任务来源，用户提供 PDF | 20 条故事、GWT、负责人、用例、SRS、追溯、变更与分析建模 |
| EV-13 | [工作台运行与验收](WORKBENCH.md)、[浏览器验收报告](../evidence/workbench-browser.json) | 当前实现与自动化验收 | 持续 Web 服务、后台任务、成果直达、文件核对、草稿保留、VOLUMES 恢复、刷新与重启 |
| EV-14 | [共享槽位报告](../evidence/workbench-shared.json)、[配额与队列实现](../../internal/control/execution_slots.go)、[容量回归](../../internal/control/execution_slots_test.go) | 当前实现与自动化验收 | 三项并发任务 / 两执行槽位、预设回复前让位、第三任务准入、恢复与文件测试、FIFO、重启续排、槽位看板 |
| EV-15 | [资源浏览器报告](../evidence/workbench-resources.json)、[资源设计](RESOURCE_EXECUTION.md)与[队列生命周期测试](../../internal/control/resources_test.go) | 当前实现与自动化验收 | 真实样例数据处理、RSS 采样、排队、取消与正常重启；收益另按实际负载测量 |

| EV-16 | [内核与 Harness 报告](../evidence/resource-acceptance.json)、[Harness 浏览器报告](../evidence/workbench-harness.json)、[接入设计](SUPERAGENT.md) | 当前实现与自动验收 | 内存/进程数限额、OOM、取消、后代与崩溃清理、官方工具管线、共用目录、持久回执、桌面/手机展示 |

EV-14 的离线演练每轮等待六秒并返回预设工具调用；文件读写、测试、调度、回执和恢复实际执行，原始报告含 `model_wait_handoff` 事件、模板、槽位峰值和源码摘要。

EV-12 文件作者为户现锋，共三页；文件 SHA-256 为 `d2e68dc7e629f636c44b21ed6d5b8b387c325daac9897420ede07c128c744d58`。课程 PDF 的本地来源由提交人保管。

[GLM-4 三任务记录](../evidence/course-glm4.json)与[离线回放](deliverables/AgentCloud-replay.html)对应 FR-02、FR-03、FR-05～08。事件 91 用工具编号关联日志工位的首轮失败记录，事件 116 记录分页生成返回。三项独立复测合计 9/9 通过，刷新后读回的三份源码可按摘要核对。

原项目资料按各自冻结源码与运行环境引用。真实 MEMORY 与 Dynamo CPU Mocker 的系统负载数据用于解释容量与调度，用户试用记录实际参与人数、任务和结果。性能、安全、可用性指标在 [SRS](SRS.md) 中作为课程验收目标登记。
