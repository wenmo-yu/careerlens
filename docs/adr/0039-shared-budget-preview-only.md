# 0039. W06 G2 默认只做统一预算预览（正式计划存储仍条件阻塞）

- 状态：Accepted（只读统一预算预览已实现；正式目标计划实体未建）
- 日期：2026-12-15
- 关联：[ADR 0035](0035-goal-level-aggregation.md)、[`docs/job-matching-and-planning.md`](../job-matching-and-planning.md)
- 影响工作包：W06 G2 默认范围（已实现）、正式目标计划存储（未批准，未做）

## 背景与边界

规范 §8.3 把 G2 分成两层：**默认**只做跨岗位学习建议与**一个共同预算**的预览；只有确认 G1 的用户价值并完成 W12 的真实效果验证后，才考虑正式目标计划存储。后者必须先定义独立 `goal_id + version`、任务稳定 ID、来源快照、预览 digest、删除与跨计划结果关联，并做双数据库迁移、导出/删除与旧 API 兼容；不能直接把 `LearningProgress.plan_id == JobAnalysis.id` 改成 `goal_id`。

本机没有真实用户价值证据，因此本批次只实现默认范围，不新建任何目标计划表，也不改 `LearningProgress`、`LearningScheduleVersion`、原分析计划或历史报告。

## 决策

1. `GoalOverview` 增加只读 `budget_preview`。来源能力来自 G1 的 `actions`，工时从**这些 action 的来源分析**已有的 `learning_path[].estimated_hours` 取得；按规范名归并，同一技能跨多个岗位只取一次估算（取最小值），不重复计工时。
2. 排周复用现有 `learning_schedule.schedule_stages()`（`sequential-weeks-v1`）与目标的唯一 `weekly_hours`。这是共同预算，不是每个 JD 各分一份；估算缺失的能力进 `unestimated`，不猜工时、不排周。
3. 预览输出 `stages`（skill / hours / start_week / weeks / `source_analysis_ids` / `requirement_ids`）、`total_hours`、`total_weeks`、`digest`、`note`。digest 只用于标识本次只读快照，**不落库、不作为提交令牌**。
4. 前端在「目标岗位聚合」卡片显示统一预算、前几阶段与「缺估算」提示；文案明确只读、不覆盖原排期。不给「保存目标计划」按钮，因为没有正式实体和确认流程。
5. 正式持久化仍被条件阻塞：需要先确认 G1 的用户价值 + W12 效果证据，再单独批准迁移与新实体。届时可复用本次 `digest` 与来源 ID 语义，但不能直接把预览当已确认计划。

## 验证

- `backend/tests/test_goal_overview.py` 新增 1 项：Docker 出现在两个岗位时只计一次 18h，Redis 18h；每周 6h → 共 36h / 6 周，阶段 1–3 与 4–6 顺序正确；两次读取 digest 稳定；`LearningProgress` 记录数与目标 revision 不变。
- 该测试文件 10 项通过；前端类型检查、ESLint、单测与构建通过（结果见对应提交的 CI 记录）。

## B1 增补：行动分层与有效排期工时（2026-12-16）

- `actions` 增加 `action_type`：`learn_skill` / `verify_requirement` / `verify_qualification` / `choose_alternative` / `review_requirement`；资格、任选与证据不足项进入 `needs_attention`，不再混成学习工时。
- 同一规范技能 + 优先级 + 类别合并成一个行动，来源 analysis/requirement ID 全部保留，`minimum_level` 取更严格值，状态取更差者；资格与任选组不参与技能合并。
- 估算优先取该来源分析最新 `LearningScheduleVersion` 的有效 `estimated_hours`；没有有效排期才回退原始 `learning_path`。同一技能跨岗位取**更大**估算，避免用宽松目标低估共同预算；`estimate_basis` 标明来源。摘要覆盖这些字段与 `needs_attention`。
- 前端展示待核实项数量；资格/任选不假装能排期。新增 2 项测试（待核实不排期、有效排期覆盖原始估算）通过。

## 未验证 / 未做

真实用户是否觉得跨岗位聚合有价值：未验证（W12）。正式目标计划实体、Alembic 双数据库迁移、导出/删除、Agent 工具开放、跨计划成果关联均**未实现**；不能把本预览描述为已保存的目标计划。
