# SRS 变更记录

## v1.1 评审稿 · 游戏工位

### 2026-12-27 · 验收条件与追溯

| 申请或问题 | 影响与取舍 | 评审、实现及关闭依据 |
| --- | --- | --- |
| [#64](https://github.com/lilong555/agentcloud-course/issues/64) 通用的选玩与创作流程 | US-26、US-27、US-29、US-30。通过玩家正常操作和真实任务展示作品，保留单局结果与分享 | [PR #65](https://github.com/lilong555/agentcloud-course/pull/65) · [CI](https://github.com/lilong555/agentcloud-course/actions/runs/52008710909) |
| [#66](https://github.com/lilong555/agentcloud-course/issues/66) 返回和页面切换 | US-26、US-27。浏览位置、筛选和原卡片焦点纳入返回验收 | [PR #67](https://github.com/lilong555/agentcloud-course/pull/67) · [页面回归](TESTING.md#大厅与创作台验收) |
| [#72](https://github.com/lilong555/agentcloud-course/issues/72) 改编与调参 | [US-25 至 US-30](SRS_v1.1.md#从试玩到授权改编)。授权面向指定公开版本，原作和副本分别管理私有内容与发布权 | [PR #73](https://github.com/lilong555/agentcloud-course/pull/73) · [CI](https://github.com/lilong555/agentcloud-course/actions/runs/52072527116) · [双账号验收](TESTING.md#授权改编与边玩边调) |
| [#74](https://github.com/lilong555/agentcloud-course/issues/74) 信标错序计分 | [FR-13、FR-14](SRS_v1.1.md#逐个激活的验收规则)。明确有序、自由和换位三种操作的判断条件 | [PR #75](https://github.com/lilong555/agentcloud-course/pull/75) · [CI](https://github.com/lilong555/agentcloud-course/actions/runs/52075030402) · [复测记录](../evidence/arcade-acceptance.json#L184-L237) |

[技术核对](REVIEW.md#设计核对单)包括输入、计分、权限与重启。软件发布见 [v1.4.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.4.0)。需求版本按[课程评审记录](https://github.com/lilong555/agentcloud-course/issues/51)管理。

### 2026-12-26 · 产品范围与部署

[CR-01](https://github.com/lilong555/agentcloud-course/issues/40) 定义游戏工位、大厅与多 Agent 创作，新增 US-25 至 US-30、FR-10 至 FR-15 和 UC-18 至 UC-23。[CR-02](https://github.com/lilong555/agentcloud-course/issues/41) 定义部署与验收，新增 NFR-08 至 NFR-11。[逐项影响](SRS_v1.1.md#基线故事逐项影响)覆盖全部 24 条原故事。

软件交付见 [PR #53](https://github.com/lilong555/agentcloud-course/pull/53) 与 [ArcadeForge v1.1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.1.0)。需求评审结论由 [#51](https://github.com/lilong555/agentcloud-course/issues/51) 登记，当前正式需求基线为 [SRS v1.0](https://github.com/lilong555/agentcloud-course/releases/tag/v1.0)。

## v1.0 · 2026-11-27

AgentCloud 个人 AI 云端工作台的首个需求基线，包含九项功能需求、七项非功能需求、24 条用户故事和 17 个用例。

功能范围为多工位、任务提交、工具结果、文件操作、智能休眠与恢复、容量等待、资源看板和受控策略对照；费用估算作为 P1 增强项。质量要求覆盖一致性、联合评价、可复现、易用性、性能、安全及可用性。

基线同时提供主备选场景、需求与用例追溯、证据索引、需求变更模板、评审记录和下次课分析模型草稿。已有后端能力与课程实现目标在故事 Issue 标记，历史数据保留来源和运行条件。

评审依据见 [REVIEW.md](REVIEW.md)。后续变更按[需求变更流程](CHANGE_CONTROL.md)关联 Issue、PR 与新版本记录。
