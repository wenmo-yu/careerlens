# 作者示范：面试复盘 Agent 最小闭环（W07 → W08 包装）

> 维护者提供的**可复跑教学示范**，不是学习者投稿，也没有进入 CareerLens 生产功能。实现见 [`review.py`](../../review.py) 与 [`review_cli.py`](../../review_cli.py)；设计冻结见 [ADR 0036](../../../../../../docs/adr/0036-interview-review-case-boundary.md)。

## 固定基线与运行环境

| 项 | 值 |
| --- | --- |
| 固定上游提交 | `91dac89`（W07 闭环实现；W08 只增加本案例文档与样例输出） |
| 代码位置 | `examples/tutorials/course/bridge/review.py`、`review_cli.py`、`store.py` |
| 依赖 | `bridge/requirements.txt` 固定的 fastapi / uvicorn / httpx；本案例的 CLI 只用标准库 + bridge 自带模块 |
| 数据 | mini_agent 内置合成 Evidence 两条（`ev-py-001`、`ev-doc-002`）+ 一段虚构面试记录；**无真实简历、无真实面试、无真实模型** |
| 本机实测 | Python 3.13.14；CI 使用 Python 3.12。两者均跑过桥接测试 |

## 一条命令复跑

```bash
cd examples/tutorials/course/bridge
tmp=$(mktemp -d); BRIDGE_DB="$tmp/case.db" python review_cli.py demo --owner demo-user
```

PowerShell 可用 `$env:BRIDGE_DB = Join-Path $env:TEMP "review-case.db"` 后执行同一命令。`BRIDGE_DB` 指向临时库，避免写入默认 `.data/bridge.db`。逐阶段操作用 `review_cli.py create / show / decide / complete --help`。

## 数据流与三道门

```mermaid
flowchart LR
    A["用户记录面试问题 + 自己的回答"] --> B["抽取主题<br/>保留原文引文与来源"]
    B --> C["检索教学 Evidence<br/>记录 exact_quote / reference_only"]
    C --> D{"有证据且可定位?"}
    D -->|"否：无依据 / 未识别"| R["拒绝生成任务<br/>rejected_no_evidence / needs_human"]
    D -->|是| E["任务草稿<br/>unconfirmed / capability_claim=none"]
    E --> F{"用户操作"}
    F -->|确认 / 编辑后确认| T["生成任务<br/>request key 去重"]
    F -->|拒绝 / 删除| X["不生成任务；待开始任务取消"]
    T --> G["成果：引用已有 Evidence<br/>人工确认"]
    G --> H["画像更新提案<br/>pending / applied=false"]
```

三道门分别是：**有证据门**（没有可回查证据不生成任务）、**用户确认门**（只有确认后写入任务）、**成果确认门**（成果引用已有 Evidence 且显式人工确认）。面试问题标 `interview_prompt`、自述回答标 `user_self_report`，都不直接成为能力事实；最终提案也未应用。

## 真实输出样例

完整 JSON 见 [`sample-demo.json`](sample-demo.json)（固定保存，ID 为当次随机值）。摘要：

| 步骤 | 草稿状态 | 任务 | 提案 |
| --- | --- | --- | --- |
| create | d1/d2 `pending`，d3 `rejected_no_evidence`（Kubernetes 在夹具里没有证据） | 无 | 无 |
| confirm | d1 `confirmed` | `task-…` `待开始` / Python | 无 |
| complete | d1 仍 `confirmed` | `task-…` `已完成` | `pending`、`applied=false` |

## 失败例与边界

| 场景 | 实际行为 |
| --- | --- |
| 同一 `request_key` 重复提交 | 返回原案例 `dedup=true`；内容不同则 `request_key_conflict` |
| 无证据 / 未识别主题 | `rejected_no_evidence` / `needs_human`，不生成任务 |
| 重复确认同一草稿 | 按稳定任务 ID 去重，不生成第二个任务 |
| 另一个案例已有同技能任务 | 只给 `duplicate_suggestion`；显式 `link_to_existing` 才记关联建议，旧案例不变 |
| 无关联岗位 | `event.job_context=null`，不伪造 JD，也不造 `JobAnalysis` |
| 跨用户读取 / 过期 revision | `review_not_found` / `revision_conflict`，不覆盖他人或较新的记录 |
| 成果未人工确认 / 引用不存在的证据 | `manual_confirmation_required` / `unknown_evidence` |

完整覆盖见 `bridge/tests/test_review.py`（10 项）与新增的 RAG 案例测试。

## 上游已有 / 作者示范新增 / 读者需自己实现

| 分类 | 内容 |
| --- | --- |
| 上游已有 | mini_agent 的 Agent Loop 与词法检索、bridge 的 SQLite 会话与证据表、`eval/compare_runs.py` 的对照校验；生产端已有三道门、审批账本与 `ProfileUpdateProposal`（本案例没有复用其实现） |
| 作者示范新增 | 一张 `review_cases` 教学表、`review.py` 状态机与 CLI、原文引文与来源标记、无依据拒绝、request key 去重、跨案例关联建议、未应用画像提案及 10 项测试 |
| 读者需自己实现 | 受控模型抽取节点、多轮面试记录与真实题集、结构化准确率评测、生产持久化（迁移/审计/权限/Agent 审批）、真人试学；不要把「调用一次工具」写成自己的增量 |

## 面试讲解要点

1. **为什么面试问题不能直接当能力证据？** 它是题目，不是用户做过的事；回答也只是自述。代码里分别标 `interview_prompt` / `user_self_report`，证据来自另外的 Evidence 表，且无证据直接拒绝。
2. **为什么写入要确认？** 草稿阶段的 `confirmation=unconfirmed`、`capability_claim=none`；用户确认后才生成任务，成果还要再次人工确认，画像提案保持 `applied=false`。对应 `decide_draft()` 与 `complete_task()`。
3. **为什么用稳定 request key？** 用户重复提交同一面试记录是常态；`(owner_id, request_key)` 唯一 + 内容冲突检测避免重复任务，也避免把不同内容塞进同一条记录。
4. **跨计划为什么只建议关联？** 旧任务可能已关联学习进度和成果，自动覆盖会破坏历史；这里只写 `duplicate_suggestion` / `linked_suggestion`，改动旧案例需要用户显式操作。
5. **这和生产的面试复盘功能一样吗？** 不一样。生产需要独立表、迁移、导出/删除、审计、权限与 Agent 审批账本；本案例明确不写生产库，也未进入产品功能。

## 还没验证

真实模型抽取质量、结构化准确率、真人试学、生产持久化与审批接入均未做。合成夹具上的 10 项机器测试不能替代这些验证。
