# 0045. C1–C5 全链路一致性收敛（首页决策、候选核实与诚实边界）

- 状态：Accepted（C1/C2/C3/C5 代码或证据完成；C4 按规范标 V/待实施）
- 日期：2026-12-16
- 关联：用户体验与全链路一致性整改规范 C1–C5、[ADR 0039](0039-shared-budget-preview-only.md)、[ADR 0043](0043-analysis-availability-projection.md)

## C1：下一步决策与浏览焦点分离

`goal_overview.py::_decision_projection()` 按确定性优先级输出 `primary + candidates + remaining_count`：到期跟进（区分 goal/global）→ 画像依赖失效 → 关联岗位 missing/candidate/stale/deleted → 待核实要求 → 可执行学习任务 → 整理成果。`focus` 仍只表示最近一份当前分析，供浏览，不再决定「下一步」。前端首页新增具体事项卡片，`openWorkspacePane` 支持只含 ID 的 `savedJob/requirement/goal/application/action` 参数并保留旧 `analysis/report/proposal` URL；不把材料正文拼进 URL。反例证明三岗位 A 已分析、B 未分析、C 过期时定位 B/C 而不循环打开 A。

## C2：候选检索语义与用户核实

- `requirement_review.py`：必需优先、未知优先，同级按原顺序与 ID 稳定排序；新增全局请求数/总时长预算，`not_checked / degraded / no_candidate / candidates_found` 与 `requirements_attempted/checked/unchecked/partial_coverage` 诊断；0 预算或耗尽不再谎报 `no_candidate`。
- `excerpt()` 只在归一化片段确实是原文连续子串时标记 `exact_quote`，否则 `normalized_match`，不编造 start/end；没有直接引文保留 `reference_only`。
- 新增 `requirement_review_decisions`（迁移 `a1b2c3d4e5f7`）与 `/reviews/.../decisions` API：用户可记录「可能支持/无关反证/暂不确定」、撤销草稿、CAS 防覆盖；只创建待核对草稿，**不直接写画像等级、不改分析、不发模型请求**。隐私导出/删除登记新表；证据删除后旧候选不再能新建决定。前端展示本轮 x/y 项、局部覆盖与三个核实按钮。

## C3：Claim 级诚实边界

`claim_record()` 增加 `claim_type(fact/advice/self_report/plan_goal)` 与 `requires_evidence`。只有事实主张进入证据核实候选；建议、自述与计划目标标记 `not_applicable`。`exact_quote` 仍只表示引文定位与原文存在，`semantic_review` 保持 `not_reviewed`，没有模型时不 fail-open 为 supported。旧 `support` 字段保留但不承担语义含义。

## C4：面试复盘

按规范 6.4 的可选范围，本轮**不实现生产面试复盘**，保留教学案例可独立运行，不复用教学存储作生产事实源；状态 V/待实施，不宣称已完成。

## C5：Copilot/Runtime 恢复核验

未合并三条执行内核、未引入新 Agent 框架。对 W09 的上下文预算、审批参数 digest、stale generation、恢复与幂等运行定向回归：`test_agent_store.py`、`test_agent_context_budget.py`、`test_agent_api.py` 共 48 项通过。审批仍绑定实际参数、来源与代次；助手建议不升格为用户确认。本轮没有新增可证实的运行时缺陷，因此不制造无依据的架构改动。

## 验证与边界

- 新增 C1 两项决策测试、C2.1 三项预算/排序/引文测试、C2.2 两项核实记录测试、C3 两项 claim 测试；相关套件通过。
- 默认 `requirement_review` 与 `GOAL_PLAN_STORAGE_ENABLED` 仍关闭；核实记录不替代 ProfileUpdateProposal 审批。真实语义模型、真人试学、匿名镜像、真实设备与生产面试复盘仍为外部/独立增量范围。
