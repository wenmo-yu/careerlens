# 源码精读索引：从"知道概念"到"讲得清实现"

适合已了解 RAG、LangGraph、MCP 等概念，想准备中大型企业 Agent 开发岗位、需要能对着源码讲设计取舍的读者。本文**先整理索引与阅读顺序**，指向仓库里已有的技术文档和源码入口；确实缺的专题才另写。 [技术文档导航](README.md) · [学习路线选择](../tutorials/学习路线选择.md) · [架构说明](architecture.md)

## 怎么用这份索引

每个专题按同一组问题阅读：

1. 这个模块解决什么问题
2. 它在整个系统中的位置
3. 核心设计与运行流程图
4. 关键源码阅读顺序
5. 真实实现与简化教学实现的区别
6. 为什么采用这种方案
7. 有哪些局限和替代方案
8. 最小复现实验
9. 面试可能如何追问
10. 可以继续改造的方向

前 3 项大多已在[架构说明](architecture.md)与各专题文档里；这份索引的作用是**告诉你按什么顺序读、读哪几个文件、读完要能回答什么**。不要一开始就逐行读几十个文件——先沿一条执行链路走通，再回头看分支。

**结构化后台任务与持久 Agent 是两条不同执行路径**，不要混为一谈：前者是 Run/Step/Event + Worker 的业务任务，后者是带会话与长期记忆的 Agent Loop（见 S04/S07）。

## 专题索引

| 编号 | 专题 | 核心学习内容 | 主要入口 | 已有文档 |
| --- | --- | --- | --- | --- |
| S01 | 系统架构 | 模块职责、数据流、执行路径 | `docs/architecture.md`、`backend/app/main.py` | [架构](architecture.md) |
| S02 | Evidence | 导入、去重、证据生命周期 | `backend/app/services/`、`backend/app/ingestion/` | [数据与证据](data-and-evidence.md) |
| S03 | RAG | Dense、Sparse、融合与引用 | `backend/app/retrieval/` | [Agent 与检索](agent-and-retrieval.md) |
| S04 | Agent Loop | 模型调用、工具执行、循环终止 | `backend/app/runtime/agent/`、`backend/app/graph/` | [Agent 与检索](agent-and-retrieval.md) |
| S05 | 上下文与记忆 | 会话历史、Checkpoint、画像 | `backend/app/graph/`、`backend/app/models/` | [桌面与持久 Agent](desktop-and-agent.md) |
| S06 | 多 Agent | 父子任务、上下文边界、结果回传 | `backend/app/runtime/agents.py`、`backend/app/runtime/agent/` | [桌面与持久 Agent](desktop-and-agent.md) |
| S07 | 可靠运行时 | Run、Step、Event、租约、恢复 | `backend/app/runtime/`、`contracts/` | [第三阶段运行时](phase-3-runtime.md) |
| S08 | MCP 与安全 | 工具准入、审批、沙箱 | `backend/app/mcp/`、`backend/app/runtime/sandbox.py` | [接入与安全](integrations-and-security.md) |
| S09 | 桌面 Harness | daemon、CLI、IPC、进程监督 | `desktop/`、`backend/app/runtime/daemon/` | [桌面与持久 Agent](desktop-and-agent.md) |
| S10 | Agent 评测 | 评测指标、基线、回归测试 | `backend/app/evaluation/`、`eval/` | [评测与运维](evaluation-and-operations.md) |

---

## S01 · 系统架构

**先读**：[架构说明](architecture.md) 的模块图与数据流，再看 `backend/app/main.py` 的路由注册顺序。
**要能回答**：一条岗位分析请求从前端到 PostgreSQL 与 Qdrant 经过哪些服务？为什么数据库是业务真相源、Qdrant 是派生索引？
**源码顺序**：`main.py` → `api/router.py` → `core/database.py` → `models/`。
**面试追问**：数据库提交和向量索引写入不是原子事务，系统如何处理不一致？
**可改造**：画一张你自己的数据流图，标出每个模块的输入/输出和可失败点。

## S02 · Evidence

**先读**：[数据与证据](data-and-evidence.md)，理解 Evidence 是"带来源定位的最小事实单元"。
**源码顺序**：`services/source_ingestion.py`（导入）→ `services/evidence.py`（去重与合并）→ `models/` 里的证据表。
**最小实验**：导入一段含重复项的合成自述，观察去重前后的 Evidence ID 与原文定位。
**面试追问**：去重按什么判定？来源删除后引用如何失效？
**可改造**：见[A1 改造任务](../tutorials/个人作品/改造任务库.md)。

## S03 · RAG

**先读**：[Agent 与检索](agent-and-retrieval.md)。
**源码顺序**：`retrieval/service.py` → `retrieval/hybrid.py` → `retrieval/qdrant_store.py` → `services/citations.py`。
**关键事实**：Qdrant 服务端做 RRF；本地降级是 0.45 dense + 0.55 sparse + 0.25 exact_bonus 加权，**不是** RRF。教学脚本里的 k=60 是标准 RRF 练习，不是生产代码参数。
**面试追问**：引用 ID 合法是否能证明语义支持？为什么不能？
**可改造**：见[A4 改造任务](../tutorials/个人作品/改造任务库.md)。

## S04 · Agent Loop

**先读**：[Agent 与检索](agent-and-retrieval.md) 的意图路由与三道门；然后 `backend/app/graph/career.py` 的状态图定义。
**源码顺序**：`graph/career.py`（节点与条件边）→ `runtime/agent/`（模型调用与工具执行分离）→ 三道门与审批账本。
**要能回答**：模型调用和工具执行如何分离？什么情况下走 clarify 而不是硬答？写入画像为什么要"草案 → 确认"？
**面试追问**：固定拓扑路由和模型自由规划的区别是什么？你的项目为什么选前者？
**可改造**：见[A5 改造任务](../tutorials/个人作品/改造任务库.md)。

## S05 · 上下文与记忆

**先读**：[桌面与持久 Agent](desktop-and-agent.md) 的会话与记忆部分。
**源码顺序**：`models/` 里的 ConversationMessage 与画像表 → `graph/checkpoint` 相关实现 → 画像构建服务。
**关键事实**：多轮历史来自消息表，checkpoint 存的是图执行状态——两者不是一回事。
**面试追问**：为什么不能把所有历史对话都塞进上下文？新旧信息冲突怎么处理？
**可改造**：见[A7 改造任务](../tutorials/个人作品/改造任务库.md)。

## S06 · 多 Agent

**先读**：[桌面与持久 Agent](desktop-and-agent.md) 的 specialist 与 Coordinator 部分。
**源码顺序**：`runtime/agents.py` → `runtime/agent/` 的任务分派与结果回传。
**关键事实**：对话是固定拓扑路由；异步任务里是固定映射的 specialist + Coordinator，**不是**自主多 Agent 协作。
**面试追问**：上下文边界怎么划？子任务结果如何回传并校验？
**可改造**：见[A5/A6 改造任务](../tutorials/个人作品/改造任务库.md)。

## S07 · 可靠运行时

**先读**：[第三阶段运行时](phase-3-runtime.md)。**注意**：这里讲的是结构化后台任务，不是持久 Agent 会话。
**源码顺序**：`runtime/store.py`（数据模型）→ `runtime/worker.py`（租约与执行）→ 幂等键与 fencing 相关代码 → SSE 持久 seq。
**最小实验**：重复提交同一 request_key、执行中取消、Worker 租约过期三个场景，观察状态迁移。
**面试追问**：幂等键防什么？fencing token 防什么？取消后事件怎么收尾？
**可改造**：见[A6 改造任务](../tutorials/个人作品/改造任务库.md)。

## S08 · MCP 与安全

**先读**：[接入与安全](integrations-and-security.md)。
**源码顺序**：`mcp/`（连接器准入）→ `runtime/agent/`（工具调用）→ `runtime/sandbox.py`（Windows AppContainer）→ 审批账本。
**关键事实**：只读工具也要走准入；沙箱是 Windows 平台能力，不能写成全平台已验证。
**面试追问**：Prompt Injection / 间接注入怎么防？超时与拒绝如何留痕？
**可改造**：见[A8 改造任务](../tutorials/个人作品/改造任务库.md)。

## S09 · 桌面 Harness

**先读**：[桌面与持久 Agent](desktop-and-agent.md) 与 `desktop/README.md`。
**源码顺序**：`desktop/`（Tauri Host）→ `backend/app/runtime/daemon/`（进程监督）→ Agent CLI → Runtime JSONL 双向 RPC。
**关键事实**：Runtime JSONL 是自定义双向 RPC，不兼容 ACP；daemon 管进程监督，不生成回答。
**面试追问**：Tauri、daemon、CLI、FastAPI 之间怎么通信？为什么把进程边界划在状态权威上？
**可改造**：见[A8 改造任务](../tutorials/个人作品/改造任务库.md)。

## S10 · Agent 评测

**先读**：[评测与运维](evaluation-and-operations.md) 与 `eval/README.md`。
**源码顺序**：`backend/app/evaluation/` → `eval/datasets/` → `eval/baselines/`。
**关键事实**：合成集上的 F1、Recall@5、Supported Claim Rate 是已跑的；MRR/NDCG/Faithfulness 等**没有**实测记录，不要照说。
**面试追问**：怎么用评测证明一次改造真的有效？为什么不能提前填漂亮数据？
**可改造**：见[A4/A6 改造任务](../tutorials/个人作品/改造任务库.md)与[评测实验](evaluation-experiments.md)。

## 未验证边界

- 本索引是阅读顺序建议，**不代替逐课学习**；每个专题的"最小实验"需要你自己跑。
- 真实模型质量、真人试学与生产环境并发验收尚未执行，文档中的相关结论一律标注未验证。
