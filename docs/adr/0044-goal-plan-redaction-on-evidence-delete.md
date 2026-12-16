# 0044. 单条 Evidence 删除时红删目标计划派生快照

- 状态：Accepted（A3 已实现）
- 日期：2026-12-16
- 关联：用户体验与全链路一致性整改规范 A3（F15/F23）、[ADR 0041](0041-goal-plan-storage-off-by-default.md)

## 背景

`CareerGoalPlan.snapshot` 保存的是派生技能、来源 analysis ID、工时与预算 digest，不作为原文副本；但 `privacy.py::delete_evidence_record()` 的红删闭包原先只覆盖画像、分析、单岗位进度、报告、文档、Wiki、会话与 Agent 数据，账号级导出/删除虽已登记新表，单条 Evidence 删除尚未处理目标快照。若来源分析因证据删除被红删，旧快照仍可能被当作可确认的当前预览依据。

## 决策

1. 在现有 `_redact_derived_data()` 内、同一删除事务和用户 `scope()`/DELETION epoch 保护下处理 `CareerGoalPlan`，不新建旁路清理服务。
2. 若快照 `stages[].source_analysis_ids` / `unestimated[].source_analysis_ids` 命中本次被红删的 `JobAnalysis`，或序列化快照中出现待删除的 `evidence_id`，则整份快照替换为最小元数据 `{redacted, reason=source_evidence_deleted, source_schema=redacted-v1}`，`status=redacted`，清空 `source_digest` 与 `source_goal_revision`。
3. 「无法安全确定受影响范围时清整份快照」是保守策略；不受影响的快照保持 `confirmed` 与原有内容。一般画像修订仍只标记 stale，不触发隐私红删。
4. 保留目标删除 FK CASCADE 与账号导出/删除登记；不把已删除内容通过幂等 request key 或旧 digest 恢复。前端 EvidenceReference 缓存的跨窗口即时同步仍属 D1，不在本工作包承诺。

## 验证

- 新增 `tests/test_goal_plan_redaction.py`：某分析引用待删 Evidence，目标快照含该 analysis ID；删除后该计划为 `redacted` 且快照不含派生内容， unrelated 计划保持 `confirmed`。
- `test_auth_privacy.py`、`test_goal_plan_storage.py` 通过；证据删除仍在既有事务/代次保护中，未新增绕过删除的读取路径。

## 边界

这是派生数据生命周期清理，不代表此前已发生原文泄露。未知 schema 与新实体必须继续登记依赖；真实双 Worker 并发删除与确认仍需 B2/集中回归阶段实测。
