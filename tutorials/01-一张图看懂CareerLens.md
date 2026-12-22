# 01 · 一张图看懂 CareerLens：谁跟谁说话，数据存在哪

林澈打开 CareerLens 的工作台，导入一段自述，等一会儿拿到岗位分析。他看到页面上写着"证据""画像""缺口""可重建索引"这些词，但不清楚它们分别是系统里的什么东西，也不确定结论存在了哪里。这一课先不写代码，只回答一个问题：**这个系统由哪几块组成，数据存在哪，谁跟谁说话。**

阅读约 20 分钟，动手约 8 分钟。学完你能画出一张四层结构图，说清两个存储的分工，把每层对上一个真实代码文件，并判断"索引坏了"和"业务数据坏了"哪个更严重。 [下一课：一条请求走完全链](02-一条请求走完全链.md)

**对应版本**：结构按当前仓库 `docs/architecture.md` 与工作台骨架核对。
**对应源码**：`docs/architecture.md`、`frontend/app/(product)/workspace/page.tsx`、`backend/app/api/router.py`、`backend/app/graph/career.py`、`backend/app/models/evidence.py`、`backend/app/retrieval/`。
**前置**：无。这是全书第一课。建议先读[概念篇 C00 导读](C00-概念篇导读.md)建立术语；没读过也能学，遇到不懂的词回概念篇查。
**本篇产出**：`state/overview.json`——你自己填的一份"四层 + 两存储"对照表。

---

## 先看成品：系统长什么样

CareerLens 是一个**个人职业画像与求职决策应用**，不是自主执行的多智能体平台。它把你授权的材料变成可追溯的 Evidence，再分别服务于画像、岗位匹配、报告和对话。官网也有一页专门讲这件事：[系统设计](https://wenmo-yu.github.io/careerlens/#/architecture)。

<details>
<summary>看一眼系统设计页面</summary>

![CareerLens 系统设计页面：从证据、检索到报告与对话的分层结构](../docs/assets/architecture.jpg)

图上把系统分成四层。先记住这四个名字，下面逐层拆开：交互层（Next.js）、服务层（FastAPI + MCP）、决策层（Domain + LangGraph）、数据层（PostgreSQL + Qdrant）。

</details>

## 一张地图：四层 + 两个存储

| 层 | 它负责什么 | 代码入口 | 一句话记忆 |
| --- | --- | --- | --- |
| Web 交互 | 导入、画像、岗位、报告、对话、评测的页面 | `frontend/components/career-workspace.tsx` | 用户看到和点到的地方 |
| API 服务 | 请求校验、鉴权、HTTP 路由 | `backend/app/api/` | 门禁与入口，不装业务规则 |
| Domain 决策 | Evidence、画像修正、岗位分析、报告、隐私 | `backend/app/services/` | 真正干活的规则在这里 |
| Agent 对话 | 按意图分流到证据问答、岗位缺口、画像提示 | `backend/app/graph/career.py` | 有限分支，不是自由发挥 |
| Retrieval 检索 | 用户范围内的 Dense + Sparse 检索与本地降级 | `backend/app/retrieval/` | 找原文，不替你下结论 |
| Runtime 运行时 | Run/Step/Event、Worker 租约、幂等、SSE、索引补偿 | `backend/app/runtime/` | 让长任务可靠地跑完 |
| Persistence 存储 | 业务模型与向量索引 | `backend/app/models/`、`backend/migrations/` | 两个存储，一个真相源 |

<details>
<summary>一张图（文字版在下面）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: CareerLens 四层结构与两个存储
    accDescr: 浏览器工作台经 FastAPI 与 MCP 调用共享业务服务，业务服务读写 PostgreSQL 与 Qdrant；LangGraph 走意图分流，Worker 执行后台 Run 并写回业务库，索引通过 outbox 从 Evidence 重建。
    W["Web 工作台<br/>Next.js"] --> API["API 服务<br/>FastAPI + MCP"]
    API --> D["Domain 决策<br/>services + LangGraph"]
    D --> PG[("PostgreSQL<br/>业务真相源")]
    D --> R["Retrieval 检索"]
    R --> Q[("Qdrant<br/>可重建索引")]
    PG --> RT["Runtime<br/>Run / Worker / SSE"]
    RT --> PG
    PG -. "outbox 重建" .-> Q
```

**文字版**：浏览器工作台把请求交给 FastAPI 和 MCP，两者共用同一套业务服务；业务服务读写 PostgreSQL（业务真相源）和 Qdrant（可重建的检索索引）；LangGraph 在对话里做意图分流；后台 Run 由 Worker 执行并写回业务库；索引通过 outbox 从 Evidence 重建。

</details>

## 第 1 块：两个存储，只有一个是真相源

这是整门课最重要的一条边界，先在这里立住，后面每一章都会回到它。

| 存储 | 存什么 | 坏了会怎样 | 能不能重建 |
| --- | --- | --- | --- |
| **PostgreSQL** | Evidence、画像、岗位分析、报告、Run/Event、会话、审批 | 业务事实丢失，系统无法工作 | **不能简单重建**——这是真相源 |
| **Qdrant** | 证据的向量索引（Dense + Sparse） | 检索结果为空或变差 | **能**——从 PostgreSQL 的 Evidence 通过 outbox 重建 |

`docs/architecture.md` 的原话是："PostgreSQL 是业务数据源，Qdrant 是可从 Evidence 重建的检索索引。" 这个分离带来两个性质：索引坏了能重建；业务数据只有一个真相来源，不会出现两份数据互相打架。

**先预测，再核对**：

| 要判断什么 | 先写下你的答案 | 核对 |
| --- | --- | --- |
| 删掉 Qdrant 集合，证据还在吗 | 在，Evidence 在 PostgreSQL | `docs/architecture.md` 数据与索引分离 |
| 删掉 PostgreSQL 的 Evidence，索引能自己补回来吗 | 不能，索引是从 Evidence 派生的 | outbox 方向是 PG → Qdrant，不是反向 |
| 岗位分析的结论存在哪 | 业务库，不是页面内存、不是向量库 | `backend/app/models/job_analysis.py` |

## 第 2 块：四条信任边界

系统架构页把边界写成四条，它们决定了后面很多课的设计：

1. **按用户隔离**：检索用 `user_id` 过滤，HTTP 与 MCP 令牌限制资源归属与 scope。
2. **变更要人工确认**：长期画像的修正先生成草案，用户批准后才写入，对话不直接改长期画像。
3. **数据可带走也可删除**：提供数据导出、单条 Evidence 删除、账号清理与审计。
4. **诚实标注基线**：默认 Hash Embedding 与 Demo Provider 是为了可复现；合成评测不等于真实业务准确率。

第 4 条会反复出现：这门课里"机器验证通过"和"真人/真实模型已验收"是两回事，教程不会混着说。

## 第 3 块：从目录到代码——每层挑一个真实文件

上面的表格给了每层一个目录，但"目录"和"代码"之间还隔一层。这一块把每层落实到一个你能打开的文件，这样后面读到某段代码时，你知道它在整张图的哪个位置。

**交互层** → `frontend/components/career-workspace.tsx`。这是工作台主页面，导入材料、看画像、问问题都从这里发起。它不装业务规则，只负责把用户动作变成 API 请求、把结果显示出来。

**API 层** → `backend/app/api/router.py`。打开它你会看到一长串 `include_router`：

```python
router.include_router(evidence.router, prefix="/evidence", tags=["evidence"])
router.include_router(profile.router, prefix="/profiles", tags=["profiles"])
router.include_router(jobs.router, prefix="/jobs", tags=["jobs"])
router.include_router(chat.router, prefix="/chat", tags=["chat"])
router.include_router(reports.router, prefix="/reports", tags=["reports"])
router.include_router(runs.router, prefix="/runs", tags=["runs"])
```

这就是"API 层不装业务规则"的证据——这个文件只做一件事：把 URL 前缀映射到对应的路由模块。真正的逻辑在 `evidence.py`、`profile.py` 这些被挂载的模块里。

**Domain 层** → `backend/app/services/`。这里才是"真正干活"的地方。第 06 课你会读 `services/evidence.py`，看一段文本怎么变成证据；第 18 课读 `services/profile.py`，看画像怎么从证据重建。

**Agent 对话** → `backend/app/graph/career.py`。这是一个 LangGraph 状态图，按用户意图分流到"证据问答/岗位缺口/画像提示"几个分支。概念篇 [C01](C01-Agent到底是什么.md)讲的"谁决定下一步"，在这份代码里就是节点函数加条件边——不是自由发挥。

**Retrieval 检索** → `backend/app/retrieval/`。`service.py` 是检索入口，`hybrid.py` 做 Dense+Sparse 融合，`qdrant_store.py` 管向量库。它只负责"找原文"，不替你下结论——这条边界在 [C04](C04-RAG与检索.md)和 [C08](C08-混合检索与排名融合.md)展开。

**Runtime 运行时** → `backend/app/runtime/`。`agent/store.py` 管 Run/Step/Event，`worker.py` 执行后台任务。C14/C15 讲的 Run 和幂等就落在这里。

**Persistence 存储** → `backend/app/models/evidence.py` 里能看到真相源的样子：

```python
class Evidence(Base):
    __tablename__ = "evidence"
    id: Mapped[str] = ...           # 证据主键
    user_id: Mapped[str] = ...      # 用户隔离
    content_hash: Mapped[str | None] = ...
    __table_args__ = (
        Index("ix_evidence_user_hash", "user_id", "content_hash", unique=True),
    )
```

那个 `unique=True` 的索引就是 [C05](C05-数据模型大白话.md)讲的去重键——"一张图看懂"里的抽象概念，在代码里就是这一行。

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"13px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":18,"rankSpacing":24,"curve":"basis"}}}%%
flowchart LR
    L["四层结构"] --> F["每层一个真实文件"]
    F --> W["workspace/page.tsx<br/>交互"]
    F --> A["api/router.py<br/>路由映射"]
    F --> D["services/evidence.py<br/>业务规则"]
    F --> G["graph/career.py<br/>意图分流"]
    F --> P["models/evidence.py<br/>真相源"]
```

读图抓一条：**看一个系统，先记住每层对应哪个文件，之后所有细节都能归位**。这就是为什么第一课要做"目录到代码"的映射，而不是只给一张漂亮的架构图。

## 只改一个变量，再跑一次

这一课没有服务调用，只做一个"换视角"的小实验：把系统图换成从数据流动方向看，而不是从技术分层看。

**固定输入**：上面那张四层图。
**只改的变量**：观察角度——从"哪层调哪层"改成"一条结论从哪来"。

| 观察角度 | 你看到的东西 | 说明 |
| --- | --- | --- |
| 分层视角 | Web → API → Domain → Storage | 适合理解代码放在哪 |
| 数据流视角 | 授权材料 → Evidence → 画像/检索 → 结论 | 适合理解"结论能追回原文" |

两种视角都对，但不能混：说"结论存在 Qdrant"就是把分层和存储搞混了。

## 先预测，再核对——三个判断题

这一课不连服务，用三个判断题检验你是否真的理解了边界。先写下答案，再核对。

**判断 1**：用户问"我的技能画像存在哪"，答"存在 Qdrant 的向量里"。对吗？

- **不对**。画像写在 PostgreSQL 的业务表里，Qdrant 只存证据的向量索引。把画像说成向量，就是把"存储"和"检索辅助"搞混了。依据：`backend/app/profile/` 与 `backend/app/models/` 里的画像表在业务库。

**判断 2**：删掉 Qdrant 集合后，系统还能导入新材料、生成报告吗？

- **能**。导入和报告生成走 PostgreSQL 和业务服务，不依赖向量索引。受影响的是"相似性检索"这一路——结果为空或退化到本地模式。这正是 [C12](C12-双存储PostgreSQL与Qdrant.md)讲的"可重建"。

**判断 3**：删掉 PostgreSQL 里的 Evidence 表，能从 Qdrant 恢复吗？

- **不能**。Qdrant 里只有向量和定位信息，没有完整原文；索引方向是 PostgreSQL → Qdrant，不是反向。真相源没了就是没了——这就是为什么它叫"真相源"。

| 判断 | 正确答案 | 依据 |
| --- | --- | --- |
| 画像存在 Qdrant？ | 错，在 PostgreSQL | 画像表在业务库 |
| 删 Qdrant 后还能导入？ | 能，只影响检索 | 索引可重建 |
| 删 Evidence 能从索引恢复？ | 不能 | outbox 方向 PG→Qdrant |

## 常见错误，提前绕开

1. **把"四层"当成四个独立系统**：层是代码职责的划分，不是四个要分别部署的服务。Web 和 API、Domain 在同一个仓库里。
2. **以为 Qdrant 是第二个数据库**：它是可重建的检索索引，不是事实来源。真正的证据在 PostgreSQL 的 `evidence` 表。
3. **把 Agent 对话想成"通用大模型随便聊"**：`graph/career.py` 是有限分支的意图分流，不是自由发挥。边界在 [C01](C01-Agent到底是什么.md)。
4. **把"架构图正确"当成"系统可用"**：这张图来自 `docs/architecture.md`，是设计描述；它不等于真实部署已验收。教程始终区分这两者。
5. **跳过 state 产出**：`state/overview.json` 会被第 02 课读取。不写它，下一课会提示"先跑第 01 课"。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码与文档事实 | 四层结构、两个存储分工、四条信任边界 | `docs/architecture.md`、架构页源码 |
| 你的推演 | 索引可重建、业务数据不可简单重建 | 从 outbox 方向推导，不是本机实测 |
| 未验证 | 真实部署形态、真实模型质量、真人是否看得懂这张图 | 本课没有连服务、没有真人试学，**未验证** |

## 本篇产物 → 被谁用

把你的四层对照表写入 `state/overview.json`（需要 Python 3.11+ 和本仓库代码，在仓库根目录运行；还没准备环境先看[按系统准备 Python](旧版/上手/12-Python准备.md)）：

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('overview', {
  'layers': ['Web', 'API', 'Domain+Agent', 'Persistence'],
  'truth_source': 'PostgreSQL',
  'rebuildable_index': 'Qdrant',
  'boundaries': ['user isolation','manual confirmation','export & delete','honest baseline']
})
print('已写入 state/overview.json')
"
```

下一课 [02 一条请求走完全链](02-一条请求走完全链.md) 会读这份 overview，把静态的四层图变成"一条请求实际经过哪些步骤"。

## 独立挑战：给四层图加一条真实请求

把开头的四层图（页面 / API / 处理 / 存储）打印或在纸上画出来。现在拿第 02 课要走的"上传自述"请求，在这张图上用笔描出它经过的每一层，并在每层旁写一句话：这一层**产生或读取**了什么数据？

做完后回答三个问题：
1. 用户点"导入"后，文字最先落在哪一层、哪个存储？
2. 检索时，Qdrant 返回的候选为什么还要回 PostgreSQL 取原文？（提示：向量里没有完整原文）
3. 如果"处理层"整个换成另一个框架，页面层和存储层要不要跟着改？

这三问的答案能在图上指出来，才算真正看懂了"谁跟谁说话、数据存在哪"。核对入口：每层对应的真实代码文件在本课"对应源码"里。

## 下一步

第 02 课沿一条真实请求——上传自述到拿到结果——走一遍全链，标出每一步的 HTTP 方法、写入的表和事件。你会第一次看到"为什么要有 outbox"和"为什么 SSE 用持久序号"。
