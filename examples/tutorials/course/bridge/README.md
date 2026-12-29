# 教学工程桥接 B1–B6：从最小 Agent 到可启动的小应用

`mini_agent` 用 5 个文件讲清 Agent Loop，但它没有 HTTP、数据库、事件流和工具协议。这个目录补上这段工程跨度：**同一个 Agent Loop**，逐步加四层工程能力，最后得到一个可以本机启动、能恢复会话、能被观察、能通过 MCP 调工具的小应用。

它仍然是教学实现，不是生产服务，也不是 CareerLens 的简化版。生产对应实现见 [`backend/app/`](../../../../backend/app/)。

```
B1 FastAPI  ──►  B2 SQLite  ──►  B3 检索  ──►  B4 SSE  ──►  B5 MCP  ──►  B6 容器
HTTP 问答        会话恢复        dense 可选      事件可观察      只读工具      一条命令启动
```

| 阶段 | 核心内容 | 产出 | 边界 |
| --- | --- | --- | --- |
| B1 | Agent + FastAPI | `POST /api/sessions/{id}/ask`、参数校验、错误码 | 仅本机绑定，无鉴权/限流 |
| B2 | SQLite 持久化 | 新建会话、按 `seq` 恢复消息、证据表 | 独立教学库，不接生产库 |
| B3 | 检索适配 | 默认词法；显式配置后切换 embedding | 不做索引工程或混合排序 |
| B4 | SSE | `model` / `tool` / `turn_end` 事件 | 简化流，仅实现顺序投递 |
| B5 | MCP | stdio JSON-RPC、只读工具白名单 | 禁止 shell/文件/任意网络 |
| B6 | Docker | 容器启动、数据卷 | 需在具备 Docker 的环境运行 |

## 与三个已有实现的关系

| 你手上的东西 | 它是什么 | 什么时候用 |
| --- | --- | --- |
| [`mini_agent`](../mini_agent/README.md) | 5 个文件的最小 Loop | 先证明「离开原作者代码也能写出 Agent」 |
| **本目录** | 在 mini_agent 上加 HTTP / DB / SSE / MCP | 想把 Loop 变成能演示、能恢复的小应用 |
| `backend/app/` | 完整生产实现（Run、权限、审批、沙箱、评测） | 读源码、做改造、准备面试 |

桥接**直接复用** `mini_agent` 的 `Agent`、工具注册表、词法检索与夹具证据，没有复制第二套 Loop。差异只在外面这层工程代码。

## 快速开始（B1–B2，约 10 分钟）

需要 Python 3.11+。FastAPI 是可选依赖，只在本目录安装：

```powershell
# PowerShell
cd examples/tutorials/course/bridge
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8100
```

```bash
# macOS / Linux
cd examples/tutorials/course/bridge
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8100
```

打开 <http://127.0.0.1:8100/>，或直接用接口：

```bash
curl -s -X POST http://127.0.0.1:8100/api/sessions
# {"id":"..."}
curl -s -X POST http://127.0.0.1:8100/api/sessions/<id>/ask \
  -H "Content-Type: application/json" \
  -d '{"question":"查一下 Python 证据"}'
```

预期：答复里带合成证据，`tool_calls` 为 `["search_evidence"]`。数据库默认写到本目录 `.data/bridge.db`（已在 `.gitignore`），可用 `BRIDGE_DB` 改路径。

## 分阶段说明

### B1 · Agent + FastAPI

- **前置**：跑通过 `mini_agent`（至少一次 `--mock`）。
- **数据流**：`POST /ask` → 校验 `question`/`max_turns` → `run_turn` → Agent Loop → 返回答复与工具调用。
- **关键代码**：`app.py`（路由与校验）、`core.py::run_turn`（复用 Loop）。
- **练习**：把 `question` 改成空字符串，确认返回 422 而不是 500。
- **失败场景**：请求一个不存在的会话 → 404 `未知会话`。
- **生产对应**：`backend/app/api/routes/chat.py` 与 Pydantic schema；生产还多了鉴权、限流、审计。

### B2 · SQLite 持久化

- **数据流**：消息按 `seq` 追加；重新请求时把历史读回，交给同一个 Agent。
- **关键代码**：`store.py`（`sessions`/`messages`/`evidence`）、`core.py`（历史副本与新增切片）。
- **练习**：问一轮后重启服务，`GET /api/sessions/{id}` 应看到完整历史；再问一轮，历史继续累加。
- **失败场景**：向未知会话追加消息 → `KeyError`，接口映射为 404。
- **生产对应**：`backend/app/models/`、Alembic 迁移、PostgreSQL 与租户隔离。这里没有迁移、软删除和并发控制。

### B3 · 检索：默认离线，显式启用真实 embedding

- **默认**：词法检索（与 mini_agent 相同），无网络、无密钥。
- **可选**：设置 `BRIDGE_EMBEDDING_URL`（OpenAI 兼容 `/embeddings`）、`BRIDGE_EMBEDDING_KEY`、`BRIDGE_EMBEDDING_MODEL` 后改用余弦排序。
- **练习**：分别用词法和 embedding 问同一个问题，比较返回顺序与 `score`。
- **失败场景**：embedding 地址不可达 → 事件里出现 `retrieval_fallback`，检索退回词法，不会静默假装成功。
- **生产对应**：`backend/app/retrieval/` 的 Dense + Sparse + RRF + 引用回查；这里没有索引、分块和重排。

### B4 · SSE 事件流

```bash
curl -N "http://127.0.0.1:8100/api/sessions/<id>/stream?question=查一下%20Python%20证据"
```

会看到 `open` → `turn_start` → `model` → `model_reply` → `tool_start` → `tool_end` → `turn_end` → `close`。页面上的「SSE 观察」按钮做同样的事。

- **练习**：对照事件顺序，说明「模型先决定调用工具，工具结果回灌后才产生最终答复」。
- **失败场景**：流中断后不会自动重放，也不会续订——这是教学简化版。
- **生产对应**：`Run/Step/Event` + 持久 `seq` + SSE 续订（见第 38 课与 `backend/app/runtime/`）。

### B5 · MCP：只读工具与白名单

```bash
python mcp_client.py   # 初始化、列工具、调用一次 search_evidence
```

服务端是 `mcp_server.py`（stdio JSONL），只实现 `initialize` / `tools/list` / `tools/call`：

- 工具只有 `search_evidence`，`query` 1–200 字，`limit` 1–5；
- 客户端另有白名单，`run_shell` 这类名字在两端都会被拒绝；
- 只读合成证据，不碰你的真实文件或数据库。

**失败场景**：`call_tool("run_shell", ...)` → `MCPError(-32602)`；参数多给一个字段也会被拒绝。

**生产对应**：`backend/app/mcp/` 的准入、审批账本、独立 Bearer 与 Windows AppContainer 沙箱。这里没有鉴权与沙箱，只是协议与控制流的教学演示。

### B6 · 容器

```bash
# 构建上下文是 examples/tutorials/course，需要同时带上 mini_agent
docker build -f bridge/Dockerfile -t careerlens-bridge examples/tutorials/course
docker run --rm -p 127.0.0.1:8100:8100 -v bridge-data:/data careerlens-bridge
```

- **数据**：`BRIDGE_DB=/data/bridge.db`，用卷持久化；容器删除不丢会话。
- **边界**：只把端口发布到 `127.0.0.1`；不要改成 `-p 8100:8100` 后直接暴露公网。
- **失败场景**：未安装 Docker 时无法构建镜像；这里提供可审查的 Dockerfile。
- **生产对应**：`docker-compose.yml` / `docker-compose.production.yml`，那里才有鉴权、数据库与反向代理要求。

## 把参考实现变成你的 starter

本目录是**参考实现**。要真正学会，建议按阶段"删掉再写"，而不是照着抄：

| 阶段 | 删掉/留空 | 验收标准 |
| --- | --- | --- |
| B1 | `app.py` 的 `/ask` 路由体 | 空问题返回 422，未知会话返回 404，正常问题能拿到答复 |
| B2 | `store.py` 的 `append_messages` 与 `messages` | 重启服务后历史仍在；两轮后 `seq` 连续且无重复 |
| B3 | `core.py` 的 `EmbeddingRetriever` | 词法默认可用；配 embedding 后排序改变；失败时出现 `retrieval_fallback` |
| B4 | `app.py` 的 `/stream` | 事件顺序正确；断开后能说明"为什么不重放" |
| B5 | `mcp_client.py` 的白名单 | 未知工具在客户端与服务端都被拒绝 |
| B6 | `Dockerfile` | 用数据卷重启容器后历史仍在；端口只发布到 `127.0.0.1` |

保留 `core.py` 的 Loop 复用、`store.py` 的 schema 与 `tests/` 的断言——这三处是这个练习的"地基"。做完一阶段先跑测试，再加下一层；不要同时改两层，否则失败时分不清是谁的问题。

## 测试

```bash
# 只有标准库：app 测试自动跳过
python -m unittest discover -s examples/tutorials/course/bridge/tests -v

# 装了 requirements.txt：35 项全跑（仅标准库时跳过 FastAPI 相关 5 项）
pip install -r examples/tutorials/course/bridge/requirements.txt
python -m unittest discover -s examples/tutorials/course/bridge/tests -v
```

覆盖：会话与消息往返、seq 单调、证据幂等、工具调用与落库、第二轮历史复用、空问题与非法轮数、词法/向量排序、embedding 失败降级、HTTP 校验与 404、SSE 事件、MCP 白名单与服务端拒绝；另含面试复盘案例 10 项（无依据拒绝、重复提交、人工确认、成果引用、跨用户与 revision CAS）。

## 附加教学案例：面试复盘最小闭环

在同一个教学库上新增一条**独立案例**，把面试记录转成待确认的练习任务，再走到成果与画像提案草稿。它复用 B2 的 SQLite 与 B3 的检索，**不 import 生产后端、不写生产库，也没有进入 CareerLens 产品功能**。设计约定见 [ADR 0036](../../../../docs/adr/0036-interview-review-case-boundary.md)。完整示范文档与样例见 [`cases/interview_review/`](cases/interview_review/README.md)；另一个单变量实验示范见 [`cases/rag_query_rewrite/`](cases/rag_query_rewrite/README.md)。

```bash
python review_cli.py demo --owner demo-user       # 固定虚构记录，打印完整链条
python review_cli.py create --owner demo-user --request-key interview-a \
  --question "面试问：Python 与 Docker 在服务部署里各负责什么？" \
  --answer "我自述用 Python 写过服务，Docker 跑过容器；Kubernetes 还没做过。"
python review_cli.py show --owner demo-user --case <case_id>
```

链条与状态：`create`（抽取主题并引用原文、检索证据）→ `decide ... --action confirm/edit/reject/delete` → `complete`（成果引用已有证据并人工确认）→ 画像更新提案 `pending / applied=false`。

| 约束 | 案例里的做法 |
| --- | --- |
| 面试问题与自述回答 | 问题标 `interview_prompt`、回答标 `user_self_report`；都不直接成为能力证据 |
| 无依据 | 教学夹具里没有证据的主题标 `rejected_no_evidence`，不生成任务；未识别主题标 `needs_human` |
| 写入前确认 | 只有用户确认草稿才生成任务；重复确认按稳定 ID 去重 |
| 重复提交 | 同一 `owner_id + request_key` 且内容一致返回原案例；内容不同报 `request_key_conflict` |
| 跨案例 | 相同技能已存在任务时只给 `duplicate_suggestion`，除非显式 `--link-to-existing`；不覆盖旧任务 |
| 成果 | 只能引用教学库已有的 Evidence ID，且必须 `confirmed_by_user=True`；画像提案保持未应用 |

`review.py` 是服务层，`review_cli.py` 是可运行入口，`store.py` 只多一张 `review_cases` JSON 表（唯一键 + revision CAS）。生产对应实现需要独立表、迁移、审计、权限与 Agent 审批，不在这个案例里伪造。

## 安全与证据边界

- 只绑定 `127.0.0.1`；没有账号、权限、审批、限流或 TLS，**不要部署到公网或用于真实资料**。
- 默认无模型密钥：使用 `EchoModel`；只有显式传 `--no-mock`/环境变量时才可能把问题发给外部模型。
- 教学库与本目录绑定，不读取 `backend/` 的工作区数据；测试全部使用临时目录与合成证据。
- 机器测试覆盖协议与链路；B6 容器镜像与真实 embedding 的质量在对应环境按同样口径核对。

## 建议节奏（不保证完成时间）

| 目标 | 建议路径 |
| --- | --- |
| 10–30 分钟体验 | B1 + B2：起服务、问两轮、重启看历史 |
| 7 天工程入门 | B1–B4：加持久化、检索与事件流，写一次失败场景 |
| 21–30 天项目改造 | B5–B6 + 一项真实增量（换检索、加工具、加指标），按[个人作品路线](../../../../tutorials/个人作品/README.md)交付 |
| 完整深入学习 | 回主线 26–41 课与 [源码精读 S01–S10](../../../../docs/source-reading-guide.md)，再读生产实现 |
