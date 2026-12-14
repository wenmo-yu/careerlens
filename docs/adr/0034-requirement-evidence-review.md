# 0034. JD 要求级补证候选与引用审查生命周期（W03a / W04 设计冻结）

- 状态：Accepted（设计冻结；W03a 已实现且默认关闭；W04a 确定性引用回查已实现，语义审查与确认闭环未实现）
- 日期：2026-12-14
- 关联：`docs/job-matching-and-planning.md`、`docs/agent-and-retrieval.md`、`docs/architecture.md`
- 影响工作包：W03a（已实现）、W03b（条件项，未做）、W04a（确定性部分已实现）、W04b（语义审查，未做）

## 背景

`services/jobs.py` 的匹配只使用画像里已抽取、且被画像引用的 Evidence：`match_requirements()` 按归一化名称精确匹配，`job_inputs()` 只把画像引用的 ID 当作有效输入。结果是：原始材料里明明写了某项能力、但画像没抽成技能时，岗位分析只会给出 `unknown`，用户没有任何线索去看原文。

直接在这个函数里加向量检索会破坏三件事：`job_analysis_is_current()` 每次重算会判所有新分析过期；`privacy._redact_derived_data()` 只认 `matches[].evidence_ids` 与 `conflicting_evidence_ids`，新引用不会被清理；REST / Worker / Agent / MCP 四个入口对"什么算当前结果"会给出不同答案。

因此本 ADR 先冻结数据语义与判定规则，再让补证能力接入业务。

## 决策 1：版本与字段，不新建平行分析表

沿用 `job_analyses.report` JSON 扩展，不新增表、不改列。字段只在 `report` 内增长，旧读者忽略未知键即可。

| 字段 | 语义 | 缺省（旧记录） |
| --- | --- | --- |
| `match_method` | 评分算法版本。W03a **保持 `weighted_requirements_v4` 不变**，因为评分公式没改 | 同值 |
| `analysis_schema_version` | 报告结构版本。W03a 起为 `2`；`1` 表示 W03a 之前的记录 | 视为 `1` |
| `input_snapshot` | 生成时的输入指纹，见决策 2 | 缺失 |
| `profile_snapshot` | 现有字段，保留不动，供既有读者与 Demo 使用 | 现有行为 |
| `referenced_evidence_ids` | 该分析依赖的全部 Evidence ID（画像匹配 + 补证候选），隐私清理的权威字段 | 缺失 |
| `requirement_reviews` | 逐要求补证结果，不参与评分 | 缺失，等价 `not_checked` |
| `review_diagnostics` | 本轮补证的总体状态与原因 | 缺失，等价 `not_checked` |

`input_snapshot` 结构：

```json
{
  "jd_digest": "sha256(规范化 JD 文本)",
  "evidence_revision": 7,
  "profile_revision": 3,
  "built_from_evidence_revision": 7,
  "deletion_epoch": 2,
  "retrieval_config_fingerprint": "sha256(provider/model/revision/dim/sparse…)",
  "review_policy_version": "requirement-review-v1",
  "self_assessment_digest": "sha256(规范化自评)"
}
```

`evidence_revision` / `profile_revision` / `built_from_evidence_revision` 直接取 `read_build_status()` 的真实值；`deletion_epoch` 取 `read_scope(session, user_id, DELETION)`；`retrieval_config_fingerprint` 取 `retrieval.providers.embedding_fingerprint(get_settings())`。指纹只含配置标识，**不含 API Key、Prompt、原文**。

**不 bump `MATCH_METHOD`**：一是不改评分，二是现有 4 处消费者（岗位列表、报告 `report_inputs`、`compare_saved_jobs`、Agent `save_job_analysis`）都以 `method == MATCH_METHOD` 作为"当前"的前提，bump 会把全部历史一次性判为历史。v4 记录继续可解释；等到 W03b 真正改评分公式时再升 `weighted_requirements_v5` 并单独写迁移与映射。

## 决策 2：新鲜度判定是本地确定性比较，不调用检索或模型

`job_analysis_is_current()` 保持签名与调用点不变，内部按顺序判定：

1. `privacy_redacted` → 否。
2. `match_method != MATCH_METHOD` → 否（历史算法，只读解释）。
3. `profile_dependency` 为假 → 是（现状保留）。
4. `read_build_status()` 非 `current` → 否（现状保留）。
5. `profile_snapshot` 与当前不一致 → 否（现状保留）。
6. **新增**：存在 `input_snapshot` 时比较会改变匹配结果的五项：`jd_digest` / `evidence_revision` / `profile_revision` / `built_from_evidence_revision` / `self_assessment_digest`。任一不同 → 否。
7. **新增**：`referenced_evidence_ids` 中有任一 ID 在当前用户的有效证据里查不到 → 否（删除或跨用户伪造）。调用方有会话时应传入有效 ID 集合；纯同步读者不传时跳过这一项，保留旧行为。
8. 最后用确定性纯函数重算 `matches` 与 `score` 与保存值比较（现状保留）。

关键点：`retrieval_config_fingerprint`、`review_policy_version`、`deletion_epoch` **只记录、不参与失效判定**。

- 换 embedding 模型或重建索引只影响「补证候选是否可比」，不改变画像匹配事实，因此不作废分析。
- 审查策略版本变化同理。
- 不做全局删除代次比较：删除一份与分析无关的资料不应让所有分析变历史；真正的删除影响由第 7 步按被引用 ID 精确判定。

`privacy_redacted` 仍是最强的失效信号：删除证据后该分析整体清空，与现状一致。

## 决策 3：补证候选只展示，不参与评分，不写画像

`requirement_reviews[]` 单项：

```json
{
  "requirement_id": "r3",
  "requirement_name": "Kubernetes",
  "priority": "required",
  "baseline_status": "unknown",
  "review_status": "candidates_found",
  "candidates": [
    {
      "evidence_id": "E01",
      "source_name": "项目复盘.docx",
      "quote": "负责 K8s 集群升级",
      "reference_check": "exact_quote",
      "semantic_review": "not_reviewed",
      "review_method": "retrieval_candidate_v1",
      "confirmation": "unconfirmed"
    }
  ],
  "diagnostics": {"reason": "qdrant_empty", "candidate_count": 3, "validated_count": 2}
}
```

- `baseline_status` 永远等于 `matches` 里同一要求的 `status`；补证不改变它。
- `review_status` 取值：`not_checked`（未触发或未开启）、`candidates_found`、`no_candidate`、`degraded`（检索异常/超时/预算耗尽）、`conflicting`（存在明确反证，留给 W04）。
- `reference_check` 复用 `citations.supported_references()` 的口径：引文能在原文中逐字回查到才是 `exact_quote`，否则 `reference_only`。
- `semantic_review` 在 W03a 固定为 `not_reviewed`：**没有真实语义审查就不写"supported"**。W04 才会产出 `partial/supported/unsupported/conflicting` 候选，并始终是 `confirmation: unconfirmed`，直到用户确认。
- 候选不写入 `matches`、不进入 `evidence_ids`、不进入 `learning_path`、不改变 `score`。用户确认走已有画像更新提案（`profile_updates`）或要求级确认，不静默写长期事实。

触发条件（有界）：只对 `status in {unknown, partial}` 且 `category == "skill"` 的要求检索；用户已确认的缺口（`confirmed_gaps`）不检索，只在出现反证时标 `conflicting`；`strong` 不检索。上限：每次分析最多 5 个要求、每个要求 TopK 3、总候选 12、单次检索超时 6 秒；超限即 `degraded` 并记录原因，**不把超时或空结果当作缺口**。

检索一律走 `retrieval.service.search_evidence()`，并且：

- 只用 `user_id` 过滤，禁止跨用户/跨工作区缓存；
- 拿到候选 ID 后必须按 SQL 重新查 `Evidence` 确认归属与存在性，不信任向量库返回的 ID；
- 只把 SQL 里仍存在、属于该用户的正文交给下游；`quote` 从原文截取，不由模型生成。

## 决策 4：引用依赖只有一个提取函数（W04 底座）

隐私清理不能靠"全 JSON 字符串匹配"，也不能只认 `matches`。新增 `services/evidence_dependencies.py::artifact_evidence_ids()`，作为所有产物"引用了哪些证据"的唯一事实来源，当前覆盖：

- `matches[].evidence_ids`、`matches[].conflicting_evidence_ids`
- `report.requirement_reviews[].candidates[].evidence_id`、`.evidence_refs[].evidence_id`
- `report.referenced_evidence_ids`
- `claim.evidence_refs[].evidence_id`（W04 结构，先支持读取）

规则：遇到无法识别的结构（该是列表却是字符串、缺 `evidence_id` 等）按**依赖**处理（保守失效），不按"无依赖"处理。`privacy._rows_depend_on()` 与 `_redact_derived_data()` 改为调用它，不再各自维护字段清单。

## 决策 5：W04 的 claim 结构（先冻结，后实现）

```json
{
  "claim_id": "artifact-local-stable-id",
  "claim": "参与过 Python 项目实践",
  "evidence_refs": [
    {"evidence_id": "E01", "quote": "使用 Python 做课程项目", "start": 0, "end": 13}
  ],
  "reference_check": "exact_quote",
  "semantic_review": "partial",
  "review_method": "model_candidate_v1",
  "confirmation": "unconfirmed",
  "policy_version": "claim-review-v1"
}
```

四个维度必须分开，不允许合并成一个 `supported`：

| 维度 | 取值 | 谁负责 |
| --- | --- | --- |
| 引用存在性 | 合法 / 非法 | `validated_citations()`（已有） |
| 引文可回查 | `exact_quote` / `reference_only` | `supported_references()`（已有） |
| 语义支持 | `not_reviewed` / `partial` / `supported` / `unsupported` / `conflicting` | W04 模型候选 + 规则校验 |
| 用户确认 | `unconfirmed` / `confirmed` / `rejected` | 用户操作 |

`start/end` 运行时从原文实际计算并校验，不写固定值。**W04a 已落地第一层**：`citations.claim_record()` 用原文逐字查找算偏移，空白归一匹配只保留 `exact_quote` 结论、不编造偏移；超过 500 字截断的引文同样不带偏移。`semantic_review` 仍固定 `not_reviewed`，Agent 消息因此同时显示「引文可回查」与「尚未语义审查」。模型输出只是候选；否定、限定词、时间、主体、程度、反证与多证据共同支持都要在审查规则里处理；派生摘要不能单独成为强证据；原文里的 prompt injection 只当数据处理，不提升任何工具权限。旧记录缺字段一律 `not_reviewed`，**不得默认 `supported`**。

## 决策 6：默认关闭，可整体回滚

`REQUIREMENT_REVIEW_ENABLED` 默认 `false`。开启条件（三项都满足再改默认值）：W04a 的引用/隐私回归在本机与 CI 稳定；真实检索（Qdrant + 真实 embedding）抽样确认候选不是噪声；候选与分数解耦的单测保持通过。在此之前只在显式配置下开启。关闭时：`requirement_reviews` 为空、`review_diagnostics.status = "not_checked"`、`referenced_evidence_ids` 只含画像匹配用到的 ID，其余行为与 W03a 之前完全一致。开启只影响新分析，不改旧记录。

W03b（把已确认的要求级证据纳入评分）不在本 ADR 范围内，需要先有评测与用户确认语义。

## 替代方案与取舍

| 方案 | 不采用的原因 |
| --- | --- |
| 直接在 `match_requirements` 里加向量检索并升级 `strong` | 无法解释、无法回滚，且会让每次 GET 都要重算检索 |
| 新增 `job_requirement_reviews` 表 | 当前没有强查询/审计需求；JSON 足够，且迁移与双数据库成本高于收益 |
| 每次读取时重跑检索来判断"当前" | GET 列表会调用模型/向量库，违反确定性判定 |
| 把 `exact_quote` 改名为 `supported` 当作语义审查 | 原文命中不等于语义支持，会伪造审查结论 |
| 提升 `MATCH_METHOD` 到 v5 以便区分新旧 | 会让全部 v4 历史一次性变"历史"，且评分公式并未改变 |

## 后果与风险

- 报告 JSON 变大（每次最多 12 条候选，每条截 500 字）；已有读取路径都按需取字段，无全量序列化假设。
- 检索质量直接决定候选质量。词法后端下"相似词但无真实经历"会产生噪声候选，因此候选必须显式 `unconfirmed` 且不参与评分。
- `referenced_evidence_ids` 若漏写，删除后可能残留派生文本；因此写入端由 `prepare_analysis` 统一生成，读取端由统一提取函数兜底（缺字段按依赖处理）。
- 关闭开关只停止新写入；已经保存的新格式记录仍必须能通过隐私清理——这是决策 4 存在的理由。

## 验证计划（W03a 实际执行）

- 单测：候选不改变 `score`/`matches`/`learning_path`；`unknown` 有候选时 `baseline_status` 仍为 `unknown`；`confirmed_gaps` 不检索；检索抛错 → `degraded` 且基线不变。
- 新鲜度：改 JD、改自评、证据 revision 变化、deletion epoch 变化、引用 ID 失效 → `False`；只换 embedding 配置 → 仍 `True`。
- 隐私：删除被候选引用的证据后，分析被清空（`privacy_redacted`），报告同步失效。
- 兼容：无 `input_snapshot` 的旧记录行为不变，`analysis_schema_version` 缺省按 1 读取。

## 未验证边界

- 真实 embedding / 真实模型下的候选准确率与误报率：未评测（W05、W12）。
- W04 的语义审查与用户确认闭环：未实现，本 ADR 只冻结结构。
- 前端对候选的展示：本批次先返回字段，界面改造在其后。
