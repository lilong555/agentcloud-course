# AgentCloud · 分析模型

**ArcadeForge 游戏工位**　[用例、类图、状态与逐用例顺序图](arcade.md) · [系统架构与接口](arcade.md#系统架构) · [数据模型](arcade.md#数据模型) · [部署拓扑](arcade.md#部署图) · [12 份图源](arcade/)

## SRS v1.0 基线

**16 项需求，17 个用例，24 张分析图。** 本目录以 [SRS v1.0](../docs/course/SRS.md) 为需求基线，描述个人用户如何管理多个任务、共享执行资源、保存现场并查回结果。

[第 12 周交付](../docs/course/WEEK12.md) · [六分钟讲解稿](../docs/course/WEEK12_BRIEFING.md) · [需求追溯矩阵](../docs/course/TRACEABILITY.md) · [模型评审](../docs/course/MODEL_REVIEW.md)

## 从这里读图

| 视图 | 内容与数量 | 投屏入口 | 可编辑源文件 |
| --- | --- | --- | --- |
| 类图 | 3 个视图、19 个领域类；对象、职责、关联和多重性 | [工位与任务 / 调度与恢复 / 用量与验证](views/classes.md) | [class/](class/) |
| 状态图 | 4 张；任务、休眠、唤醒、工具操作尝试 | [状态与异常路径](views/states.md) | [state/](state/) |
| 顺序图 | 17 张；UC-01～UC-17 各一张 | [逐用例交互](views/sequences.md) | [sequence/](sequence/) |

课堂建议按 **CD-WORKSPACE → CD-LIFECYCLE → SM-SUSPEND → SM-RESUME → SD-UC-08 → SD-UC-13 → 追溯矩阵** 展示。资源与验证部分使用 CD-EVIDENCE 和 SD-UC-14～17 回答补充问题。

## 模型约定

类名使用名词，类内上半部分记录领域属性，下半部分记录业务职责。`+职责()` 表达分析操作；接口参数、数据库字段和具体算法由详细设计展开。三个类图中的同名类代表同一领域对象，完整属性与职责集中在首次定义处。

连线两端标出多重性，箭头表示模型阅读方向。工位与持久会话一一对应，一个会话可保存多个任务、请求、工具操作和恢复点。工位在同一时刻最多推进一个后台任务，历史记录数量由部署配额约束。回执属于一个工具操作或一个生命周期操作，两种归属互斥；工具通过准入后建立回执。当前恢复点从本会话保留的恢复材料中选取。

状态图的迁移标注采用 `事件 [守卫条件] / 动作`。方括号表示条件，斜线后表示动作。每张图都有一个初态入口和明确终态；终态表示这一次执行或自动操作的结束，原任务、未决回执和文件继续保存。UC-13 记录核对依据及允许动作，人工处置遵循确认后的流程。

顺序图中实线箭头表示请求，虚线箭头表示返回或进度通知。状态与回执记录由业务协调对象调用。`alt` 描述互斥分支，`opt` 描述可选交互；跨用例调用在图中标明对应 UC 编号。

## 生成与核验

`.mmd` 是图形编辑源。[catalog.json](catalog.json) 保存 v1.0 模型编号、用例与元素引用。游戏工位的领域类与用例对应关系见 [v1.1 故事表](../docs/course/SRS_v1.1.md#新增故事与验收)。渲染脚本同步两组模型的图源和阅读页。

```bash
python3 scripts/course_models.py render
python3 scripts/course_requirements.py render
python3 scripts/course_models.py check
python3 scripts/course_requirements.py check --published
```

检查覆盖模型编号、文件索引、类与用例的关联、顺序图的一一对应、元素存在性、状态可达性和终态路径，以及生成阅读页与源文件的一致性。图形语法由 Mermaid 实际渲染验证。

需要离线投屏时，在仓库根目录准备 Node 22+ 和 Chromium，并执行：

```bash
mkdir -p artifacts/course-models
curl -fSL --retry 1 --connect-timeout 15 --max-time 90 \
  https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.min.js \
  -o artifacts/course-models/mermaid-11.12.2.min.js
node scripts/render_course_models.mjs
node scripts/render_course_models.mjs --arcade
```

脚本核对 Mermaid 固定 SHA-256。基线的 24 张图位于 `artifacts/course-models/index.html`，游戏工位的 12 张图位于 `artifacts/course-models/arcade/index.html`。两组分别保存独立 SVG 和 `render-report.json`。双击 HTML 即可离线展示，点击“打开完整图”查看原尺寸。可用 `CHROME_BIN` 指定浏览器，`MERMAID_BUNDLE` 指定已有的 Mermaid 文件。

## 阅读范围

模型覆盖 SRS v1.0 的完整验收目标。工作台演示、MEMORY 环境验证、费用采样与用户试用的交付状态见[证据索引](../docs/course/EVIDENCE.md)和各用户故事 Issue。模型评审使用文字需求与图之间的对应关系，实际能力验收使用相应运行证据。
