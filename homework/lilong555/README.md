# 软件工程平时作业 · 萤火果园

[@lilong555](https://github.com/lilong555)　·　[个人需求分析总结](个人需求分析总结.md)　·　[任务书](brief.md)　·　[网页版贪吃蛇](example/index.html)　·　[模型记录](records/qwen.json)　·　[Harness 验收](records/harness.json)

**语法检查通过了，游戏怎么还会提前结束？** 让 Qwen 写一款游戏，再把键盘和触屏操作交给独立浏览器。第 10 个检查点能区分两份稿子。一个移动周期内先按上再按下，第一份稿子提前结束，交付稿还能继续走一步。

![萤火果园的键盘与触屏操作界面](records/orchard.webp)

下载后保留 `example/` 内的四个文件，直接在浏览器打开 `index.html`。回车开始，方向键转弯，空格暂停。手机使用下方方向按钮。每颗金橘得 1 分，撞墙或撞到自己结束，重开清零。

## 四个 Agent 练习

| 练习 | 关键动作 | 2026-12-27 实测 |
| --- | --- | --- |
| 1 · [模型调用](model_call.py) | 发送重开测试问题，读取 Responses 文本和用量 | 收到检查分数、角色位置和新一局能否开始的回答 |
| 2 · [原生函数调用](function_calling.py) | 模型提交 `score` 参数，Python 计算后按 `call_id` 回填，复核模型回答 | 7 颗 × 12 分，工具和模型均答 84 |
| 3 · [计算器 Agent](calculator_agent.py) | 用正则识别 `<tool>` 和 `<final_result>`，把结果包进 `<tool_output>`。每轮输出完整对话，默认上限 6 轮 | 先算 6 × 7 得 42，再加 8 得 50，第 3 轮提交 50 |
| 4 · [编程助手](simple_claude_agent.py) | 系统提示给出操作系统、工作目录、工具和初始文件。每轮记录动作、对象与观察，回执进入下一轮输入 | 读取任务书，分三次写入 HTML、CSS 和 JS，人工确认后检查语法。共 5 次工具调用，退出码 0 |

练习 2 的函数由 API 返回结构化参数。练习 3 使用文本协议。离线单元测试还用预设响应走相同的计算循环，覆盖除零后改正、格式错误、最终值核对和轮数上限。[运行记录](records/qwen.json)可逐轮查看模型输入与工具结果，编程助手保存文件字节数和摘要。

## Harness 四关

| 关卡 | 实现 | 可以观察什么 |
| --- | --- | --- |
| Cordis 插件 | [OrchardService](harness/plugins.mjs) 读取两份浏览器记录，按固定规则判定 | 可独立挂载，样本限于 `initial` 和 `final`。卸载后服务从上下文移除 |
| Harness 插件 | [audit](harness/plugins.mjs) 把验收规则注入系统提示，订阅 `tools/result` | 将“工具报错”与“游戏没通过”分别记录。卸载后停止记账 |
| 自定义工具 | [check_round](harness/plugins.mjs) 通过官方 `defineTool` 注册，使用 `ToolRuntime.execute` 执行 | 模型只传版本名，错误输入由参数校验拦截。工具随插件卸载 |
| 实践项目 | [验收助手](harness/index.mjs) 对照[浏览器动作](tests/play.mjs)与[验收规则](harness/rules.mjs) | Qwen 调用两次工具并解释结果。程序依据工具回执给出结论 |

**一分钟路演**　先按回车，等第 3 步吃到第一颗金橘。按空格暂停，再按一次继续，让蛇撞墙后重开。接着展示 [Qwen 生成稿](https://github.com/lilong555/agentcloud-course/tree/e0b6de40b33b0a1d741ebeb729f3cf2021844c31/homework/lilong555/example)的语法检查和 [第 10 步](records/initial.json)，执行 `npm run check` 比较两个版本。蛇头从第 10 行向上移动 10 格，刚好落在第 0 行，下一步才会撞墙。初稿用第二次按键覆盖了第一次，实际朝下走，第 10 步就出界。[交付稿](example/game.js)每个周期只采用第一次有效转向。两局和触屏操作合计 [16 项通过](records/final.json)。

## 运行

在 `cannlab` 的本目录运行，环境为 Python 3.11+、Node.js 22.22+、npm。模型固定为本机回环地址 `127.0.0.1:18440/v1/responses` 上部署的 `Qwen4-35B-A3B`。Python 使用标准库。依赖版本见[锁文件](package-lock.json)。

```bash
python3 model_call.py
python3 function_calling.py
python3 calculator_agent.py
python3 simple_claude_agent.py
npm ci --ignore-scripts --no-audit --no-fund
npm run live
```

编程助手为每次执行建立新的 `workspace/game-*`。`read_file` 读取任务书和当前网页文件，`write_to_file` 原子保存文本，`run_terminal_command` 只接受 `node --check 文件名.js`。终端逐次输入 `yes` 才会把指定文件内容送入 Node 做语法检查。拒绝或缺少交互终端时保留文件并跳过命令。可用 `--brief` 指定另一份采用相同三文件结构的任务书，位置参数传入创作要求。

已安装依赖后，以下三条命令均可离线运行。`npm run check` 使用两份已保存的观察，`npm run live` 额外发起真实的模型请求。

```bash
python3 -B -m unittest discover -s tests -v
npm test
npm run check
```

在支持 Chromium 沙箱的远端非特权浏览器环境，首次执行 `npm ci --ignore-scripts` 和 `npx playwright install --only-shell chromium`，并按 Playwright 要求安装系统依赖。`npm run play` 实际加载当前游戏，核对键盘与触屏、文件摘要和已保存观察。复测指定目录可执行 `node tests/play.mjs workspace/game-实际目录名 本次观察.json`。浏览器仅加载该目录里的网页资源，固定时钟与下一颗果实的位置。CI 复用课程项目的隔离浏览器镜像，断开容器网络，单独验收练习。

## AI 使用与验收依据

负责人确定产品场景、模型来源，并确认本次语法检查。Qwen 生成首稿，Codex 辅助实现练习、测试、修正转向和画面布局，绘制像素果园。首稿的文件写入摘要与首次浏览器加载的文件逐一匹配。最终版增加背景图，在 1366 × 768 与 390 × 844 下均可同屏操作。自动测试包含 [8 项 Python 用例](tests/test_agents.py)和 [4 项插件与证据用例](tests/harness.test.mjs)。浏览器 16 个观察点单独计数。

课程依据为[9 月 22 日课堂练习](https://look.tongji.edu.cn/livingroom?course_id=97306&sub_id=1937795&tenant_code=222)、[12 月 11 日个人总结](https://look.tongji.edu.cn/livingroom?course_id=97315&sub_id=1937975&tenant_code=222)和[12 月 17 日实践预告](https://look.tongji.edu.cn/livingroom?course_id=97306&sub_id=1985222&tenant_code=222)。[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 提供插件和工具机制，推理统一由 cannlab 的 Qwen 完成。
