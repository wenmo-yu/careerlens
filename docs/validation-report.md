# 真实模型验证报告

> 自动生成于 `2026-12-24T06:40:59.878115+00:00`，基于提交 `a1f92f7bc5a5b112d420cc5ec0fc166b8ba62e71`（工作树含未提交改动），数据集 `career_copilot_golden_v1`（SHA256 `530ef5092156d778…`）。本报告是可复跑的小样本观察，不是生产准确率或完整 Agent 验收。

## 运行环境与方法

| 项 | 值 |
| --- | --- |
| 模型 | `local / qwen2.5:3b` |
| 接口 | `http://127.0.0.1:11434/v1`（OpenAI-compatible `/chat/completions`） |
| 回答链路 | `POST /api/v1/chat`（LangGraph Copilot，`AI_PROVIDER=local`，`AI_FAILURE_POLICY=strict`） |
| 检索 | `local` 确定性词法检索 |
| 画像 | 同一批证据的确定性抽取冻结（`deterministic_frozen`），不评 LLM 画像抽取 |
| 样本 | 10 个合成职业证据问答，覆盖证据解释、方向建议、画像问答与范围外请求 |
| 耗时 | 13.24 秒（Python 3.12.7） |

复跑命令：

```bash
backend/.venv/Scripts/python.exe eval/real_model_eval.py \
  --provider local --base-url http://127.0.0.1:11434/v1 \
  --model qwen2.5:3b --api-key <local-placeholder> \
  --output eval/results/real-model-qwen2.5-3b.json \
  --report docs/validation-report.md
```

## 观测结果

| 指标 | 结果 | 含义 |
| --- | --- | --- |
| HTTP 成功 | 10 / 10 | 逐例调用完成，无传输/模型异常 |
| 意图分类准确 | 70.0% | 与数据集中的人工期望意图一致 |
| 引用落地通过率 | 70.0% | 有偿引用题至少引用一条期望证据且无未知 ID；无引用题没有 `[Evidence: …]` |
| 期望证据检索命中 | 57.1% | 需要引用的用例中，检索结果包含全部期望证据 ID 的比例 |
| 期望证据引用召回 | 57.1% | 需要引用的用例中，期望证据 ID 出现在回答引用里的比例 |
| 关键词代理通过率 | 70.0% | 仅检查约定关键词/拒答词是否出现，不等于语义正确 |
| 范围外处理通过率 | 100.0% | 无关问题判为 `off_topic`，不返回证据与引用 |
| 回退率 / 错误率 | 0.0% / 0.0% | strict 模式应无静默回退；错误单独列出 |
| 响应延迟（均值 / P50 / 最大） | 1309.71 / 1339.67 / 3841.31 ms | 本机接口耗时，不含冷启动与人工体验 |

## 分例记录

| 用例 | 期望意图 / 实际意图 | 检索命中条数 | 回答中的引用 | 引用落地 | 关键词代理 | 延迟 (ms) | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| python-evidence | evidence_explanation / evidence_explanation | 1 | eval-python-1 | 通过 | 通过 | 3841.31 | 通过 |
| kubernetes-no-evidence | evidence_explanation / evidence_explanation | 0 | — | 通过 | 通过 | 688.23 | 通过 |
| backend-direction | career_direction / career_direction | 0 | — | 未通过 | 未通过 | 1337.88 | 通过 |
| profile-skills | profile_question / profile_question | 0 | — | 未通过 | 通过 | 1518.5 | 通过 |
| data-skills | profile_question / evidence_explanation | 1 | eval-data-1 | 通过 | 未通过 | 1352.8 | 通过 |
| rag-evidence | evidence_explanation / evidence_explanation | 1 | eval-rag-1 | 通过 | 未通过 | 1339.67 | 通过 |
| off-topic-weather | off_topic / off_topic | 0 | — | 通过 | 通过 | 21.94 | 通过 |
| off-topic-code | off_topic / off_topic | 0 | — | 通过 | 通过 | 614.73 | 通过 |
| english-direction | career_direction / evidence_explanation | 0 | — | 未通过 | 通过 | 891.24 | 通过 |
| project-experience | profile_question / evidence_explanation | 1 | eval-project-1 | 通过 | 通过 | 1490.78 | 通过 |

## 失败与边界样例

- `backend-direction`：意图 `career_direction`，引用 `无`，回答摘录：基于您的技能画像，我建议您考虑软件开发方向。匹配依据是您对 Docker、FastAPI 和 PostgreSQL 的熟练掌握，这些都是软件开发中常见的技术栈。已确认的优势是您对 Python 的掌握，这是开发这些技术栈的基础语言。待补的缺口是您在项目管理方面的经验，这在软件开发项目中非常重要。下一步建议您联系一些软件开发项目，了解项目管理和团队协作的实际操
- `profile-skills`：意图 `profile_question`，引用 `无`，回答摘录：我的技能画像中包括 FastAPI 和 Python，目标是 AI 后端开发。
- `data-skills`：意图 `evidence_explanation`，引用 `['eval-data-1']`，回答摘录：我有哪些数据相关能力？ [Evidence: eval-data-1]
- `rag-evidence`：意图 `evidence_explanation`，引用 `['eval-rag-1']`，回答摘录：我如何证明我做过 RAG？ [Evidence: eval-rag-1]
- `english-direction`：意图 `evidence_explanation`，引用 `无`，回答摘录：Based on the provided evidence, the career direction that fits best is related to backend development or data management, as evidenced by the skills in Docker, FastAPI, PostgreSQL,
- `project-experience`：意图 `evidence_explanation`，引用 `['eval-project-1']`，回答摘录：我有在校园项目中负责需求分析、接口开发和上线演示的项目经历，使用 FastAPI 与 SQLite。 [Evidence: eval-project-1]

## 能说明什么 / 不能说明什么

**能说明**：在当前这台机器、这个模型、固定证据与合成问题上，真实 provider 链路能够完成意图判断、回答生成和引用约束；失败样例与延迟可直接回看。这是比 demo 绿色 CI 更接近真实行为的 L2/L3 观察。

**不能说明**：
- 样本只有 10 条且为合成数据，不是真实用户或真实岗位分布，不能写成准确率或线上 SLA；
- 关键词通过只是廉价代理，未做逐句语义支持审查；
- 不评估 Qdrant + Qwen 嵌入/重排、LLM 画像抽取、岗位缺口分析、持久 Agent 调度、多 Agent 与 MCP 执行；
- 不构成生产部署、第三方托管模型或真实安装客户端验收。

## 复跑约定

- 数据与脚本分别在 `eval/cases/career_copilot_golden_v1.json`、`eval/real_model_eval.py`；结果 JSON 在 `eval/results/`；
- 报告需随模型、提示词或链路改动重跑；没有执行就如实写“未验证”，不沿用旧数字；
- CI 继续跑确定性的合成回归，不把本机模型结果当作可重复门禁。
