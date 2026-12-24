# Agent、检索与模型路线

项目使用 LangGraph 按问题意图做**有限条件路由**，而不是让模型自由调用一组 Agent。检索、画像构建和 JD 分析是不同的业务链路，不能把它们笼统地称作同一个 RAG 算法。

## Career Copilot 的条件路由

```mermaid
flowchart LR
    Q[用户问题 + 会话 ID] --> I[understand_intent]
    I -->|普通问答| R[retrieve_evidence]
    R -->|画像与证据| A[compose_answer]
    R -->|已有岗位分析 + 缺口问题| G[compose_gap_answer]
    I -->|画像偏好修正| H[memory_guidance]
    I -->|问候或与职业无关| S[scope_guard]
    A --> O[回答 + 诊断]
    G --> O
    H --> O
    S --> O
```

| 节点 | 当前实现 | 不是 |
| --- | --- | --- |
| `understand_intent` | 先按关键词识别证据解释、技能缺口、方向、画像、修正意图与明显范围外问题；规则无法确定时交给只读结构化分类（可输出 `off_topic`） | 通用任务规划器 |
| `retrieve_evidence` | 限定当前用户，检索最多 5 条相关 Evidence | 跨用户全局知识搜索 |
| `compose_answer` | 先准备确定性答案；启用模型时把本次问题、意图、画像、检索证据与最近 6 条历史消息（每条截到 700 字）一并装配为模型输入，要求结构化 `answer` 与 `cited_evidence_ids`，过滤未检索到的 ID | 对自然语言每个断言的形式化证明 |
| `compose_gap_answer` | 从指定或最近一次同用户的 `JobAnalysis` 回答缺口与下一步实践 | 模型自主生成的新岗位结论 |
| `memory_guidance` | 提醒用户通过现有“草案 → 确认”接口更新长期画像 | 在聊天中静默写入长期记忆 |
| `scope_guard` | 对问候或与职业无关的问题说明能力边界并提示可问方向，不检索证据、不调用模型、不关联画像引用 | 通用聊天机器人 |

图在 [`graph/career.py`](../backend/app/graph/career.py)；[`api/routes/chat.py`](../backend/app/api/routes/chat.py) 管理会话与岗位分析的用户归属，并在每次请求前加载该线程的 `ConversationMessage` 历史，把 `{role, content}` 列表作为 `history` 传入图，使追问能解析指代并保留先前约束。回答生成后，本轮 user 与 assistant 消息在同一事务内持久化，响应中的 `messages` 返回该线程的完整历史供前端渲染。

每轮从持久化消息表装配近期历史，图状态存活到本次请求结束。识别不出的问法可走结构化只读分类（分类器可输出 `off_topic`），指代不明时会请用户补充名称；规则先命中问候或明显无关线索（天气、写代码等）时直接进入 `scope_guard`，跳过检索且不把画像证据挂到回复上。Agent 侧系统指令也要求：与职业无关的请求直接说明处理范围，不为其调用工具。画像修正经独立 API 确认。答案和报告校验引用 ID，画像中的模型候选还要核对引文的位置。`AI_FAILURE_POLICY` 决定模型调用失败时返回错误还是降级结果。

## Skill 层：可版本化的任务 playbook

技能（Skill）是「怎么做」的说明与输出约束，不是新能力：它不能扩大角色工具白名单、不能授予写权限，也不能绕过工具审批与账本。内置技能以 JSON 文件存放在 [`backend/app/skills/builtin/`](../backend/app/skills/builtin)，加载时校验字段、唯一 id、意图归属与工具名。

| 技能 | 主要用途 | Copilot 意图 | 注入角色 |
| --- | --- | --- | --- |
| `evidence_audit` | 把结论回溯到 Evidence，并区分原文支持、仅关联与无证据 | `evidence_explanation` | `researcher` / `evidence_researcher` |
| `profile_review` | 画像问答；只基于已有证据改写简历或面试故事 | `profile_question` | — |
| `gap_and_next_step` | 用已确认缺口与学习记录给出可执行的下一步 | `skill_gap` | `learning_planner` |
| `direction_review` | 给出 2–3 个有证据支撑的方向与验证动作 | `career_direction` | — |
| `job_match_review` | 按必需项、加分项与未知项解读岗位匹配 | — | `job_analyst` |
| `citation_review` | 逐条核对引用与结论，标出需删除或降级的句子 | — | `reviewer` / `evidence_reviewer` |
| `synthesis_brief` | 综合多方结果，分开已核验事实、自陈与推断 | — | `synthesizer` / `career_coach` |
| `delegation_playbook` | 主 Agent 何时委派、如何写子任务输入与验收标准 | — | `assistant`（主 Agent） |

接入方式：

- **Copilot**：按已识别意图把对应技能注入 `compose_answer` 系统提示；确定性 `compose_gap_answer` 与范围外/澄清节点不加载技能。
- **Agent 主循环**：系统提示附技能索引与 `delegation_playbook`；需要完整步骤时调用只读工具 `load_skill(skill_id)`，返回指令、输出约束与推荐工具。
- **专家子任务与持久角色**：子角色没有 `load_skill` 工具，系统提示直接注入该角色的技能全文（如 researcher 得 `evidence_audit`，reviewer 得 `citation_review`）。
- `GET /api/v1/runtime/capabilities` 的 `skills` 返回技能目录摘要（id、名称、描述、意图、角色、推荐工具），不暴露任何读写权限。 `delegation_playbook` 同时约定两轮委派（等待第一批结束后再发下一批）与同批专家 `depends_on` 依赖的用法。

## Agent 并发与资源公平

准入按用户计算 pending 名额（`AGENT_PENDING_PER_USER`，默认 6）。协调者 Run 处于 `interrupted / awaiting_experts` 且关联父任务仍为 `waiting` 时，它已释放执行资源，因此不占 pending 名额；其排队子任务各自占一个名额。例如一支 3 专家团队在待专家阶段占 3 个名额，而不是 4 个。所有专家结束后父任务离开 `waiting`，协调者恢复计入 pending 并成为可领取 Run，继续受同一上限约束。

同时执行受全局 `AGENT_MAX_RUNNING`（默认 2）与每用户 `AGENT_MAX_RUNNING_PER_USER`（默认 2）双重限制。调度器在可领取的 Run 中先选当前运行数更少的用户，再按 `created_at, id` 先进先出；某用户达到并发上限后，其他用户的排队任务优先获得槽位。同一会话同一时刻仍只允许一个执行中的 Run，等待依赖或会话占用的 Run 在排序前即被排除。

同一批无依赖的专家可以并行，默认最多同时跑 2 个，其余排队；带 `depends_on` 的专家只有在所有前置任务成功后才进入可领取状态。需要跨轮交接时，主 Agent 等第一批结束后再发起下一批委派。

## 引用记录里有什么

Agent 每轮结束后，`citations` 里的每条记录都写成同一个结构，**四个维度分开**，不合并成一个 "supported"：

| 字段 | 取值 | 谁产生 |
| --- | --- | --- |
| `evidence_id` | 允许集合内的 ID；伪造 ID 直接让本轮失败 | `validated_citations()` |
| `reference_check` / `support` | `exact_quote`（引文能在原文找到）/ `reference_only` | `quote_span()` + 空白归一比较 |
| `evidence_refs[].start` / `end` | 原文中的字符偏移，可直接高亮；只有逐字匹配才有，不猜位置 | 计算得出 |
| `semantic_review` | 目前固定 `not_reviewed`：没有经过语义审查，不能读成"支持" | 待 W04 的审查通道 |
| `confirmation` | 固定 `unconfirmed`，需用户自己判断 | 用户操作 |
| `policy_version` | `claim-review-v1`，口径变化时递增 | 常量 |

旧消息里只有 `support`，读取时按 `reference_only` 之外的语义照旧显示；缺字段一律视为 `not_reviewed`，不会默认成"已支持"。

## 已配置、实际启用与本次降级是三件事

`RETRIEVAL_BACKEND=auto`、`RETRIEVAL_PROVIDER=hash` 是最容易误读的一组默认值：

| 说法 | 事实 |
| --- | --- |
| 「配了向量库」 | `auto` 会尝试 Qdrant；不健康时回落到进程内词法，响应里带 `fallback` |
| 「语义检索」 | `provider=hash` 是确定性词法近似，**不是**语义向量；只有 `qwen` 才是 |
| 「开了精排」 | `RERANK_STAGES_ENABLED=true` 但 provider 不是 qwen 时，fine 阶段仍是词法 |

`GET /api/v1/runtime/status` 的 `runtime_profile` 给出配置自检（`profile`、`semantic_embeddings`、`fingerprint`、`warnings`、`key_present` 布尔），桌面设置页直接显示。它只看配置；**本次调用是否降级**仍以每轮响应里的 `retrieval.backend/fusion/fallback` 与 `model.fallback` 为准。

换 Embedding 模型、revision、维度或查询前缀都会改变指纹，旧集合不可混用：用新的 `QDRANT_COLLECTION` 重建后再切，健康检查会报 `index_incompatible` 而不是静默错配。

## Evidence 混合检索

[`retrieval/qdrant_store.py`](../backend/app/retrieval/qdrant_store.py) 将每条 Evidence 建成 Dense 与 Sparse 两个表示：

1. Dense：默认是确定性 Hash Embedding（384 维），也可配置 Qwen3 Embedding。Hash 方案便于无模型启动，不应称为真实语义 Embedding。
2. Sparse：项目构建哈希 token 频次稀疏向量，并使用 Qdrant 的 IDF modifier。它**不是完整的 BM25 实现**。
3. Qdrant 对两路候选执行 RRF 融合，同时过滤 `user_id`，防止返回其他用户的证据。
4. 查询先取得候选 ID，由 SQL 按租户查回当前原文，再交给重排器。响应包含实际后端、融合方法、候选数量、有效数量和重排降级阶段。

本地路径在有界 SQL 语料上用词频余弦、稀有词权重和完整短语三份榜单做 RRF。响应中 `partial_coverage=true` 表示达到扫描预算。Qdrant 路径的集合记录模型及向量配置指纹，切换模型时需先重建和对账。 [索引换代操作](api-and-configuration.md#检索模式)

`RETRIEVAL_BACKEND=auto` 优先走 Qdrant；异常或已有记录但 Qdrant 为空时，转到基于数据库记录的本地混合检索。强制 `qdrant` 模式会将故障暴露出来。**降级检索与 Qdrant RRF 的打分机制不同**，不能把本地回退结果写成相同的线上检索效果。索引缺失应调用 `POST /api/v1/evidence/reindex/{user_id}` 修复，而非长期依赖 fallback。

默认配置是 `auto + hash`：Dense 为确定性 Hash Embedding，二阶段重排默认是词法相似度；Qwen Embedding / CrossEncoder 都要显式配置，不是默认路径。每次响应的 `retrieval` 诊断会给出本次实际 backend、fusion、reranker 与 fallback 状态，排障时以它为准。

## 与其他 AI/规则链路的区别

- **画像**：从用户 Evidence 提取 `ProfileItem`。Demo 模式使用别名目录等规则；真实模型路径可产出更多类别，但会校验引用 ID。人工修正另走“草案 → 确认”流程。
- **JD 分析**：Demo 模式按技能别名、分句和显式优先级标题提取要求。模型可补充有原文依据的长尾技能，但不覆盖已识别的目录技能优先级。评分只使用当前用户仍有效的证据；必需项优先安排。详见[评分与学习路线](job-matching-and-planning.md)。当前实现**不**为每项 JD 要求单独做语义检索，长尾、隐含要求仍可能漏判。
- **报告**：以画像和 JD 分析为输入，固定生成八章节与历史版本。可选模型增强叙述，但存在确定性回退。

## 生成模型的两条部署路线

| 路线 | 配置思路 | 当前可验证范围 |
| --- | --- | --- |
| 无密钥 Demo | `AI_PROVIDER=demo` | 基础 Compose 已完成端到端验收；文本为确定性演示结果 |
| 托管 API | `AI_PROVIDER=deepseek` 或 `openai_compatible`，配置 Base URL、Key、Model | OpenAI-compatible `/chat/completions` 调用代码已实现；真实密钥、模型版本和输出质量需自行验收 |
| 本地模型 | `AI_PROVIDER=local`，接到 vLLM/Ollama 等兼容接口；可选 Qwen Embedding/Reranker | 接口与 Compose overlay 已预留；模型权重、显存、速度和效果需在目标机器验证 |

生成与检索分别由 `AI_*` 和 `RETRIEVAL_*` 配置，互不强制绑定；“本地 Qwen”可以只用于生成，也可以同时用于 Embedding/Reranker。具体启动命令见[项目首页](../README.md)。

## 设计与验证边界

项目把“有来源”作为必要条件，不把它误写成“结论一定正确”。真实评估需覆盖：Evidence 是否充分、画像抽取是否准确、JD 要求是否完整、错误证据是否被引用，以及用户修正后结果是否如预期变化。现有[开发回归基准](evaluation-and-operations.md)主要验证确定性规则与本地检索，无法证明真实 Qwen/DeepSeek 的质量。

## 与 WeKnora 和 WorkBuddy 的实现对照

CareerLens 的 Wiki 版本链与后台运行时参考了 WeKnora 与 WorkBuddy 的架构，但按本项目规模做了取舍。为避免把"参考"误读成"等价"，这里列出关键对照：

| 机制 | 来源 | CareerLens 的实现与取舍 |
| --- | --- | --- |
| Wiki 版本不变量 | WeKnora `wiki_page.go` | 版本仅用户可见内容变化才递增；快照记录被替换版本的作者；`base_version` 乐观并发；回滚=普通编辑；快照分级裁剪；零值字段显式持久化。扩展：引用（`chunk_refs`）变化也计入版本，便于核验引用变更。 |
| 短句柄引用映射 | WeKnora `HandleTable` | 编译器向模型呈现 `c000` 短句柄，落库前解析回稳定 evidence_id；未知句柄丢弃、内联标记剥离。用 `<c id>` + `[c000]` 正则替代上游的 word-boundary 编解码，效果等价。 |
| 表格行身份保护 | WeKnora `wiki_write_row_guard.go` | 拒绝静默丢行的重写；cell 身份按上游规则归一化（全角空格、强调/代码标记、大小写、空白折叠），避免模型仅改格式就被误判。有意更严格：loss 用多重集分母，丢掉重复行中的一行也计为损失。 |
| 运行时不变量 | WorkBuddy 运行时设计 | Run/Step/Event 持久化、幂等键、fencing 代次、取消、租约恢复与 SSE 断点续看均已落地；提交前二次校验代次，业务记录/终态/最终事件同事务。取舍：取消只标记状态并递增 fencing，运行中的外部调用在下一个锁检查点才感知，短任务可接受。 |

核对结论：未发现上游有而本项目缺失的核心不变量；更多实现细节以 `backend/app/wiki/`、`backend/app/runtime/` 代码为准。
