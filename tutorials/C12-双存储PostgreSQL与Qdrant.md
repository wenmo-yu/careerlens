# C12 · 双存储：PostgreSQL 是真相源，Qdrant 可重建

**只用浏览器。** 阅读约 16–20 分钟。学完你能回答一个常被问错的问题："证据既存在数据库又存在向量库，改了以后要改几处？"——并且能说清为什么 CareerLens 敢把其中一处叫作"可重建"。

## 一个让人冒冷汗的问题

假设你导入了 100 份材料，系统把它们切成 3000 个证据块，同时写进了两个地方：

- **PostgreSQL**：关系库，存证据原文、ID、用户、来源。
- **Qdrant**：向量库，存每块的 embedding，供相似性检索。

现在你改了 embedding 模型（比如从 768 维换成 1024 维）。问：这 3000 块要人工迁移吗？旧的向量还有效吗？

如果答案是"两种存储都要小心翼翼地同步迁移"，这个系统就很难维护。CareerLens 的设计是：**只把 PostgreSQL 当真相源，Qdrant 里的一切都可以删掉重来**。这一课讲清这个分工为什么成立，以及"可重建"的代价是什么。

## 两个库各自管什么

| 维度 | PostgreSQL | Qdrant |
| --- | --- | --- |
| 存什么 | 证据原文、ID、用户、画像、报告、Run、审批 | 证据块的向量与少量定位信息 |
| 谁来写 | 业务 API，跟着用户操作实时写 | 索引流程，从 PostgreSQL 读原文算出来 |
| 丢了会怎样 | 用户数据真的丢了，不可恢复 | 删掉重建即可，原文还在 PostgreSQL |
| 一致性要求 | 必须强一致 | 可以落后、可以重建 |
| 类比 | 档案室的原件 | 为快速查找做的索引卡片 |

一句话：**PostgreSQL 记事实，Qdrant 记"这件事在向量空间里的位置"**。位置算错了重算就是，事实不能丢。

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":24,"rankSpacing":30,"curve":"basis"}}}%%
flowchart LR
    U["用户导入材料"] --> P[("PostgreSQL<br/>证据原文 · 真相源")]
    P -->|读取原文| I["索引流程<br/>切块 + 嵌入"]
    I --> Q[("Qdrant<br/>向量 · 可重建")]
    Q -->|相似性检索| R["候选证据块"]
    R -->|用 ID 回查| P
    style P fill:#eaf6f1,stroke:#60a28d,color:#143f36
    style Q fill:#edf3fc,stroke:#7188a8,color:#1c3858
```

读图抓一条实线箭头的循环：**检索从 Qdrant 找到候选，但拿到的是 ID；真正的原文要回 PostgreSQL 取**。这就是为什么向量库里的东西删了不可怕——它只是"快速找到 ID"的辅助结构。

## "可重建"到底意味着什么

`backend/app/services/knowledge.py` 开头写着一句设计说明："no rebuild, no dual build-state"——查询时调用方自由选择模式，不维护双构建状态。配合 Qdrant 的 `collection_phase` 与 fingerprint 机制，实际语义是：

1. 每个 collection 带一个 **fingerprint**（指纹），由 embedding 配置和维度算出。
2. 如果现有 collection 的指纹和当前配置不一致，索引处于 `building`/不兼容状态，不会被当成可用结果。
3. 由于原文都在 PostgreSQL，重建 collection 只是重新跑一遍"读原文→切块→嵌入→写入"。

所以"改了 embedding 模型"的答案是：**旧向量作废，按新指纹重建 collection，用户数据一点没动**。

这不是理论。CareerLens 还实现了**本地回退**：当 Qdrant 不可用时，检索退化到基于 PostgreSQL 的本地模式。主线 [13 本地回退与三种模式](13-本地回退与三种模式.md) 会让你亲手把 Qdrant 停掉，看系统怎么继续工作。

## 先预测，再核对

**预测**：如果 Qdrant 整个被删空，用户之前导入的证据还在吗？画像和报告还在吗？

- A. 全没了，因为检索依赖向量库
- B. 证据和画像还在，但检索会退化或需要先重建
- C. 只有报告没了

**核对**：选 B。证据原文、画像、报告都存在 PostgreSQL，与 Qdrant 无关。Qdrant 空了只影响"相似性检索"这一条路——系统要么走本地回退，要么等索引重建。这个判断不是猜的，看两个库的写入方就知道：业务 API 写 PostgreSQL，索引流程写 Qdrant。

**延伸预测**：那为什么还要 Qdrant？直接用 PostgreSQL 做关键词检索不行吗？——可以，但只能做"词面匹配"。卡片 B（"收藏了 Kubernetes 教程"）和一句"想学 Kubernetes"在词面上高度重合，纯关键词会把 B 排前面，重演 C02 的错误。向量检索提供的是"语义接近"这一路信号，和关键词路融合后才更可靠。这是 [C08](C08-混合检索与排名融合.md) 的主题。

## 一个常见误解

> "Qdrant 里存的是证据，所以它是第二个数据库。"

错。Qdrant 里存的是**证据块的向量表示和定位信息**，不是证据本身。你无法从 Qdrant 恢复一段被误删的原文——那里没有完整原文。真正的证据在 PostgreSQL 的 `evidence` 表里，带 `id`、`user_id`、`content_hash`，且 `(user_id, content_hash)` 是唯一索引（同一人同一内容只存一份，见 [C05](C05-数据模型大白话.md)）。

记住这个区分，你就不会在面试里把"向量数据库"说成"另一个真相源"。

## 能证明什么 / 不能证明什么

| 层次 | 判断 |
| --- | --- |
| **机器验证** | `evidence` 表有 `(user_id, content_hash)` 唯一索引；Qdrant collection 带 fingerprint 与 phase；本地回退模式存在——均可在源码核对。 |
| **源码推算** | "Qdrant 可删空重建"由"原文只在 PostgreSQL"这一事实推出；索引流程是单向的 PostgreSQL→Qdrant。 |
| **未验证** | 生产环境大规模重建索引的耗时、资源占用与在线影响，没有实测数据；真人是否能正确判断"该重建还是该回退"，未做评测。 |

## 本篇产物 → 被谁用

你带走了**真相源 vs 可重建**的判断框架：

- 主线 [11 把证据索引进 Qdrant](11-把证据索引进Qdrant.md) 会让你亲手建 collection、看 fingerprint；
- 主线 [13 本地回退与三种模式](13-本地回退与三种模式.md) 会让你把 Qdrant 停掉，验证"可重建"不是口号；
- 主线 [06 写入第一条证据](06-写入第一条证据.md) 与 [07 去重与来源合并](07-去重与来源合并.md) 会落到 PostgreSQL 那一侧。

## 下一步

下一课 [C13 分块、向量与相似度](C13-分块与向量相似度.md)： PostgreSQL 的原文怎样切成块、块怎样变成向量、两条向量怎样算出"接近"——把这一课里被当作黑盒的"索引流程"拆开。
