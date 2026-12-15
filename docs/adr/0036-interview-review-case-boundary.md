# 0036. 面试复盘最小闭环只作为教学案例（W07）

- 状态：Accepted（教学案例已实现；**未进入生产功能**）
- 日期：2026-12-15
- 关联：[`examples/tutorials/course/bridge/README.md`](../../examples/tutorials/course/bridge/README.md)、[`tutorials/个人作品/改造任务库.md`](../../tutorials/个人作品/改造任务库.md) A5、[ADR 0035](0035-goal-level-aggregation.md)
- 影响工作包：W07 最小复盘（已实现为教学案例）、W08 独立案例包装（未做）、生产写入路径（未做）

## 背景与边界

规范 W07 要求一条「复盘 → 确认 → 学习 → 成果 → 画像提案」可理解链路，同时明确：不要做成另一套面试平台；不要在独立案例阶段改生产库；面试问题不是能力证据，自述回答也可能是错的；模型生成的标准答案不能自动写为用户掌握能力。

因此本轮只在 `examples/tutorials/course/bridge/` 的教学库上实现：`review.py`（服务层）、`review_cli.py`（可运行入口）、`tests/test_review.py`（10 项）。不 import 生产后端，不改 `backend/`，不写生产画像、计划、岗位分析或证据表。

## 决策 1：一张教学表 + 稳定去重键 + revision CAS

`store.py` 只增加一张 `review_cases(owner_id, request_key, revision, payload JSON)`，以 `(owner_id, request_key)` 唯一去重、以 `revision` 做乐观并发。所有状态（草稿、任务、成果、提案）都在这份 JSON 文档内流转，用 `case.revision` 更新前校验；旧写入不会静默覆盖新写入。

生产实现不应照抄这张表：正式持久化需要独立实体、迁移、工作区归属、导出/删除、审计与 Agent 审批（见规范 §9.1 的实体核对清单）。

## 决策 2：问题、自述与模型候选都不是能力事实

`extract_topics()` 是**确定性离线抽取**：只提取能在用户原文逐字定位的已知技能，保留 `quote`、`source`（`interview_prompt` / `user_self_report`）与 `confidence`。未知主题标 `needs_human`；没有证据的主题标 `rejected_no_evidence`。即使在教学案例中换成模型抽取，也必须保留这些字段与拒绝路径。

任务草稿含 `confirmation: unconfirmed` 与 `capability_claim: none`；只有用户确认后才生成任务。用户可编辑 `title` / `goal` / `verification`，可拒绝或删除；删除待开始任务会取消，已完成成果不被删除动作抹掉。

## 决策 3：重复提交、跨案例与写入确认

- 相同 `owner_id + request_key` 且内容一致 → 返回原案例（`dedup: true`）；内容不同 → `request_key_conflict`，不新建记录。
- 同一用户已有同技能任务时，新草稿标 `needs_link_decision` 并只给 `duplicate_suggestion`；显式 `link_to_existing` 只记录关联建议，不修改旧案例或旧任务。
- 成果必须引用教学库中已存在的 Evidence ID、填写交付物并显式 `confirmed_by_user=True`；否则分别报 `unknown_evidence` / `manual_confirmation_required`。重复提交同一任务成果返回原结果。
- 画像更新提案只写 `status: pending`、`applied: false` 的草稿，明确「需走已有确认流程」；**不自动写画像、不宣称用户已掌握**。

## 决策 4：没有关联岗位也不伪造 JD

`create_review()` 的 `job_id` / `goal_id` 是可选引用；没有关联岗位时 `event.job_context` 明确为 `null`，不生成假 JD 或假分析。已有任务的计划归属不被复盘流程覆盖；跨计划只给关联建议。真实产品若要接正式工作台，需要另行确定它与 `CareerGoal`、`LearningProgress` 的关联语义，不能把复盘任务塞进 `plan_id == analysis_id` 的旧语义。

## 验证与未完成

- 10 项教学单测：原文引文与来源、证据引用但不宣称能力、request key 去重与冲突、无依据/未知主题拒绝、编辑确认与重复确认幂等、拒绝/删除、跨案例关联建议、成果人工确认与证据校验、跨用户隔离与 revision CAS、CLI demo 仅写临时教学库。
- `python review_cli.py demo --owner demo-user` 可打印完整链条；提案保持 `pending/applied=false`。
- 未做：真实模型抽取与结构化准确率评测、生产持久化与审批/审计接入、真人试学、W08 的完整独立案例包装（设计图、讲解与 README 转化）。

## 取舍

| 方案 | 不采用的原因 |
| --- | --- |
| 在生产库新增 `interview_reviews` 等表并接 API | 规范明确独立案例阶段不改生产库；价值未确认前不能新增产品写入路径 |
| 把面试回答直接写进画像/Evidence | 自述不是已证实能力，也无原文可回查 |
| 用「JD 文本相似」自动归属复盘任务 | 与 W06 的教训相同：文本相等不是稳定关联；复盘可不依赖岗位 |
| 允许同技能任务静默覆盖 | 会破坏已有的用户确认、学习进度和成果引用；只给关联建议 |
