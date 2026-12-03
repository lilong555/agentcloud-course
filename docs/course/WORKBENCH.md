# 个人工作台运行与验收

AgentCloud 工作台提供独立工位、后台 Python 修复任务、工具输出、文件浏览与编辑、休眠存档和唤醒入口。任务结果保存在协调器日志中，浏览器刷新后查询原记录。桌面与手机使用同一套界面。

![个人工作台](diagrams/workbench-desktop.png)

## 启动与数据

Linux / WSL2 使用项目既有 Go 工具链与锁定的 Substrate 源码。首次准备：

```bash
make bootstrap
python3 scripts/upstream.py --fetch substrate
make workbench
```

已有开发环境直接运行 `make workbench`。浏览器打开 <http://localhost:8090>，输入启动终端显示的访问口令。构建后的静态资源嵌入 Go 二进制，运行入口由同一服务提供。

默认数据目录为 `artifacts/workbench/`，包含访问口令、持久日志、工作区和文件快照。`Ctrl+C` 停止服务，再次执行相同命令保留已有工位、文件和已确认结果。服务重启后重新登录；执行中任务显示“执行已中断”及原步骤，结果未知的工具按既有协议进入核对流程。

```bash
make workbench WORKBENCH_ARGS="--port 8091 --data-dir artifacts/classroom"
```

指定新的数据目录可以准备独立课堂环境。结束演示时停止对应服务；清理前确认并备份需要保留的目录。复现验证脚本使用独立临时目录，在结束时关闭服务、浏览器并清理测试数据。

启动器绑定本机回环地址，采用可信单机运行方式，shell 使用当前操作系统账号的权限。多人云端试用采用隔离的 Substrate 环境、HTTPS 入口及按租户分配的访问凭据，部署约定见[Substrate 说明](../../deploy/substrate/README.md)。

## 五分钟演示

1. 创建“Python 作业调试”“实验数据整理”“论文笔记”三个工位，展示独立任务与文件归属。
2. 在调试工位点击“开始任务”。固定修复示例会写入存在缺陷的平均值函数与三项测试，实际运行失败测试、保存修复代码，再运行原始验收测试。
3. 展开“运行原始测试”和“独立验证最终测试”，对比 `FAILED` 与 `OK`；刷新目录，进入 `tasks/任务目录/solution.py` 查看代码。
4. 创建 `notes.md`，保存一段带个人标记的文字。点击“休眠存档”，再点击“唤醒并继续”，重新读取原文件并核对内容。
5. 刷新页面，展示保留的任务记录。停止并重启服务，重新登录后查看已有工位与已完成任务。

固定修复示例的修复内容由演示程序预设；文件读写、Python 测试、持久回执和 VOLUMES 恢复均实际执行。页面持续显示执行来源和存档类型。

## 模型接入

真实模型任务使用兼容 OpenAI 工具调用的服务。启动前设置 `AGENTCLOUD_MODEL_URL`、`AGENTCLOUD_WORKBENCH_MODEL`，通过服务端环境配置 `AGENTCLOUD_MODEL_API_KEY`。示例配置中的值替换为实际服务：

```bash
export AGENTCLOUD_MODEL_URL='https://your-model-service.example/v1'
export AGENTCLOUD_WORKBENCH_MODEL='your-tool-capable-model'
read -rsp '模型密钥: ' AGENTCLOUD_MODEL_API_KEY
export AGENTCLOUD_MODEL_API_KEY
make workbench
```

页面选择“真实模型任务”后，模型获得示例项目路径与失败测试输出，使用 `read_file`、`write_file`、`shell` 自主检查和修复。最终验证先恢复原始测试，再执行真实测试命令。每个工位同时执行一项任务，每项任务最多 12 轮、10 分钟，单次工具最多 30 秒。

模型请求结果未知时，任务保留原请求身份并显示核对提示。已确认工具操作由持久回执追踪。浏览器会在发送创建、任务、文件和生命周期操作前记录操作身份，刷新后从服务器核对完成情况。

## 设计与生命周期

Web 工作台与协调器同源。访问口令通过登录接口换取 12 小时有效的 HttpOnly、SameSite=Strict 会话；模型密钥留在服务端。页面使用文本节点呈现任务输出与文件内容，写操作校验来源与 JSON 内容类型。

工位名称及 `WorkbenchTask` 随 `Session` 写入既有 JSON / PostgreSQL 日志。任务执行先持久登记，再由服务端后台工作循环执行，任务生命周期独立于浏览器连接。模型请求与工具操作继续采用协调器原有身份、epoch 和回执协议。具体类图、任务状态图和交互顺序见[分析模型](MODELING.md)。

文件列表通过 `file_list` 工具完成，在工作区约束内枚举目录，每次最多 512 项，隐藏运行时私有文件与符号链接。读取缺失文件返回已知的 `FILE_NOT_FOUND` 结果，工位继续保持可用。Local 与 Actor runtime 共用相同工具契约。

## 自动验收与追溯

```bash
make check
make demo
node scripts/workbench_browser.mjs
python3 scripts/course_requirements.py check --published
```

浏览器验收使用 Node 22+ 与 Chromium，无 npm 依赖；`CHROME_BIN` 可指定浏览器路径。输出保存在 `artifacts/workbench-browser/`，包括原始 JSON 报告及桌面、手机截图。Course CI 执行相同命令并上传产物。

| 需求 / 故事 | 实现入口 | 自动验证 |
| --- | --- | --- |
| FR-06；US-01 / US-02（#6 / #7） | 工位名称、独立卡片、持久会话 | 三个工位创建、刷新后定位原工位 |
| FR-07；US-03 / US-04 / US-11（#8 / #9 / #16） | 后台任务、执行步骤、原任务查询 | 真实 Python 失败与成功测试；受控模型服务验证工具调用与结果认领 |
| FR-08；US-05 / US-06 / US-08（#10 / #11 / #13） | 文件列表、编辑、休眠和唤醒 | 三次 VOLUMES 恢复后的源码 SHA-256；编辑保存；跨租户与路径访问检查 |
| NFR-01；US-12 / US-18（#17 / #23） | 稳定任务身份、持久工具回执 | 重放原任务保持原执行次数；模型失败保留身份并停止执行 |
| NFR-03 / NFR-04；US-20 / US-21（#25 / #26） | 启动入口、响应式界面、验收脚本 | 1440×900 与 390×844；可读文本至少 14px；浏览器异常检查 |
| NFR-06 / NFR-07；US-23 / US-24（#28 / #29） | 登录、来源校验、租户身份与重启处理 | 未登录拒绝、跨源拒绝、租户隔离；服务重启保留三个已完成任务；执行中任务保留中断记录 |

实际运行结果见[浏览器验收报告](../evidence/workbench-browser.json)与[基础检查](../evidence/local-contract.json)。自动化验收支撑上述具体场景；SRS 的完整数量、性能和故障指标按各自要求继续采集。

## 课程交付与后续验收

本实现关联现有故事 Issue，经功能分支、PR、Course CI 和成员评审进入主分支。SRS v1.0 保持需求基线；实现进度见[故事目录](USER_STORIES.md)和[追溯矩阵](TRACEABILITY.md)。发布产品版本时附构建提交、配置、验收报告与运行说明。

后续验收围绕三项交付展开：

- 将实际热槽位约束、自动休眠和恢复排队接入工作台，先验证三个工位共享两个槽位，再按设备预算复现更大规模。
- 在 Substrate MEMORY 环境核验进程连续性，完成同配置、同负载的 TTL / v2 资源与响应时间对照，并提供实际资源看板。
- 完成真实成员认领、至少五位目标用户试用和 SRS 性能、安全、重启数量指标，保存实际完成率与反馈。

高密度复用与成本感知调度继续使用[既有协议及实验口径](PROJECT.md#调度研究与实验证据)。真实模型端到端运行、MEMORY 进程连续性和用户试用各自归档现场记录。
