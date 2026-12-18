# 11 · 把证据索引进 Qdrant：为什么这个索引坏了能重建

第 10 课你手算了排名融合，知道检索是怎么排出先后的。现在看这些候选从哪来——证据要先被索引进 Qdrant，检索时才能按相似度找出来。这一课做两件事：建索引，然后删掉它再重建，验证第 01 课讲的"Qdrant 是可重建索引"。

阅读约 16 分钟，动手约 20 分钟。学完你能说清索引的数据从哪来、outbox 扮演什么角色，以及为什么"索引坏了"和"业务数据坏了"严重程度完全不同。 [上一课：10 相似不等于支持](10-相似不等于支持.md) · 下一课：12 混合检索

**对应版本**：按当前 `backend/app/retrieval/service.py` 与 Qdrant 1.15.4 核对。
**对应源码**：`backend/app/retrieval/service.py::index_evidence`、`qdrant_store.py`、`backend/app/runtime/index_outbox.py`、`backend/app/api/routes/evidence.py::reindex`。
**前置**：第 10 课的 `state/ranking.json` + M1 证据库 + 本机服务。
**本篇产出**：`state/index_report.json`——一次建索引与重建的对照。

> **概念回链**：这课的"真相源 vs 可重建索引"就是 [C12 双存储：PostgreSQL 与 Qdrant](C12-双存储PostgreSQL与Qdrant.md) 讲的事；第 01 课的四层图里，"数据与知识层"的两个存储正是这里的主角。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
r = read('ranking')
print('接上第 10 课：手算第一名 =', r['top'], '（但只是线索）')
"
```

## 第 1 块：索引的数据从哪来

`retrieval/service.py::index_evidence` 的签名：

```python
async def index_evidence(
    evidence: list[Evidence], *, strict: bool = False,
) -> dict:
```

输入是 Evidence 列表——也就是你前几课写入的那些证据。它把每条证据的 `content` 转成向量，写进 Qdrant 的用户隔离集合。

关键点：**索引的输入是 Evidence，不是原始文件**。文件早在第 08 课被解析成块、去重成 Evidence 了。索引这一层只关心"已经是可引用事实的文本"。

<details>
<summary>一张图（索引链路）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart LR
    accTitle: 从 Evidence 到 Qdrant 索引的链路
    accDescr: Evidence 存于 PostgreSQL 是真相源，outbox 记录待建索引的任务，索引服务读 Evidence 生成向量写入 Qdrant；Qdrant 挂掉时 outbox 保留任务可重建。
    E["Evidence<br/>PostgreSQL 真相源"] --> O["outbox<br/>待建索引记录"]
    O --> I["index_evidence<br/>生成向量"]
    I --> Q[("Qdrant<br/>用户隔离集合")]
    Q -. "检索候选" .-> S["search_evidence"]
    E -. "重建输入" .-> I
```

**文字版**：Evidence 在 PostgreSQL；写入时同时留一条 outbox 记录；索引服务读 Evidence 生成向量写进 Qdrant；检索时从 Qdrant 拿候选。Qdrant 挂了，outbox 和 Evidence 还在，能重建。

</details>

### 代码走读：Qdrant 怎么知道"这个集合是我的"

"可重建"不只是"能再写一遍向量"，还得保证**重建出来的集合和原来的定义一致**。看 `qdrant_store.py` 的两个真实机制：

```python
# backend/app/retrieval/qdrant_store.py（节选，按当前源码核对）
def collection_phase(client, collection, fingerprint, dimension, ...):
    if not client.collection_exists(collection):
        return "missing"                      # 集合不存在
    params = client.get_collection(collection).config.params
    # ... 比对 vector 维度 ...
    rows = client.retrieve(collection, [MANIFEST_ID], with_payload=True)
    payload = rows[0].payload if rows else None
    if not payload or payload.get("fingerprint") != fingerprint:
        return "stale"                        # 定义变了，需要重建
    return payload.get("phase")
```

逐行讲：

1. **`fingerprint` 是集合定义的指纹**——通常包含 embedding 模型的维度等参数。它回答"这个集合是用什么配置建的"。
2. **`MANIFEST_ID` 是一条特殊记录**——不是证据，而是集合的"身份证"，payload 里存着 `fingerprint` 和 `phase`。
3. **`collection_phase` 返回三种状态**：`missing`（没建过）、`stale`（定义变了）、以及正常的 `phase`。`ensure_collection` 据此决定是新建、清空重建，还是直接用。

**为什么这很重要**：如果换了 embedding 模型（维度从 384 变成 768），旧集合的向量和新模型对不上，直接往里写会污染检索。指纹机制让系统能发现"定义变了"，触发重建而不是混用。**这就是"可重建"在代码层的真正含义**——不是简单的删了重来，而是能识别"该重建了"。

## 第 2 块：outbox 为什么是"可重建"的关键

第 02 课讲过 outbox 的存在理由：PostgreSQL 事务管不到 Qdrant。这里看它怎么工作。

`backend/app/runtime/index_outbox.py` 维护一张"待建索引"的表。流程是：

1. 写 Evidence 时，在同一事务里插入一条 outbox 记录；
2. 索引任务读 outbox，把对应 Evidence 索引进 Qdrant；
3. 成功后标记 outbox 完成；
4. 失败或服务中断，记录留着，下次接着处理。

**为什么能重建**：因为索引的完整输入（Evidence）+ 待办清单（outbox）都在 PostgreSQL。就算整个 Qdrant 集合被删，跑一次 reindex 就能从 Evidence 全部重建。

`evidence.py` 里有 `POST /evidence/reindex/{user_id}` 端点（第 270 行），就是干这个的。

**先预测，再核对**：

| 操作 | 预期 | 依据 |
| --- | --- | --- |
| 删掉 Qdrant 集合 | Evidence 仍在 | 真相源是 PostgreSQL |
| 跑 reindex | 索引恢复 | 从 Evidence 重建 |
| 只删 Evidence 不删索引 | 索引成了孤儿，检索应过滤掉 | `service.py::_evidence_rows` 用真实 Evidence 过滤 |

## 第 3 块：本机实验——建索引 + 重建

本项目有 reindex 端点。用合成教学账号跑一次（不碰真实数据）：

```bash
curl -X POST http://localhost:8000/api/v1/evidence/reindex/course-08
```

预期返回一个统计对象（字段以当前端点为准，通常包含处理数量）。这个端点会：

1. 读出该用户的所有 Evidence；
2. 重新生成向量写入 Qdrant；
3. 返回处理结果。

**注意边界**：这里验证的是"reindex 端点能跑通、索引能重建"这一**机器事实**。真实 Qdrant 集群的容量、并发重建的表现、大规模数据的重建时间，本课都没测。

**只改一个变量**：把 `user_id` 换成一个没有证据的账号。

| user_id | 预期 |
| --- | --- |
| `course-08`（有证据） | 重建出 N 条索引 |
| `course-empty`（无证据） | 返回 0 条，不报错 |

## 第 4 块：用户隔离——索引也不能跨用户

Qdrant 的 collection 按 `user_id` 组织（或用 payload 过滤）。`search_evidence` 强制带 `user_id`：

```python
candidates = await asyncio.to_thread(
    store.candidates, user_id=user_id, query=query, limit=limit,
)
```

而且检索结果还会用真实 Evidence 二次过滤（`_evidence_rows`），确保拿到的候选在业务库里确实存在且属于该用户。这是双层保险：索引层隔离 + 业务层校验。

**为什么重要**：如果只靠 Qdrant 隔离，一旦索引数据被污染（比如旧版本的索引没清干净），就可能检索到不属于当前用户的内容。业务层再过滤一次，堵住这个口子。

## 第 5 块：三个会让你误判"索引坏了"的失败样例

| # | 你的操作与预期 | 实际发生 | 为什么 |
| --- | --- | --- | --- |
| 1 | 删掉 Qdrant 集合，以为"证据也没了" | 检索不到候选，但 Evidence 一条不少 | 真相源在 PostgreSQL；集合只是可重建的投影。跑 reindex 就回来 |
| 2 | 换了 embedding 模型维度，直接检索，以为"索引旧了能凑合" | 报维度不匹配或结果全乱 | `collection_phase` 检测到 fingerprint 变化，标记为 `stale`，必须先重建 |
| 3 | 手动往 Qdrant 塞了一条属于别人的向量，以为"能被检索到" | 检索结果里不会出现它 | `_evidence_rows` 用真实 Evidence 二次过滤，孤儿向量被挡在业务层 |

**共同教训**：这三个样例都在考同一件事——**分清"索引层"和"业务层"**。索引能坏、能重建、能污染；业务数据是真相源。看到异常先问"是投影坏了，还是真相坏了"。

## 第 6 块：常见错误，提前绕开

1. **把 Qdrant 当真相源**：在 Qdrant 里改数据、以为改了业务事实。真相源是 PostgreSQL 的 Evidence，Qdrant 随时可被重建覆盖。
2. **以为 reindex 会重写 Evidence**：它只读 Evidence 重建向量，不碰业务数据。反过来才对。
3. **忽略 fingerprint/维度变化**：换模型不重建集合，导致检索结果对不上。看到 `stale` 就重建。
4. **只靠 Qdrant 做用户隔离**：不在业务层二次校验。索引污染时会跨用户泄漏，双层保险不能少一层。
5. **把本机 reindex 成功当"大规模可用"**：合成数据几十条跑得通，不代表真实集群百万级重建没问题。这是未验证项，要如实说。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | reindex 端点可调用、返回处理结果 | 你刚跑的命令 |
| 源码事实 | 索引输入是 Evidence、outbox 记录待办、双层用户隔离 | `retrieval/service.py`、`index_outbox.py` |
| 未验证 | 真实集群重建时间、并发索引一致性、大规模数据表现 | 本机合成数据，**未验证** |

## 本篇产物 → 被谁用

写入索引报告：

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('index_report', {
  'truth_source': 'PostgreSQL/Evidence',
  'index': 'Qdrant (rebuildable)',
  'reindex_endpoint': '/api/v1/evidence/reindex/{user_id}',
  'isolation': ['index layer by user_id','business layer re-filter']
})
print('已写入 state/index_report.json')
"
```

下一课 [12 混合检索](12-混合检索DenseSparse与RRF.md) 会把 Dense、Sparse、RRF 三件事的真实实现拼起来，并用 `--k` 和 `--drop-b` 两个实验看排序怎么变。

## 独立挑战：指纹变化时会发生什么

本课你建了 collection、看到了 fingerprint。现在做一次"改配置"实验（不用真的重建）：把 embedding 维度从当前值改成另一个值，先**预测** collection 的 phase 会变成什么、检索会不会返回旧结果。

然后回到源码，找到 fingerprint 是怎么算出来的（哪些配置进了指纹），核对你的预测。回答：**为什么指纹不一致时系统宁可说"不可用"，也不返回旧向量算出的结果？**

这题练的是"可重建"的代价：诚实标注不可用，好过返回过时数据。

## 下一步

第 12 课是全编技术密度最高的一课：你会看到两条榜怎么生成、RRF 在哪里做、k 到底是多少，以及本地回退和 Qdrant 路径为什么不是一回事。学完你能纠正网上 90% 教程里"RRF k=60"的说法。
