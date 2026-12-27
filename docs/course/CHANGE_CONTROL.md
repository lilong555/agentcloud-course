# 需求变更流程

需求从 Issue 提出，经影响分析和 PR 评审进入 SRS 基线。`requirements.json` 保存故事身份、验收、负责人、来源和 Issue；SRS、用例与追溯矩阵共同描述需求合同。

当前个人项目由 [@lilong555](TEAM.md) 负责。游戏工位的范围和验收按 [CR-01](https://github.com/lilong555/agentcloud-course/issues/40)、[CR-02](https://github.com/lilong555/agentcloud-course/issues/41) 跟踪。[工程验收](REVIEW.md#游戏工位--技术核对)记录实现和测试，技术交付的关闭依据是关联 PR、通过的检查与可运行版本。[课程评审](https://github.com/lilong555/agentcloud-course/issues/51)另行登记评审人、日期、意见和结论，正式需求版本以课堂确认结果为准。

1. 使用仓库的“需求变更”模板创建 Issue，填写用户场景、当前需求 ID、目标行为、依据与 Given/When/Then。
2. 指定负责人，分析对用例、状态、接口、数据、测试、工期和资源预算的影响；新增需求分配后续稳定编号。
3. 在独立分支同步 SRS、故事目录、用例、追溯矩阵与验收目标。更新原故事时保留其身份及关联 Issue；删除需求保留历史和理由。
4. 提交关联变更 Issue 的 PR，填写需求影响、验证结果及 AI 辅助范围。个人项目记录 PR 自查、测试和自动检查结果，标明 AI 的参与方式。课程评审人另行核对可测试性、完整性和一致性，意见与结论见[评审单](REVIEW.md#课程评审)。
5. PR 合并后更新需求版本和发布记录，归档可定位的源码、检查与验收材料。

## 验证入口

```bash
python3 scripts/course_requirements.py render
python3 scripts/course_requirements.py check
git diff --check
```

`render` 从故事目录生成[故事清单](USER_STORIES.md)与[追溯矩阵](TRACEABILITY.md)。`check` 检查故事数量、负责人、验收、证据、需求及用例引用和生成材料一致性。[完整仓库核验](README.md#逐条核对故事)还检查实际提交、测试行和 GitHub Issue。代码行为变化按范围运行测试，Course CI 执行构建、集成和浏览器检查。

## 版本与发布

`v1.0` 对应首个 SRS 需求基线。产品实现状态由故事 Issue 和验收记录维护，需求变更与实现进度分别记录。后续补充和语义变化按评审结果发布新的需求版本，Release 指向明确提交，并保留变更 Issue、PR 与验证入口。

发布记录见 [SRS 变更记录](SRS_CHANGELOG.md)，评审依据见[评审记录](REVIEW.md)。
