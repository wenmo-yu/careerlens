# 0035. 目标级只读聚合与岗位—分析精确关联（W06 G1）

- 状态：Accepted（G1 已实现；G2 目标级正式计划未做）
- 日期：2026-12-15
- 关联：[`docs/job-matching-and-planning.md`](../job-matching-and-planning.md)、[`docs/business-growth-design.md`](../business-growth-design.md)、[ADR 0034](0034-requirement-evidence-review.md)
- 影响工作包：W06 G1（已实现）、W06 G2（未做）

## 背景：当前工作台靠分页窗口和 JD 文本判断关联

`workspace-home.tsx` 原实现只取 `listSavedJobs(userId, "", 0, 50)` 的第一页，再用 `goal.saved_job_ids` 过滤；`relevantAnalysis` 与 `career-tracking.tsx` 的预算按钮都以 `jd_text.trim()` 相等来判断「这份分析属于这个目标」。用 SQLite 反例（`tools/repro_w06.py`，仓库外）实测：

- 51 个收藏中，目标关联最早的第 51 个岗位时，第一页 50 条里没有它，首页看到的目标岗位数为 0；
- 两家公司 JD 文本完全相同、分析各自对应时，按文本匹配会把较新的分析同时套到两份岗位上（`B 公司` 的分析被当成 `A 公司` 岗位的分析）。

根因不是分页大小，而是「分析没有稳定来源 ID」与「前端用文本代替关联」。扩大 limit 不能修复第二点，也仍会在收藏增长后失效。

## 决策 1：分析记录可选的 `saved_job_id`，精确绑定来源

- `job_analyses` 新增可空列 `saved_job_id`（迁移 `f1b2c3d4e5f6`，附 `(user_id, saved_job_id)` 索引）。**无回填**：旧记录保持空值，不会被自动归属到任何目标。
- `JobAnalysisInput`/`JobAnalyzeRequest` 增加可空 `saved_job_id`；手动粘贴 JD 不传该字段，行为与既有输入哈希完全一致（运行创建对 `StartJob` 使用 `exclude_none`）。
- 写入在 `prepare_job_analysis` 统一校验（REST 直接分析、后台 Worker、Agent 工具共用该入口）：必须属于当前用户，且 JD 内容摘要必须与收藏岗位一致。摘要 `saved_job_digest()` 只做换行归一（CRLF→LF）与首尾空白裁剪；与新鲜度使用、对输入逐字敏感的 `jd_digest` **不是同一个函数**。不匹配时分别返回 `saved_job_not_found` / `saved_job_changed`，不静默丢弃或错绑。
- 前端只在「从收藏岗位打开、且 JD 文本未被改动」时随分析请求携带 `saved_job_id`；重新载入历史分析或修改 JD 后不再携带。Agent 浅层工具白名单不暴露该字段，不新增 Agent 工具。
- 来源信息写入 `report.input_snapshot.saved_job = {id, jd_digest}` 仅作溯源，**不加入 `FRESHNESS_INPUT_KEYS`**：收藏岗位被编辑不会让已有分析在旧读取路径中突然失效；是否仍对应当前收藏由聚合层显式判断（决策 2）。

## 决策 2：聚合只统计「记录完整且仍然有效」的分析

`services/goal_overview.py::build_goal_overview()` 是只读服务，不写记录、不调用模型或检索、不修改画像/计划/进度。对目标 `saved_job_ids` 按精确 ID 读取收藏岗位（去重、保序），每份岗位的结果状态：

| 状态 | 条件 | 是否计入要求聚合 |
| --- | --- | --- |
| `current` | 存在记录 `saved_job_id` 指向本岗位的最新分析；未隐私清理；`job_analysis_is_current()` 为真；收藏 JD 摘要仍等于分析记录的 `saved_job` 摘要 | 是 |
| `stale` | 有链接分析，但画像/证据/JD 输入已变化，或收藏岗位在分析后被编辑，或分析因隐私清理不可读 | 否（附原因） |
| `missing` | 岗位存在但没有链接分析，也没有无歧义的历史候选 | 否 |
| `candidate` | 无链接分析，但存在一份历史未关联分析可无歧义对应 | 否（仅候选） |
| `deleted` | `saved_job_ids` 中的 ID 在收藏表已不存在（含其他用户的 ID） | 否（不泄露标题） |

收藏岗位被编辑后**不自动重算或改写旧分析**：旧分析标为 `stale`，重新分析会生成新记录并自然成为最新链接分析。

## 决策 3：历史未关联分析只作候选，确认前不归属

旧分析（`saved_job_id IS NULL`）可能来自同一份收藏，也可能是手动粘贴的相同文本。仅当以下条件全部满足才出现在 `state: "candidate"`，带 `requires_confirmation: true`，不计入 `analyzed_current`、`focus`、`requirements` 或 `actions`：

1. 该岗位没有链接分析；
2. 分析摘要匹配，且**全用户**只有 1 个收藏岗位具有该 JD 摘要（避免两家公司同文本互抢）；
3. 该摘要下只有 1 份未关联分析（重试/重复生成会使其变为歧义，退回 `missing`）；
4. 该摘要不存在任何已链接分析（已有精确归属时历史记录不再冒名）。

本批次不提供「确认归属」写入接口；未来若要确认，应是一次显式写入而不是读取时自动回填。

## 决策 4：归并语义与输出边界

- **能力身份** = `category + priority + 规范名(normalize_skill) + minimum_level`。任选组单独成项（按规范化成员集合做键，名称以「A 或 B」展示）；资格项用 `match_coverage.qualification_checks` 单独成项；必需与加分永不合并，同义词只在同一 `category/priority/level` 内合并。
- 同一分析内同一能力多次出现时取**最差**状态（`gap > unknown > partial > covered`），避免强项掩盖缺口；`unknown` 不计为已满足，也不据此推断用户不具备该能力。
- 聚合输出 `job_count`、`required_jobs`/`preferred_jobs`、四状态岗位数、逐岗位状态 `jobs[]` 与来源 `sources[{analysis_id, requirement_ids}]`。**不输出岗位分数平均值，也不合成任何录用概率**；分数与资格仍以单份岗位分析为准。
- `actions` 仅列未完全覆盖的聚合项，保留全部 `source_analysis_ids` 与 `requirement_ids`，按「必需优先 → 覆盖岗位数降序 → 状态严重度」排序，作为 G2 目标级计划的候选输入。
- `focus` 取最新创建的 `current` 分析，带 `needs_review`（存在未解析要求、必需待核实/缺口或资格未核对）供首页决定下一步；`complete` 仅在至少关联 1 个岗位且无 `stale/missing/candidate/deleted` 时为真；`warnings` 逐项说明缺口。
- 预算**不倍增**：本批次只读，不生成目标级计划、不写 `LearningProgress`/`LearningScheduleVersion`，旧计划与新分析计划均保持原语义。G2 若要做正式目标计划，须另立实体与迁移，不得把 `plan_id == analysis_id` 直接改成 `goal_id`。

## 决策 5：接口与前端消费方式

- 新接口 `GET /api/v1/career-goals/{goal_id}/overview?user_id=...`：`read` 权限、用户隔离，不属于当前用户或不存在统一 404；GET 不产生副作用。
- `workspace-home.tsx` 移除 `listSavedJobs(..., 0, 50)` 窗口与 JD 文本比较：改按所选目标请求聚合；请求带 `AbortController`，渲染以 `overview.goal.id === selectedGoal` 为键，切换目标时不会展示上一目标的数据；失败时显示重试并清空旧聚合，请求晚到或组件卸载时丢弃。
- `career-tracking.tsx` 目标列表为每个目标请求聚合摘要；「按目标预算准备排期」只在该目标存在 `current` 且其 `analysis_id` 等于当前工作区分析时出现，替换原来的 JD 文本相等判断。
- 首页新增紧凑的「目标岗位聚合」卡片（关联/当前/过期/待分析/删除计数、要求摘要、候选行动与数据不足提示）；静态案例 `demo-tracking.ts` 提供同契约的虚构数据，保持离线演示。

## 风险、兼容与回滚

- 新增列可空、无唯一约束、无回填；旧分析、旧前端（不传 `saved_job_id`）与手工 JD 输入不受影响；旧报告、旧学习进度、排期历史不被读取路径修改。
- 聚合是读取时计算：数据量大时只读取目标关联的 ≤20 个收藏 ID 与对应分析；历史候选路径仅在存在未关联同文本分析时额外统计用户收藏（罕见、只读）。
- 回滚：可仅回退前端为旧展示；数据库列保留无害。删除该列需单独迁移，且会丢失精确来源信息。
- 已知边界：`saved_job_digest` 只归一首尾空白与换行；若收藏 JD 被改得与旧分析文本相同但有其他内部空白变化，会被视为不同内容而标为 stale（保守）；不做「自动迁移」或静默改绑。

## 验证（W06 G1 已执行）

- 新增 `backend/tests/test_goal_overview.py` 9 项：第 51 个收藏被正确读取且聚合只读（记录数/目标修订不变）；相同 JD 不同岗位不串分析；编辑收藏使链接分析过期、重新分析恢复；删除与未分析岗位只报告不计入；历史未关联分析仅在无歧义时为候选、出现重复即退回未分析；必需/加分/任选组/同义词/资格分离与合并；`unknown` 不当作已满足；跨用户目标/岗位隔离与路由 404；`saved_job_id` 归属与内容校验、快照记录与手动输入不变。
- 后端全量测试、前端 `tsc --noEmit` / ESLint / 既有单测通过（结果见对应提交的 CI 记录）；未做真实模型/真实用户试学，也不改变任何评分口径。
