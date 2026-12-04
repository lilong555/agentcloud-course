# 第 12 周 · 项目分析建模交付

**本课交付为 AgentCloud 的完整分析模型：3 个类图视图、4 张对象状态图、17 张逐用例顺序图，以及需求、用例、模型元素的双向追溯。** 需求依据为已发布的 SRS v1.0；图源统一存放在仓库根目录 `models/`。

[模型目录与图源](../../models/README.md) · [模型说明](MODELING.md) · [六分钟讲解稿](WEEK12_BRIEFING.md) · [模型评审记录](MODEL_REVIEW.md) · [追溯矩阵](TRACEABILITY.md)

交付任务：[Issue #36](https://github.com/lilong555/agentcloud-course/issues/36)。

## 教师检查入口

| 检查点 | 交付入口 | 检查方法 |
| --- | --- | --- |
| SRS v1.0 Release 与变更记录 | [正式 Release](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0) · [变更记录](SRS_CHANGELOG.md) | 核对发布标签、SRS PDF 与基线范围 |
| 初版追溯与需求变更通道 | [追溯矩阵](TRACEABILITY.md) · [变更流程](CHANGE_CONTROL.md) · [Issue 模板](../../.github/ISSUE_TEMPLATE/requirement_change.yml) | 需求 ID、用例及故事 Issue 可定位；变更经 Issue 与 PR |
| 类图覆盖核心用例 | [3 个类图视图](../../models/views/classes.md) · [19 个类的职责](MODELING.md#类图与职责) | 逐一查找 17 个用例涉及的对象、属性、职责及关联多重性 |
| 状态图包含异常路径 | [4 张状态图](../../models/views/states.md) | 检查初态、终态、守卫、超时、容量不足、执行中断和未知结果 |
| 顺序图与用例一一对应 | [SD-UC-01～17](../../models/views/sequences.md) | 每张图报出 UC 编号，核对请求、返回与主备选流 |
| 需求 ↔ 用例 ↔ 模型元素 | [双向追溯矩阵](TRACEABILITY.md) · [映射源](../../models/catalog.json) | 从任一需求定位顺序图，再定位类与关键状态 |
| 模型源文件经 PR 交付 | [models/](../../models/) · [本课 PR 筛选](https://github.com/lilong555/agentcloud-course/pulls?q=is%3Apr+head%3Adocs%2Fweek12-analysis-models) | 查看图源、CI、成员审批与合并状态 |
| 自查与组间互查 | [模型评审](MODEL_REVIEW.md) | 自查有依据，邻组意见按课堂真实记录填写 |

## 课堂投屏顺序

六分钟讲解依次展示：产品场景与需求基线、工位与任务类图、调度与恢复类图、存档唤醒状态图、UC-08 与 UC-13 顺序图、追溯矩阵。随后用四分钟由邻组检查用例覆盖、异常迁移和顺序图编号，并记录具体元素与建议。

课前可按[模型目录](../../models/README.md#生成与核验)生成离线投屏文件。`index.html` 和全部 SVG 保存在 `artifacts/course-models/`，支持离线打开、跳转目录和查看原尺寸；GitHub 阅读页同步保存 Mermaid 图源。

## 自动核验

```bash
python3 scripts/course_models.py check
python3 scripts/course_requirements.py check --published
node scripts/render_course_models.mjs
git diff --check
```

前两项检查图源索引、元素引用、全部用例覆盖、状态可达性和生成材料一致性。第三项使用固定版本 Mermaid 渲染 24 张图，保存图源摘要、SVG 尺寸和离线阅读页。Course CI 持续执行模型检查与仓库既有验证，原始运行记录保存在 PR 检查和工作流附件中。

## 下次课讲解准备

讲解者依据[逐段讲稿](WEEK12_BRIEFING.md)走完六分钟；组员按[互查三问](MODEL_REVIEW.md#课堂互查单)准备追问；记录员登记邻组身份、原始意见、模型元素和后续 Issue / PR。课程教师与邻组实际评价由现场记录补齐，模型合并状态以 GitHub 为准。
