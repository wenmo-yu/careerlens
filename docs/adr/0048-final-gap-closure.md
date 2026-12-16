# 0048. 规范终审缺口收口（B3a、R05、C2 删除传播）

- 状态：Accepted。`B3b` 按规范为可选正式业务增量，未确认产品范围，保持 **deferred**；外部条件不足项保持 blocked。
- 日期：2026-12-16
- 关联：[ADR 0041](0041-goal-plan-storage-off-by-default.md)、[ADR 0044](0044-goal-plan-redaction-on-evidence-delete.md)、[ADR 0045](0045-consistency-c1-to-c5.md)、[ADR 0047](0047-e-release-teaching-evaluation-boundary.md)

## 本轮补齐的真实缺口

1. **R05「先分析、后收藏」建立精确关联**：`SavedJobCreate.analysis_id` 为可选字段；保存时只在该分析属于同一用户、未脱敏且 JD digest 与收藏一致时写入 `JobAnalysis.saved_job_id`。已有关联不被覆盖，JD 不一致返回 422；前端 `handleSaveJob` 只传当前且未变化的 `analysis.id`。反例测试覆盖保存后详情来源与对比归属。
2. **B3a 快照生命周期收口**：
   - `list_plans()` 每次按需计算当前 digest，输出 `source_status(current/source_changed/redacted/archived)` 与 `can_reconfirm`；来源变化不自动改写旧快照，只提供重新预览。
   - UI 展示版本历史、状态、来源岗位入口、归档按钮与重新预览入口；保留既有 `archive_plan()` 的 CAS 与历史不可变语义。
   - 预算 stage 增加 `saved_job_ids`，使快照详情能打开来源岗位；`estimate_basis` 仍标明工时来自有效排期还是原始学习路径。
   - 术语保持 `goal_budget_snapshot / executable=false`；`LearningProgress.plan_id` 仍指向 JobAnalysis，不引入多态外键。功能默认关闭。
3. **C2 候选核实的删除传播**：单条 Evidence 删除时，引用它的 `RequirementReviewDecision` 标记为 `withdrawn`、记录原因并递增 revision；分析被红删后详情不可访问，隐私导出可核验撤销状态。候选记录不写画像、不保存原文副本。

## 与规范设计差异

- `B3b`（独立 action_id、目标级执行记录、实际工时绑定）规范明确为可选且需先确认产品范围；本轮不做，避免把预算快照升级成第二套画像/进度事实系统。
- `C3` 的真实语义审查模型、`C4` 生产面试复盘、`D3` 真实浏览器/性能实测、`E1` 匿名与 Windows 实测、`E3` 真实用户/模型评测均受外部条件或产品范围限制，保持 deferred/blocked/未验证，不用合成结果或 CI 绿灯替代。

## 约束保持

用户级事务锁、Run fencing、审批 digest、历史报告不可变、A3 隐私删除代次与账号导出/删除登记均未削弱。新增字段与 API 为 additive；旧报告、旧快照与旧 URL 继续可读。功能开关 `GOAL_PLAN_STORAGE_ENABLED` 与 `requirement_review_enabled` 仍默认关闭。
