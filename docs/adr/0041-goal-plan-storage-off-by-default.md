# 0041. 目标级正式计划存储：独立实体，默认关闭

- 状态：Accepted（代码与迁移已实现；`GOAL_PLAN_STORAGE_ENABLED=false`，未启用）
- 日期：2026-12-15
- 关联：[ADR 0035](0035-goal-level-aggregation.md)、[ADR 0039](0039-shared-budget-preview-only.md)、[`docs/job-matching-and-planning.md`](../job-matching-and-planning.md)
- 影响工作包：W06 G2 正式存储（已实现但默认关闭）；启用与用户价值验收（未做）

## 背景

W06 G2 要求正式目标计划不得复用 `LearningProgress.plan_id == JobAnalysis.id` 的语义，必须独立 `goal_id + version`、稳定任务 ID、来源快照、预览 digest、删除语义与迁移。用户明确要求把这项工作做完；同时 G1 的真实用户价值与 W12 效果证据仍未取得，因此代码落地但**默认不启用**，避免未经批准的生产写入。

## 决策

1. 新表 `career_goal_plans`（迁移 `f2b3c4d5e6f7`）：`user_id + goal_id + request_key` 唯一用于重复确认去重，`user_id + goal_id + version` 唯一；`goal_id` 外键级联目标删除；保存 `status`、`weekly_hours`、`source_digest`、`source_goal_revision` 与完整只读 `snapshot`。不新增能力事实表。
2. 写入前必须携带 G2 预览的 `expected_digest`，且与目标 `weekly_hours` 一致；摘要变化返回 409，要求用户重新确认。同一 request key 重复提交返回原记录 `dedup=true`，不生成第二个版本；新 key 才递增 version。归档用 `expected_version` CAS，不删除历史。
3. `LearningProgress`、`LearningScheduleVersion`、`JobAnalysis.learning_path`、历史报告**完全不变**；旧 `plan_id` 仍指向分析。跨计划只保留快照里的来源 ID，不复制已完成状态或重复计实际工时。
4. `goal_plan_storage_enabled` 默认 `false`。关闭时新 API 返回 404，前端没有保存入口；预览仍可用。启用需要明确批准，并应先取得 G1 用户价值与 W12 效果证据。
5. 隐私导出/删除登记 `career_goal_plans`（与 `career_goals` 同属用户工作区记录），不残留目标计划的快照。

## 验证

- `backend/tests/test_goal_plan_storage.py` 5 项：默认关闭拒绝写入、确认后零进度写入与目标 revision 不变、request key 幂等与版本递增、摘要/预算不匹配拒绝、跨用户隔离与归档 CAS。
- `test_goal_overview.py` 10 项（含 G2 预览）与隐私测试通过；Ruff 通过。完整后端与 CI 结果见对应提交的 CI 记录。
- 前端：首页目标卡片仅在新 API 返回 200 时显示「确认保存为目标计划」；按钮携带当前预览 digest 与一次性 request key，已保存同 digest 时改为版本提示，不产生新版本。Demo 模式不请求新 API。TypeScript / ESLint / 单测 / 构建通过。
- 迁移演练：SQLite 副本 `alembic upgrade head` 全链成功，`f2b3c4d5e6f7` 单独 `downgrade -1` 后再 `upgrade head` 回到 head；没有修改已发布迁移历史。PostgreSQL 演练仍待有数据库权限的环境。

## B2 增补：确认请求绑定与资源身份（2026-12-16）

- `budget_preview.digest` 现在还覆盖 `goal_id`、`goal_revision`、关联 `saved_job_ids`、来源 analysis IDs、预算与阶段/缺估算明细；范围外的 UI 状态不进入摘要。
- 请求体可带 `expected_goal_revision`。同一 `request_key` 相同规范化输入返回原记录（`dedup=true`），不同内容返回 409；目标 revision 变化时要求重新预览。请求指纹随快照保存，旧记录保守处理。
- 前端按 `{workspaceServiceIdentity, userId, goalId, digest}` 稳定 request key，重试不再生成新 key；计划列表/反馈按 `{service, userId, caseMode, goal}` 资源身份门控，切目标时旧响应不覆盖当前视图。
- 新增测试覆盖同键同内容、同键不同内容、错误目标 revision；相关 16 项目标测试通过。功能仍默认关闭。

## B3a 增补：准确命名快照（2026-12-16）

API 投影增加 `kind=goal_budget_snapshot` 与 `executable=false`；前端按钮与回执改为「确认保存预算快照」，明确它不是可执行任务或自动排期，不与 `LearningProgress` 混写。ADR 标题与文档口径保持一致。

## 未验证 / 启用条件

- **未启用**：默认 flag 关闭，没有生产数据，也没有前端写入按钮；不声称用户已获得正式目标计划功能。
- 启用前仍需：G1 用户价值确认、W12 效果证据、双数据库迁移演练（PostgreSQL/SQLite 升级与备份恢复）、前端确认流程与真人试学。迁移文件为 additive，但本机未对已发布版本做升级演练。
