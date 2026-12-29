# CareerLens 运行组合（三档模板）

这三份是**组合示例**，不是新的配置系统：每一行都使用仓库已有的环境变量，靠 Docker Compose 现有的 `${VAR:-默认值}` 覆盖机制生效。默认 `docker compose up` 已开启两阶段重排、原文线索核实与持久 Agent，并保持离线 Demo 模型与 Hash 检索。

| 文件 | 目标 | 真实能力 | 不要期待 |
| --- | --- | --- | --- |
| [`demo.env.example`](demo.env.example) | 无密钥、最快启动 | 确定性规则、Hash/词法检索、两阶段重排、原文线索核实与持久 Agent | 真实模型推理质量 |
| [`learning.env.example`](learning.env.example) | 真实 LLM + 真实 Embedding | 可对比语义检索、模型工具调用 | 所有供应商/硬件都兼容 |
| [`full.env.example`](full.env.example) | 语义检索 + 重排 + 持久 Agent | 现有完整系统能力 | 生产 SLO 已验收、所有高阶功能必须开 |

## 怎么用

```powershell
# 1) 选一份，复制到仓库根目录的 .env（Compose 默认读取它）
Copy-Item deploy/profiles/learning.env.example .env

# 2) 只在本地填密钥，不要提交
notepad .env

# 3) 启动（learning/full 用 Qwen 容器组合）
docker compose -f docker-compose.yml -f docker-compose.qwen.yml up -d --build
```

非容器（本机 `uvicorn`）时，把同样的键写进进程环境或 `backend/.env` 即可，变量名完全一致。

## 配置优先级（现有机制，没有新增层）

1. Shell 里显式导出的环境变量；
2. `docker compose --env-file <file>` 指定的文件；
3. 仓库根目录 `.env`；
4. Compose 文件里的 `${VAR:-默认值}` 默认值；
5. 应用侧 `backend/app/core/config.py` 的字段默认值。

API、Worker、Scheduler、MCP 使用**同一份** `.env`/环境；`docker-compose.qwen.yml` 已把三个服务都指向 Qdrant + Qwen，避免只改 API 而 Worker 仍用 Hash。

## 启动后怎么核对「真的在用」

`GET /api/v1/runtime/status?user_id=<你>` 返回的 `runtime_profile` 是配置自检，不是宣传：

- `profile`：`demo` / `learning` / `full` / `custom`；
- `retrieval.semantic_embeddings`：`false` 表示用的是 Hash，**不是**语义向量；
- `retrieval.fingerprint`：模型/revision/维度/查询前缀的指纹，换配置就变；
- `model.key_present`：只返回布尔值，不返回密钥；
- `warnings`：例如「向量库已配置但仍是 Hash」「开了精排但 fine 阶段仍是词法」。

每次回答的实际后端与降级原因以回答里的检索诊断（`backend`/`fusion`/`fallback`）为准——自检通过不等于本次调用没有降级。

## 换 Embedding 时的硬约束

改变 `RETRIEVAL_PROVIDER`、模型、revision、维度或查询前缀都会改变指纹。旧集合不能混用：

1. 指定**新**的 `QDRANT_COLLECTION`（例如 `career_evidence_qwen`）；
2. 按[检索模式](../../docs/api-and-configuration.md#检索模式)的维护窗口流程重建并核对；
3. 让 API、Worker、MCP 同时切换，再把旧集合加入 `QDRANT_CLEANUP_COLLECTIONS`。

直接改 `.env` 而不重建，健康检查会报 `index_incompatible`，而不是静默用错向量。
