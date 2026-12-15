# 源码精读索引：从"知道概念"到"讲得清实现"

适合已了解 RAG、LangGraph、MCP 等概念，想准备中大型企业 Agent 开发岗位、需要能对着源码讲设计取舍的读者。本文**先整理索引与阅读顺序**，指向仓库里已有的技术文档和源码入口；确实缺的专题才另写。 [技术文档导航](README.md) · [学习路线选择](../tutorials/学习路线选择.md) · [架构说明](architecture.md)

## 怎么用这份索引

每个专题统一按 10 个问题展开：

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

前几项在[架构说明](architecture.md)与各专题文档里也有；这份索引的作用是**告诉你按什么顺序读、读哪几个文件、读完要能回答什么**。不要一开始就逐行读几十个文件——先沿一条执行链路走通，再回头看分支。

**结构化后台任务与持久 Agent 是两条不同执行路径**，不要混为一谈：前者是 Run/Step/Event + Worker 的业务任务（S07），后者是带会话与长期记忆的 Agent Loop（S04/S05）。文中的"最小复现实验"都需你自己跑，本索引不代跑、不预填结果。

## 专题索引

| 编号 | 专题 | 核心学习内容 | 主要入口 | 已有文档 |
| --- | --- | --- | --- | --- |
| S01 | 系统架构 | 模块职责、数据流、执行路径 | `docs/architecture.md`、`backend/app/main.py` | [架构](architecture.md) |
| S02 | Evidence | 导入、去重、证据生命周期 | `backend/app/services/` | [数据与证据](data-and-evidence.md) |
| S03 | RAG | Dense、Sparse、融合与引用 | `backend/app/retrieval/` | [Agent 与检索](agent-and-retrieval.md) |
| S04 | Agent Loop | 模型调用、工具执行、循环终止 | `backend/app/graph/`、`backend/app/runtime/agent/` | [Agent 与检索](agent-and-retrieval.md) |
| S05 | 上下文与记忆 | 会话历史、Checkpoint、画像 | `backend/app/graph/`、`backend/app/models/` | [桌面与持久 Agent](desktop-and-agent.md) |
| S06 | 多 Agent | 父子任务、上下文边界、结果回传 | `backend/app/runtime/agents.py` | [桌面与持久 Agent](desktop-and-agent.md) |
| S07 | 可靠运行时 | Run、Step、Event、租约、恢复 | `backend/app/runtime/store.py`、`worker.py` | [第三阶段运行时](phase-3-runtime.md) |
| S08 | MCP 与安全 | 工具准入、审批、沙箱 | `backend/app/mcp/`、`backend/app/runtime/sandbox.py` | [接入与安全](integrations-and-security.md) |
| S09 | 桌面 Harness | daemon、CLI、IPC、进程监督 | `desktop/`、`backend/app/runtime/daemon/` | [桌面与持久 Agent](desktop-and-agent.md) |
| S10 | Agent 评测 | 评测指标、基线、回归测试 | `backend/app/evaluation/`、`eval/` | [评测与运维](evaluation-and-operations.md) |

## 读生产源码前先跑一遍教学桥接

如果还没写过 HTTP、持久化、事件流和工具协议，先做 [`examples/tutorials/course/bridge/`](../examples/tutorials/course/bridge/README.md) 的 B1–B6。它用同一个 Agent Loop 补工程层，读完再看生产实现能对上位置：

| 桥接阶段 | 生产入口 |
| --- | --- |
| B1 HTTP 与校验 | `backend/app/api/`、`schemas/` |
| B2 会话持久化 | `backend/app/models/`、Alembic 迁移 |
| B3 检索适配 | `backend/app/retrieval/` |
| B4 事件流 | `backend/app/runtime/`（Run/Step/Event、SSE、续订） |
| B5 MCP | `backend/app/mcp/`、`runtime/sandbox.py` |
| B6 容器 | `docker-compose.yml` 与生产部署说明 |

> 持久 Agent 的生产入口是 `backend/app/runtime/agent/`（Scheduler + Python CLI）；`agent-runtime/` 的 TypeScript Core 是 M0 协议原型，不能当作生产运行时阅读或接入。五个执行入口的职责对照见[系统架构](architecture.md#执行路径与责任)。

---

## S01 · 系统架构

**1. 解决什么问题**：把一个"职业分析 Agent"拆成可独立演进的模块——前端交互、业务服务、检索、图执行、后台任务、桌面宿主，避免单体互相拖累。

**2. 系统位置**：`backend/app/main.py` 是后端入口，注册各 API 路由；数据库是业务事实源，Qdrant 是派生索引。

**3. 核心设计**：请求从前端 → FastAPI 路由 → 业务服务（Evidence/画像/匹配）→ 需要检索时查 Qdrant（失败回本地）→ 需要长流程时落 Run/Step/Event 由 Worker 执行 → SSE 推事件回前端。链条见[架构说明](architecture.md)的模块图。

```text
前端 → FastAPI 路由 → 业务服务 → PostgreSQL(事实源)
                          │           └─ 索引 outbox → Qdrant(派生)
                          ├─ 检索: Qdrant RRF → 回退本地 hybrid
                          └─ 长任务: Run/Step/Event → Worker → SSE
```

**4. 源码顺序**：`backend/app/main.py` → `api/router.py` → `core/database.py` → `models/` → `services/`。

**5. 真实 vs 教学**：完整项目用 PostgreSQL + Qdrant + 独立 Worker；教学版 `my-careerlens` 用 Python 标准库 + JSON 文件，单进程、无并发。

**6. 为何这样**：业务状态必须可事务回滚、可审计，所以放数据库；向量索引可重建，所以当派生状态，不追求与数据库强一致。

**7. 局限与替代**：索引与库非原子，靠 outbox 补偿和 reindex 修复，不是永远一致。替代方案是把向量库当主存储，但会失去事务与审计能力。

**8. 最小实验**：导入一条 Evidence，观察数据库记录与 Qdrant 索引的先后；手动删掉索引点，看 reindex 如何恢复。

**9. 面试追问**：为什么数据库是事实源、Qdrant 是派生？DB 提交成功但索引写失败会怎样？

**10. 可改造**：画一张你自己的数据流图，标出每个模块的输入/输出和可失败点，见[A1](../tutorials/个人作品/改造任务库.md)。

## S02 · Evidence

**1. 解决什么问题**：把简历、自述、JD 等原始材料变成"带来源定位、可回查、可去重"的最小事实单元，让后续结论有据可依。

**2. 系统位置**：导入层产出 Evidence，画像层从 Evidence 抽取条目，检索层按 Evidence 建索引，引用校验按 Evidence ID 核对。

**3. 核心设计**：导入 → 分块 → 去重合并 → 落库带 `source_name`/原文定位 → 建索引（outbox）→ 生命周期结束标记来源删除。详见[数据与证据](data-and-evidence.md)。

**4. 源码顺序**：`services/source_ingestion.py`（导入）→ `services/evidence.py`（去重与合并）→ `models/` 里的证据表 → `api/routes/evidence.py`（导入与回查）。

**5. 真实 vs 教学**：完整项目支持 PDF/DOCX/XLSX/CSV/HTML/ZIP 等多种格式与去重；教学版只用纯文本 + 确定性分块。

**6. 为何这样**：把"事实"与"推断"分开，Evidence 只存原文事实，画像条目才做抽取，避免模型幻觉直接写进事实层。

**7. 局限与替代**：去重按规则判定，跨格式语义重复可能漏判；替代是用向量相似度去重，但会引入阈值调参和误合并风险。

**8. 最小实验**：导入一段含重复项的自述，观察去重前后的 Evidence ID 与原文定位是否仍可回查。

**9. 面试追问**：去重按什么判定？来源删除后引用如何失效？为什么不把抽取结论直接写进 Evidence？

**10. 可改造**：见[A1 复杂文档解析](../tutorials/个人作品/改造任务库.md)。

## S03 · RAG

**1. 解决什么问题**：从大量证据里按问题召回相关项，并按可信顺序排列，同时给出可校验的引用。

**2. 系统位置**：接在 Evidence 之后、画像与回答之前；是"找得到"这一环，不等于"答得对"。

**3. 核心设计**：Qdrant 路径用 Dense + Sparse 两路 `prefetch`，由服务端 `Fusion.RRF` 融合，再过重排（`lexical-v1` 或选配 CrossEncoder），带 `user_id` 过滤。本地回退（`hybrid.py`）也在本地做 RRF：词频余弦、稀有词 IDF、整句命中三路各自排名后按 `1/(60+rank)` 累加。诊断字段标 `backend`、`fusion`、`reranker`、`fallback`。

```text
query → Dense 向量 ─┐
                   ├→ Qdrant RRF 融合 → 重排 → Top-K → 引用校验
       Sparse 向量 ─┘         │
                  失败/空 → 本地 hybrid 三路 RRF(1/(60+rank))
```

**4. 源码顺序**：`retrieval/service.py`（总入口与回退决策）→ `qdrant_store.py`（服务端 RRF）→ `hybrid.py`（本地 RRF）→ `providers.py`（向量提供器）→ `services/citations.py`（引用校验）。

**5. 真实 vs 教学**：完整项目默认 384 维确定性 Hash Embedding（可复现、无密钥），选配 Qwen Embedding；教学版只做确定性的词频/稀有词打分，没有向量库。

**6. 为何这样**：RRF 按名次融合、绕开不同分数的尺度问题；默认 Hash 向量让无密钥环境也能跑通并复现。

**7. 局限与替代**：Hash 向量不是真语义，语义相近但用词不同的召回会弱；换成训练 Embedding 提升语义但引入密钥、成本与不确定性。稀疏侧是哈希 token + IDF，**不是完整 BM25**。

**8. 最小实验**：固定同一问题与材料，对比 Qdrant 路径与本地回退的 `fusion`/`reranker` 诊断和 Top-K；换不同分块长度看召回变化。见[评测实验](./evaluation-experiments.md)。

**9. 面试追问**：RRF 为什么看名次不看分数？引用 ID 合法能证明语义支持吗？本地回退和 Qdrant 路径差异在哪？

**10. 可改造**：见[A4 RAG 检索质量](../tutorials/个人作品/改造任务库.md)。

## S04 · Agent Loop

**1. 解决什么问题**：让模型在受控拓扑里完成"理解意图 → 检索 → 校验 → 回答/澄清/写入引导"，而不是自由规划导致不可控。

**2. 系统位置**：对话主链路的编排层，调用检索、引用校验、画像服务和工具，但写入走独立 API。

**3. 核心设计**：`graph/career.py` 定义状态图与条件边，含 `clarify` 节点；意图不明或证据不足时走澄清，而不是硬答。写入画像是"草案 → 确认"两步，聊天只给引导。模型调用与工具执行分离在 `runtime/agent/`。

**4. 源码顺序**：`graph/career.py`（节点与条件边）→ `runtime/agent/model.py`（模型调用）→ `runtime/agent/tools.py`（工具执行）→ 三道门与审批账本。

**5. 真实 vs 教学**：完整项目有状态图、条件路由、工具权限与审批；教学版是线性函数，没有分支和工具。

**6. 为何这样**：固定拓扑可预测、可测试、可审计；对求职场景，"不乱答"比"能自由规划"更重要。

**7. 局限与替代**：固定拓扑对复杂多步任务不够灵活；替代是模型自主规划，但会带来不可复现和权限失控风险。

**8. 最小实验**：输入一个意图模糊的问题，观察是否走 `clarify`；再输入一个有证据的问题，观察回答与引用。

**9. 面试追问**：固定拓扑和模型自由规划的区别？什么情况下走 clarify？为什么写入画像要"草案 → 确认"？

**10. 可改造**：见[A5 面试复盘 Agent](../tutorials/个人作品/改造任务库.md)。

## S05 · 上下文与记忆

**1. 解决什么问题**：让多轮对话有历史、让图执行可续跑、让画像长期积累，同时把三者分开管理。

**2. 系统位置**：横跨图执行（checkpoint）、对话表（消息历史）与画像表（长期事实）。

**3. 核心设计**：多轮历史来自 `ConversationMessage` 消息表；checkpoint（`graph/checkpoint.py`）存的是图执行状态，用于续跑；画像条目是抽取后的长期事实，挂 Evidence ID。三者不是一回事。
**运行时补充**：`runtime/agent/context.py` 再把消息装配成模型输入：默认 48,000 字节输入预算（system / 工具 schema / 引用 / 输出 / 序列化分别预留，消息约 32,000 字节），字节近似 token 而非精确计数；裁剪以完整工具交换为单位，并保留审批与未完成状态；会话级约束可撤回、按消息序号更正，助手建议不晋升为已确认决策。

**4. 源码顺序**：`models/conversation.py` → `graph/checkpoint.py` → 画像抽取服务（`profile/extractor.py`、`llm_extractor.py`）→ 画像模型。

**5. 真实 vs 教学**：完整项目用数据库存消息和 checkpoint，支持跨进程续跑；教学版用单个 JSON 文件，无会话隔离。

**6. 为何这样**：历史、执行状态、长期事实的生命周期和权限要求不同，分开存才能各自独立演进和清理。

**7. 局限与替代**：全量历史塞进上下文会爆 token、引入旧信息冲突；替代是摘要压缩或只取窗口，但会丢细节。预算只有字节估算，真实 provider 窗口未实测；回查靠已有 `result_ref`/`read_tool_result`，不新增无限历史工具。

**8. 最小实验**：两轮对话后查看消息表与 checkpoint，确认前者存对话内容、后者存图状态；恢复一次中断的图执行。

**9. 面试追问**：Checkpointer 存的是对话历史吗？新旧信息冲突怎么处理？为什么不能把历史全塞进上下文？为什么工具调用和结果不能被截断？助手建议为什么不能进入记忆里的「已确认决策」？

**10. 可改造**：见[A7 领域知识助手](../tutorials/个人作品/改造任务库.md)。

## S06 · 多 Agent

**1. 解决什么问题**：把复杂任务拆给多个专才，但保持权限边界、预算与结果可校验。

**2. 系统位置**：主要用在异步任务路径，不在对话主链路；对话侧是固定关键词路由，不是多 Agent。

**3. 核心设计**：固定映射的 specialist + Coordinator（见 `runtime/agents.py`、`runtime/agent/multi.py`、`roles.py`），专才只看白名单工具、有预算、结果投影后回传。**受控分工，不是自主多 Agent 协作。**

**4. 源码顺序**：`runtime/agents.py` → `runtime/agent/multi.py` → `roles.py`（角色与白名单）→ `context.py`（上下文边界）→ 结果回传。
**W10 局部收敛**：调度器的两条 CLI 启动路径现在共用纯函数 `_agent_env(settings)` 构造 10 个无密钥环境变量；`_cli_env` / `_sandbox_cli_env` 仍是 facade，租约、取消、恢复与事务未动（[ADR 0038](adr/0038-evidence-driven-source-convergence.md)）。

**5. 真实 vs 教学**：完整项目有父子任务、角色白名单、预算与投影；教学版没有多 Agent，只有一个线性回路。

**6. 为何这样**：受控分工可按角色最小化权限、可审计、结果可校验；自主协作在这类"证据可追溯"场景里风险高。

**7. 局限与替代**：固定映射不够灵活，新任务类型要改代码；替代是模型动态分派，但会带来权限与预算难控。

**8. 最小实验**：跑一个异步任务，观察父任务如何拆给专才、专才用了哪些白名单工具、结果如何回传校验。

**9. 面试追问**：上下文边界怎么划？子任务结果如何回传并校验？为什么不用自主多 Agent？

**10. 可改造**：见[A5/A6](../tutorials/个人作品/改造任务库.md)。

## S07 · 可靠运行时

**1. 解决什么问题**：让长任务在中断、重复提交、并发取消后仍能正确完成，事件可重放、状态可恢复。

**2. 系统位置**：独立于对话链路的结构化后台任务基础设施，前端通过 SSE 接收进度。

**3. 核心设计**：Run/Step/Event 三层状态 + Worker 租约 + 幂等键 + fencing token（见 `runtime/store.py`：`fencing_token` 递增并用于 `AgentRun.fencing_token == claim.token` 校验）+ outbox。SSE 有持久 seq 用于断点续传。

```text
提交(幂等键) → 建 Run → Worker 领租约( fencing token )
   → 执行 Step → 写 Event → SSE 推送
   → 中断/租约过期 → 新 Worker 接管，旧 token 失效(fencing)
```

**4. 源码顺序**：`runtime/store.py`（数据模型与 fencing）→ `runtime/worker.py`（租约与执行）→ `runtime/index_outbox.py`（补偿）→ SSE 事件序号实现。

**5. 真实 vs 教学**：完整项目有数据库持久化、租约、fencing、补偿；教学版用 JSON + 无并发，只演示状态流转概念。

**6. 为何这样**：Worker 可能崩溃或被替换，fencing token 防止旧持有者"僵尸写入"；幂等键防重复提交产生重复副作用。

**7. 局限与替代**：依赖数据库事务与时钟，跨机房时钟漂移要额外处理；替代是用成熟队列（Celery/Temporal），但会引入新组件与运维成本。

**8. 最小实验**：重复提交同一 request_key、执行中取消、Worker 租约过期三个场景，观察状态迁移与 fencing 拒绝。

**9. 面试追问**：幂等键防什么？fencing token 防什么？取消后事件怎么收尾？

**10. 可改造**：见[A6 后台任务可靠性](../tutorials/个人作品/改造任务库.md)。

## S08 · MCP 与安全

**1. 解决什么问题**：让 Agent 安全地接入外部工具——谁能用、怎么用、越权怎么拦、拒绝怎么留痕。

**2. 系统位置**：工具准入在 `backend/app/mcp/`，调用在 `runtime/agent/mcp_execution.py`，执行隔离在 `runtime/sandbox.py`，审批走审批账本。

**3. 核心设计**：连接器白名单准入（只读工具也要走准入）→ 审批账本 → 受控执行 → 超时/拒绝留痕。Windows 上用 AppContainer 沙箱（`sandbox.py` 文件头明确：本地进程不等于安全边界）。

**4. 源码顺序**：`mcp/server.py` → `runtime/agent/mcp_connectors.py` → `mcp_execution.py` → `runtime/sandbox.py` → 审批账本。

**5. 真实 vs 教学**：完整项目有准入、审批、沙箱与 Runtime JSONL RPC；教学版没有真实工具调用，只讲权限概念。

**6. 为何这样**：Prompt Injection（含间接注入）下，工具调用不能默认可信；把"能否调用"与"如何执行"分离，才能逐层拦截和审计。

**7. 局限与替代**：沙箱是 Windows 平台能力，不能写成全平台已验证；替代是容器隔离，但桌面端引入容器不现实。

**8. 最小实验**：尝试调用一个未准入的工具，观察拒绝与留痕；对比只读工具与写工具的审批差异。

**9. 面试追问**：只读工具为什么也要准入？Prompt Injection 怎么防？超时与拒绝如何留痕？

**10. 可改造**：见[A8 桌面与 MCP](../tutorials/个人作品/改造任务库.md)。

## S09 · 桌面 Harness

**1. 解决什么问题**：把本地桌面应用与 Agent 运行时接起来，管好窗口、原生文件、进程监督与通信边界。

**2. 系统位置**：Tauri Host 管窗口与原生文件；用户级 daemon 管进程监督/调度；Agent Loop 在每会话独立 CLI；FastAPI + 业务库管 Run/会话/事件/审批/证据的唯一事实。

**3. 核心设计**：进程边界按状态权威划分——daemon 不生成回答，CLI 不直连业务库。Runtime JSONL v1 是自定义双向 RPC，不兼容 ACP、不复用 Pi 事件格式。

```text
Tauri Host(窗口/文件) ─IPC─ daemon(进程监督) ─JSONL RPC─ Agent CLI(每会话)
                                      │                      │
                                      └──── FastAPI + 业务库(唯一事实源)
```

**4. 源码顺序**：`desktop/`（Tauri Host）→ `backend/app/runtime/daemon/`（`contract.py`、`control_ipc.py`、`lifecycle.py`）→ `runtime/agent/cli.py` → Runtime JSONL 契约（`contracts/agent-runtime-v1.json`）。

**5. 真实 vs 教学**：完整项目有 Tauri + daemon + CLI + IPC；教学版纯命令行，无桌面与进程监督。

**6. 为何这样**：把状态权威放在 FastAPI + 数据库，daemon 只做监督，CLI 只做推理，进程各自可替换、崩溃影响可控。

**7. 局限与替代**：自定义 RPC 生态小、需自行维护；替代是采用 ACP 等标准协议，但本项目不兼容也不复用它，属于有意选择。

**8. 最小实验**：启动桌面端，观察 daemon 如何拉起 CLI、CLI 如何经 JSONL 交换消息；杀掉 CLI 看 daemon 如何感知。

**9. 面试追问**：Tauri、daemon、CLI、FastAPI 之间怎么通信？为什么把进程边界划在状态权威上？

**10. 可改造**：见[A8](../tutorials/个人作品/改造任务库.md)。

## S10 · Agent 评测

**1. 解决什么问题**：用可复现的数据和指标证明一次改造确实有效，而不是靠"看起来更好"。

**2. 系统位置**：评测实现在 `backend/app/evaluation/`，数据集与冻结基线在 `eval/`，回归门禁可进 CI。

**3. 核心设计**：合成数据集 + 冻结基线（如 `careerlens-dev-benchmark-v3.json`）+ 指标计算（`runner.py`）+ CLI 门禁（`cli.py` 的 `--dataset/--baseline/--output`）。命令见[评测实验](./evaluation-experiments.md)。

**4. 源码顺序**：`backend/app/evaluation/runner.py` → `regression.py` → `cli.py` → `eval/datasets/` → `eval/baselines/`。

**5. 真实 vs 教学**：完整项目有冻结集、指标与门禁；教学版只有确定性样例输出对照，没有指标体系。

**6. 为何这样**：合成集可复现、可回归；指标由学习者运行自己的实现得到，不预填漂亮数据。

**7. 局限与替代**：合成集上的 F1、Recall@5、Supported Claim Rate 是已跑的；MRR/NDCG/Faithfulness 等**没有**实测记录，不要照说。Supported Claim Rate 是别名与 Evidence ID 的自动代理校验，不是人工事实判定——即便合成集 100% 也不能写成"真实业务准确率 100%"。

**8. 最小实验**：固定数据集与参数，跑原版基线 → 改一个变量（如分块长度）→ 用同一数据集再跑 → 填对照表。见[评测实验](./evaluation-experiments.md)。

**9. 面试追问**：怎么用评测证明一次改造有效？为什么不能提前填数据？合成集指标能代表真实准确率吗？

**10. 可改造**：见[评测实验](./evaluation-experiments.md)与[A4/A6](../tutorials/个人作品/改造任务库.md)。

## 未验证边界

- 本索引是阅读顺序建议，**不代替逐课学习**；每个专题的"最小实验"需要你自己跑。
- 真实模型质量、真人试学与生产环境并发验收尚未执行，文档中的相关结论一律标注未验证。
- Desktop/V4 的公开 ADR 在 `docs/adr/`、契约在 `contracts/`；本机 `app.asar.extracted` 的资料路径、反编译产物与私人研究正文不在公开仓库，阅读时不要引用。
