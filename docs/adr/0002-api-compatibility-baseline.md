# ADR 0002：API 兼容基线

- 状态：Accepted
- 日期：2026-11-27
- 阶段：M0–M3
- 相关规范：V4 §9.2、§9.3、§18.1
- 相关契约：[`api-baseline-v0.4.0.json`](../../contracts/api-baseline-v0.4.0.json)、[`openapi-v0.4.0.json`](../../contracts/openapi-v0.4.0.json)

## 背景

Desktop 与 Web 必须复用同一业务 API。V4 新增 `/runtime/capabilities`、`/agent/*` 等路由是扩展，不是替换现有 `/api/v1`。如果实现时边写边改老接口，会造成旧 Web 客户端、桌面壳和 Worker 两套契约，无法证明同一 Run ID 与同一报告在两端一致。

## 决定

### 基线事实

- 初始快照的 `backend/`、`frontend/`、`docs/` 子树与设计基线一致。
- FastAPI 应用版本随发行标签确定；OpenAPI `3.1.0`；79 个路径、88 个操作、78 个 schema。
- 现有路径包含 `/health/live`、`/health/ready`、`/api/v1/auth/me`、`/api/v1/chat`、`/api/v1/runs*`、Evidence、画像、岗位、报告、Wiki、隐私、评测与 MCP 相关接口。完整清单以机器可读快照为准，不在 ADR 中手抄。
- 2026-11-29 增量：`ConnectorCreate` 新增可选 `launch_command`/`launch_cwd`，`ConnectorRead` 回显这两个字段。没有新增或更改路径、必填字段、状态码与 SSE 语义；快照已重新导出，清单见 `contracts/agent-api-additions-v1.json` 的 `schema_additions`。
- 2026-12-01 第六轮候选：OpenAPI 从当前应用重新导出，逐项核对了历史 JSON 清单的路径与方法。新增档案和产出、GitHub 预览、报告修订、文件副作用核查和面试故事草稿。面试故事写入仅新增可选 `task`，已存岗位对比兼容保留 `count`、`jobs`、`note`，在岗位条目中增加当次分析摘要和新鲜度。
- 第六轮收尾补充 `GET /api/v1/jobs`、`PUT /api/v1/saved-jobs/{job_id}`。收藏列表旧响应形状继续可用，搜索和分页参数可选。收藏编辑校验内容修订标记。文档草稿的可选 `polish` 默认为关闭，旧保存请求的指纹兼容保留。
- Run 流继续复用 `GET /api/v1/runs/{run_id}/stream`、`after_seq` 与 `Last-Event-ID` 契约；`/health/ready` 只表示 API 与关键依赖就绪，不能单独证明 Worker、Scheduler 或 Agent runtime 可用。

### 兼容规则

1. M0–M9 只新增 method/path、可选请求字段或诊断字段；不得改变现有 method/path、必填请求字段、成功状态码和 SSE 游标语义。
2. 新增能力先更新 `contracts/` 与 ADR，再实现调用方；不允许前端按假接口开发后反向改后端。
3. 所有新增接口由服务端 principal 推导用户与工作区，不信任请求体里的 `user_id`、`workspace_id` 或工具参数。
4. 新增 `/runtime/capabilities` 用于报告 API、事件、引擎版本和能力；它是发现接口，不替代 `/health/ready` 或 `/auth/me`。
5. 身份、工作区、审批、Run 与产物接口必须明确区分 401、403、409、422、429、503；未知能力只提示升级，核心身份/Run 契约不满足时拒绝连接。
6. 旧 `/chat` 保持兼容并作为评估基线；新增 durable agent operation 与它共用主线约束或使用显式不同 session，排队输入不能提前进入当前 Run 上下文。

### 版本记录

| 层 | 值 | 来源 |
| --- | --- | --- |
| CareerLens backend / frontend | `0.4.0` / `0.4.0` | `backend/pyproject.toml`、`frontend/package.json` |
| OpenAPI | `3.1.0` | 当前 FastAPI 应用导出 |
| Python 最低版本 / CI 版本 | `>=3.11` / `3.12` | `backend/pyproject.toml`、`.github/workflows/quality.yml` |
| Node CI | `22` | `.github/workflows/quality.yml` |
| pnpm CI 主版本 | `10` | CI 配置 |
| Next.js / React / TypeScript 锁定版本 | `16.4.6` / `19.3.0` / `5.9.3` | `frontend/pnpm-lock.yaml`；CI 使用 `pnpm install --frozen-lockfile`，因此这就是 CI 版本 |
| FastAPI / LangGraph / Qdrant client 锁定版本 | `0.143.2` / `1.2.15` / `1.15.1` | `backend/uv.lock` |
| SQLAlchemy / pydantic-settings / pytest 锁定版本 | `2.1.4` / `2.16.3` / `9.2.0` | `backend/uv.lock` |

**版本口径注意**：当前后端 CI 使用 `pip install -e ".[dev]"`，从 `pyproject.toml` 的范围约束解析依赖，并不执行 `uv sync`，因此 `uv.lock` 不是 CI 的事实版本来源；解析结果可能与锁文件不同。后续需把“锁文件版本”和“实际安装版本”分开记录，并在打包原型中固定运行时版本。

## 替代方案与取舍

- **为 Desktop 另建一套 API**：可短期绕过兼容问题，但会产生两套身份、Run 与产物事实，违反 V4 唯一所有权，故不采用。
- **让 Desktop 直接读业务库**：减少 HTTP 跳转，但绕过鉴权、事务、审计和工作区隔离，禁止。
- **逐步替换旧 `/chat`**：M3 之前保持旧接口可回归；新入口只以新增 operation 接入，避免旧客户端静默失效。

## 风险与约束

- 目前没有 Endpoints 级 Desktop 兼容矩阵；M1 记录同主体、同 Run ID、同报告 ID 的双端一致性结果。
- 新增 `/api/v1/agent/*` 路径尚未落地；落地前需在基线 OpenAPI 上检查冲突。
- 发布兼容下限尚未确定；V4 要求以实际验收过的 Web/API 发布为准，不能把当前工作树当作已发布稳定基线。

## 验证与回滚

- 每次 API 变更从当前应用重新导出 OpenAPI，与 `contracts/openapi-v0.4.0.json` 对比；差异必须进入本 ADR 和 API 基线 JSON。
- M3/M4 新增的会话、审批与 runtime 诊断路径只增不改，清单见 [`agent-api-additions-v1.json`](../../contracts/agent-api-additions-v1.json)；内部网关路由不进入公开 schema。
- M1 验证 Web/桌面同一主体与 Run ID；M3 验证新旧 chat 不双写；CI 保留现有 Web/API 回归。
- 若发现破坏性变化，停止合并并回退调用方与 schema；不得通过改测试预期掩盖差异。
