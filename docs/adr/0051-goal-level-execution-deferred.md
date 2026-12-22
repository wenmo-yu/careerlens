# 0051. B3b 目标级执行系统：设计冻结，保持 deferred

- 状态：Accepted（设计决策冻结；B3b 不实现、不纳入产品范围）
- 日期：2026-12-22
- 关联：[ADR 0048](0048-final-gap-closure.md)、[ADR 0041](0041-goal-plan-storage-off-by-default.md)、[ADR 0035](0035-goal-level-aggregation.md)、[ADR 0044](0044-goal-plan-redaction-on-evidence-delete.md)

## 背景

规范 B3b 描述「独立 `action_id`、目标级执行记录、实际工时绑定」：把预算快照升级为可执行的目标级任务，累计真实工时，并绑定学习目标。ADR 0048 已明确 B3b 为**可选正式业务增量、需先确认产品范围**，本轮不做。本 ADR 冻结"若将来要做，边界应如何划"，避免后续实现时把已有事实系统复制成第二套。

当前工作台已有的事实来源（不得被 B3b 复制或覆盖）：

| 事实 | 唯一来源 | 说明 |
| --- | --- | --- |
| 学习进度与实际工时 | `LearningProgress`（`actual_hours`） | 用户确认的学习记录，按技能/任务累计 |
| 目标预算快照 | `CareerGoalPlan`（迁移 `f2b3c4d5e6f7`，默认关闭） | 只读快照，`kind=goal_budget_snapshot`、`executable=false` |
| 目标本身 | `CareerGoal` | 工作区归属、级联删除 |
| 岗位要求与匹配 | `JobAnalysis` / `matches` | 确定性评分，不因快照变化重算 |

## 决策 1：B3b 仍是 deferred，不写入产品范围

保持 ADR 0048 结论。当前不新增表、不改 API、不改开关默认值、不写前端入口。理由：

1. 预算快照的 user value 尚未确认（G1 用户价值、W12 效果证据未取得，见 ADR 0041）。
2. 目标级执行若实现，会同时触碰进度、工时、计划归属三套已有语义，风险高于只读预览。
3. 项目范围决定：M0–M9 已完成，后续不主动新增代码模块。

## 决策 2：若将来实施，执行记录必须是独立实体，不复用 `LearningProgress.plan_id`

- 新建 `career_goal_actions`（或等价实体），键为 `user_id + goal_id + action_id`；`action_id` 稳定，重试同键返回原记录。
- 执行记录只引用 `CareerGoalPlan.version` 与快照里的 `source_analysis_ids`，**不把 `LearningProgress.plan_id` 改成指向它**——该字段仍指向 `JobAnalysis`（ADR 0041 决策 3）。
- 实际工时以 `LearningProgress.actual_hours` 为唯一事实来源；执行记录只做**引用与投影**，不复制第二份工时数字。需要汇总时读取进度表并标注读取时的 revision。
- `action_id` 与 `CareerGoalPlan.version` 一起进入乐观并发校验；旧 revision 的写入返回冲突，不静默覆盖。

## 决策 3：不做成第二套画像/进度事实系统

明确不采用的做法及原因：

| 不采用 | 原因 |
| --- | --- |
| 执行记录写画像、写 Evidence、宣称掌握能力 | 与 ADR 0036 一致：自述与执行不是已证实能力，需走既有确认流程 |
| 复制 `matches` / `learning_path` 进执行记录 | 快照已保存来源 ID；复制会导致两处真值，删除传播与新鲜度判定会分叉 |
| 用 JD 文本相似自动归属执行任务 | 与 ADR 0035 教训相同：文本相等不是稳定关联 |
| 把 `goal_budget_snapshot.executable=false` 改成 true 而不加确认 | 快照是只读预览，升级为可执行必须经过用户确认与目标 revision 校验 |
| 执行记录独立累计工时，不回读 `LearningProgress` | 会造成工时双写，进度表与执行表不一致 |

## 决策 4：启用前置条件（全部满足才重新评估 deferred）

1. G1 用户价值确认：真实使用者确认"目标级执行"是被需要的功能，而非只读预览足够。
2. W12 效果证据：有可复现的对照，证明执行记录带来的价值大于维护两套语义的成本。
3. 双数据库迁移演练：PostgreSQL 与 SQLite 的升级、备份与恢复都通过（ADR 0041 当前缺 PostgreSQL 权限）。
4. 隐私与删除传播：执行记录纳入 `career_goal_plans` 同级的导出/删除登记，单条 Evidence 删除时按 ADR 0044 传播。
5. 真人试学：确认目标级执行的操作路径可被独立理解，不与 `LearningProgress` 混淆。

## 兼容与回滚

本 ADR 不产生代码变更，无需回滚。若将来实施 B3b，新增字段与实体必须是 additive：旧快照、旧进度、旧报告继续可读；`goal_plan_storage_enabled` 与 `requirement_review_enabled` 仍默认关闭，不因 B3b 实施而自动开启。

## 验证

本 ADR 为设计冻结，无运行时验证。相关现有测试继续作为"不得破坏"的基线：`test_goal_plan_storage.py`、`test_goal_overview.py`、`test_review.py`（bridge 教学案例 10 项）与教程质量门禁。
