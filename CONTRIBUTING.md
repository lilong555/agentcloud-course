# 课程协作规范

需求、调研、实现和缺陷通过 Issue 追踪。每个任务写清用户场景、交付物、负责人和验收条件，并关联[故事、需求和用例](docs/course/SRS_v1.1.md#新增故事与验收)及[验收里程碑](docs/course/PROJECT.md)。

需求基线见 [SRS](docs/course/SRS.md)，故事与用例对应见[追溯矩阵](docs/course/TRACEABILITY.md)。新故事使用“用户故事”模板，需求变更使用“需求变更”模板；影响分析、同步范围和发布约定见[需求变更流程](docs/course/CHANGE_CONTROL.md)。

## 开发与评审

```bash
git switch main
git pull --ff-only
git switch -c feat/arcade-play-preview
# 完成对应任务并验证
git add <相关文件>
git commit -m "feat: 支持从创作台打开大厅版"
git push -u origin feat/arcade-play-preview
```

分支可使用 `feat/`、`fix/`、`docs/`、`test/` 前缀。PR 关联 Issue，说明交付行为、验收结果和 AI 辅助范围；保持一次 PR 聚焦一个可评审任务。

`main` 通过 PR 接收贡献，必需审批人数为 0。分支与主线同步、`course-check` 通过且评审讨论解决后，项目负责人可自行合并。独立 Agent 的技术审查结论记录在 PR 中。主分支保留强制推送和删除保护。

## 运行与验证

游戏工位按[部署指南](arcade/README.md)配置演示通道，从仓库根目录运行。构建、单元、集成和 Worker 测试在 `cannlab` 执行，页面与独立试玩按[测试计划](docs/course/TESTING.md)验证。

```bash
python3 scripts/arcade.py open
python3 scripts/arcade.py check --brief
python3 scripts/arcade.py validate
```

首次运行 `open` 后保持通道，用另一个终端执行检查。修改模型源文件时按[模型目录](models/README.md#生成与核验)同步阅读页。

### SRS v1.0 原型

首次准备环境时执行下列命令。

```bash
make bootstrap
python3 scripts/upstream.py --fetch substrate
```

提交代码前执行适合该任务的验证。基础检查入口为 `make check`，协议演示入口为 `make demo`；个人工作台通过 `make workbench` 启动，浏览器验收通过 `node scripts/workbench_browser.mjs` 和 `node scripts/workbench_browser.mjs --shared` 执行。PR 的 Course CI 执行基础检查、协议演示和浏览器验收并上传验证记录。PostgreSQL 相关用例在 CI 的数据库服务上执行。

纯文档提交核对来源、链接、命令和需求编号。测试结果按实际执行范围记录，涉及真实沙箱、模型或 GPU 的结论附对应环境和原始结果。

## AI 使用与来源

AI 使用记录包括工具名称、辅助任务、采用的内容和核验方法，汇总见 [AI 使用记录](docs/course/AI_USAGE.md)。访谈与问卷保存真实采集记录，引用资料附来源。

复用源码保留许可证和署名。课程功能使用本仓库 Issue、PR 和验收记录追踪，已有实现与实验的来源见 [README](README.md#源码与来源)。
