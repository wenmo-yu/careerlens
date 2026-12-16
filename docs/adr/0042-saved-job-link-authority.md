# 0042. 岗位身份由 saved_job_id 决定，不用 JD 文本认领分析

- 状态：Accepted（A1 已实现；本轮规范基线 `859cc2b`）
- 日期：2026-12-16
- 关联：用户体验与全链路一致性整改规范 A1（F01/F02/F24）、[ADR 0035](0035-goal-level-aggregation.md)

## 背景

目标聚合已经按 `CareerGoal.saved_job_ids` 精确读取，但普通岗位比较 `compare_saved_jobs()` 用 `partition_by=JobAnalysis.jd_text` 取每个 JD 文本的最新分析。两个不同收藏岗位写同样的 JD 时，只分析 A，比较页会把同一份分析显示给 B；详情响应也不输出 `saved_job_id`，前端 `restoreAnalysis()` 会清空来源，重建分析时可能丢失关联。这是身份语义错误，不是展示问题。

## 决策

1. 新增 `services/job_links.py`：
   - `resolve_exact_links()` 按用户归属 + 精确 `saved_job_id` 取每个收藏岗位最新分析，返回所有请求岗位的映射（未关联值为 `None`）。
   - `resolve_legacy_candidates()` 只在 JD digest 唯一、无精确关联、用户范围唯一且未脱敏时返回**候选**；候选永远不是当前分析。
2. `goal_overview.py` 与 `learning.py::compare_saved_jobs` 共用这两个解析器；比较页不再按 JD 文本取最新分析。旧无归属分析在目标聚合仍显示候选，在比较页显示 `missing`，不自动认领。
3. `JobAnalysisRead`、比较结果、Agent `_analysis_result()` 与前端 `JobAnalysis` 类型都输出可选 `saved_job_id`（旧记录为 null），不重写历史分析内容。
4. 前端 `restoreAnalysis()` 用分析返回的真实 `saved_job_id` 与 JD 文本恢复 `savedJobSource`；重新提交仍受「JD 文本仍匹配 + 收藏岗位归属」检查，不扩大授权。
5. 保留 Run / Agent / MCP 的现有用户归属和写保护；本次只统一读取投影，不新增按 JD 批量回填。

## 反例与验证

- 新增 `tests/test_job_links.py::test_identical_jd_only_linked_job_is_current`：A/B 同 JD，仅 A 有链接分析；修复前 B 显示 `current`，修复后 B 为 `missing`。
- 既有 `test_saved_job_comparison_uses_owned_current_analysis` 改为显式带 `saved_job_id` 分析，反映新契约；`test_goal_overview.py` 10 项候选/归属测试、`test_career_tracking.py` 通过；相关 28 项通过。前端 TypeScript / ESLint / 31 单测通过。

## 边界

历史分析仍可查看，报告/投递/学习进度继续引用原 analysis ID；不把候选检索命中当能力事实。同 JD 多岗位、旧无归属多候选、跨用户与 LF/CRLF 由同一解析器处理，后续 A2 的新鲜度投影继续复用这里的用户范围查询结果。
