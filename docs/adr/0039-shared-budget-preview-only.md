# ADR 0039：统一预算预览与正式计划存储边界

- 状态：Accepted
- 日期：2026-12-15
- 关联：[ADR 0035](0035-goal-level-aggregation.md)、[`docs/job-matching-and-planning.md`](../job-matching-and-planning.md)

## 背景与边界

跨岗位学习建议分为两层：**默认**只做学习建议与**一个共同预算**的预览；正式目标计划存储另行评估。后者必须先定义独立 `goal_id + version`、任务稳定 ID、来源快照、预览 digest、删除与跨计划结果关联，并做双数据库迁移、导出/删除与旧 API 兼容；不能直接把 `LearningProgress.plan_id == JobAnalysis.id` 改成 `goal_id`。

默认范围不新建任何目标计划表，也不改 `LearningProgress`、`LearningScheduleVersion`、原分析计划或历史报告。

## 决策

1. `GoalOverview` 增加只读 `budget_preview`。来源能力来自目标级聚合的 `actions`，工时从**这些 action 的来源分析**已有的 `learning_path[].estimated_hours` 取得；按规范名归并，同一技能跨多个岗位只取一次估算（取最小值），不重复计工时。
2. 排周复用现有 `learning_schedule.schedule_stages()`（`sequential-weeks-v1`）与目标的唯一 `weekly_hours`。这是共同预算，不是每个 JD 各分一份；估算缺失的能力进 `unestimated`，不猜工时、不排周。
3. 预览输出 `stages`（skill / hours / start_week / weeks / `source_analysis_ids` / `requirement_ids`）、`total_hours`、`total_weeks`、`digest`、`note`。digest 只用于标识本次只读快照，**不落库、不作为提交令牌**。
4. 前端在「目标岗位聚合」卡片显示统一预算、前几阶段与「缺估算」提示；文案明确只读、不覆盖原排期。不给「保存目标计划」按钮，因为没有正式实体和确认流程。

## 验证

- `backend/tests/test_goal_overview.py` 新增 1 项：Docker 出现在两个岗位时只计一次 18h，Redis 18h；每周 6h → 共 36h / 6 周，阶段 1–3 与 4–6 顺序正确；两次读取 digest 稳定；`LearningProgress` 记录数与目标 revision 不变。
- 该测试文件 10 项通过；前端类型检查、ESLint、单测与构建通过（结果见对应提交的 CI 记录）。

## B1 增补：行动分层与有效排期工时（2026-12-16）

- `actions` 增加 `action_type`：`learn_skill` / `verify_requirement` / `verify_qualification` / `choose_alternative` / `review_requirement`；资格、任选与证据不足项进入 `needs_attention`，不再混成学习工时。
- 同一规范技能 + 优先级 + 类别合并成一个行动，来源 analysis/requirement ID 全部保留，`minimum_level` 取更严格值，状态取更差者；资格与任选组不参与技能合并。
- 估算优先取该来源分析最新 `LearningScheduleVersion` 的有效 `estimated_hours`；没有有效排期才回退原始 `learning_path`。同一技能跨岗位取**更大**估算，避免用宽松目标低估共同预算；`estimate_basis` 标明来源。摘要覆盖这些字段与 `needs_attention`。
- 前端展示待核实项数量；资格/任选不假装能排期。新增 2 项测试（待核实不排期、有效排期覆盖原始估算）通过。

