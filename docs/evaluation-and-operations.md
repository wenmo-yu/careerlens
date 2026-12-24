# 评测、验收与运维

本项目的“能运行”和“建议准确”是两个不同问题。现有测试覆盖基础业务闭环和开发回归；真实用户中的岗位判断质量尚需独立数据集验证。

## 验证矩阵

| 层次 | 当前方法 | 可以证明 | 不能证明 |
| --- | --- | --- | --- |
| 后端测试 | `pytest backend/tests` | 规则、路由和服务的预期行为 | 真实 PostgreSQL/Qdrant 性能或模型质量 |
| 前端检查 | `pnpm lint`、`pnpm build` | 类型/静态检查与可构建 | 浏览器端 E2E 体验 |
| Docker smoke | [`scripts/docker-smoke.ps1`](../scripts/docker-smoke.ps1) | 迁移、健康检查、业务闭环、MCP 鉴权在本机容器环境可运行 | 真实模型、生产流量与公网部署 |
| 合成基准 | 20 场景、80 Evidence、40 检索问题，Recall@5 | 冻结输入下的确定性回归 | 真实简历/JD 的准确率 |
| 真实模型小样本 | `eval/real_model_eval.py` + 固定 10 例 Copilot 问答 | 真实 provider 的意图/引用/范围外行为与延迟观察 | 用户准确率、生产 SLO、完整 Agent 运行时质量 |

评测实现见 [`backend/app/evaluation/runner.py`](../backend/app/evaluation/runner.py)，数据格式与指标细节见 [`eval/README.md`](../eval/README.md)。当前 v3 冻结基准针对**目录/规则抽取和本地混合检索**计算指标，不是 Qdrant + Qwen + DeepSeek 线上链路的综合效果。Supported Claim Rate 是别名与 Evidence ID 的自动代理校验，不是人工事实判定。即便合成集得分为 100%，也不能写成“真实业务准确率 100%”。

## 真实模型小样本观察（与 CI 分离）

CI 继续使用 `AI_PROVIDER=demo`、`RETRIEVAL_PROVIDER=hash` 做确定性门禁；真实模型另用可复跑脚本记录，避免把 mock 绿灯当效果：

```bash
# 先启动本机 Ollama 并准备 qwen2.5:3b；也可换成受支持的兼容 API
backend/.venv/Scripts/python.exe eval/real_model_eval.py \
  --provider local --base-url http://127.0.0.1:11434/v1 \
  --model qwen2.5:3b --api-key ollama \
  --output eval/results/real-model-qwen2.5-3b.json \
  --report docs/validation-report.md
```

当前固定用例在 [`eval/cases/career_copilot_golden_v1.json`](../eval/cases/career_copilot_golden_v1.json)，结果与限制见[真实模型验证报告](validation-report.md)。报告记录意图分类、引用落地、检索命中、关键词代理、范围外处理、回退/错误率和延迟，并公开失败样例；样本只有 10 条合成数据，不是用户准确率。重跑会更新报告与结果 JSON；未运行时不得沿用旧数字。

## 本机验收

在项目根目录运行：

```powershell
docker compose up -d --build
.\scripts\docker-smoke.ps1
```

Web 默认在 `http://localhost:3000`，API 文档在 `http://localhost:8000/docs`，MCP 在 `http://localhost:8001/mcp`，Qdrant Dashboard 在 `http://localhost:16333/dashboard`。smoke 成功应输出 `status : passed`，默认还会删除测试账号；用 `-KeepData` 才保留排查数据。Docker 命名卷在 `docker compose down` 后仍保留，`down -v` 会删除卷，不应用于需要保留数据的场景。

运行时指标在 `http://localhost:8000/metrics`（Prometheus 文本格式）：请求计数、延迟直方图、并发请求数。标签用路由模板而不是原始 URL，所以用户变多不会撑爆序列；`METRICS_ENABLED=false` 可关闭。

依赖与供应链检查（在 `backend/` 与 `frontend/` 分别执行）：

```text
python -m pip_audit --desc --skip-editable
pnpm audit --prod --audit-level high
```

CI 里这两条在独立的 `Dependency Audit` 工作流中运行，每周与依赖变更时触发，不与质量门禁混在一起——新披露的 CVE 应该让审计立刻变红，而不是卡住无关的 PR。

后端镜像使用 uv 两阶段构建并消费 `backend/uv.lock`（`uv sync --frozen`），依赖版本可复现。`INSTALL_ML`、`INSTALL_MULTIMODAL`、`INSTALL_OBSERVABILITY` 构建参数分别启用对应 extra；默认镜像只装核心依赖。修改 `pyproject.toml` 后须同步更新 `uv.lock`，否则 `--frozen` 构建会失败。

## 依赖与版本升级策略

- **已验证组合**：CI 使用 Python 3.12（项目支持 3.11+）、Node 22 + pnpm 10、PostgreSQL 17；后端依赖以 `backend/uv.lock` 为准，前端以 `frontend/pnpm-lock.yaml` 为准，桌面以 `desktop/src-tauri/Cargo.lock` 为准。当前主要技术栈是 LangGraph 1.x、FastAPI 0.115+、SQLAlchemy 2.0.36+、Next.js 16、React 19、Tailwind CSS v4、Tauri 2。文档只承诺这些经过 CI 验证的组合，不追“永远最新”。
- **锁文件必须同步**：Quality Gate 在 `backend-quality` 运行 `uv lock --check`；前端 job 使用 `pnpm install --frozen-lockfile`；镜像构建使用 `uv sync --frozen`；`backend/tests/test_dependency_sync.py` 校验 `pyproject.toml`、`uv.lock` 与 `frontend/package.json` 的版本号及 `requires-python` 一致。
- **升级节奏**：安全补丁与 Dependency Audit 告警优先立即处理；非安全 patch/minor 由 Dependabot 月度分组 PR 处理；非安全 major（LangGraph、MCP、Next、Tauri 等）暂停自动升级，按季度集中评估并附迁移说明，不自动合并。
- **合并门槛**：任何依赖升级 PR 必须通过 Quality Gate 的后端、前端、桌面构建与 Docker 冒烟；涉及模型或检索依赖时，再跑一次冻结回归门禁，不只看单测绿灯。

## 覆盖率口径

整体覆盖率下限 78% 由 `pytest --cov-fail-under=78` 执行；`scripts/check_coverage_floor.py` 再守住关键包下限（`app/runtime/agent` ≥80%、`app/services` ≥84%、`app/core` ≥84%、`app/retrieval` ≥77%、`app/evaluation` ≥85%）。`app/evaluation/cli.py` 已纳入统计；`app/runtime/sandbox.py` 只在 Windows 可执行，由 Windows job 的 `tests/test_sandbox.py` 与沙箱探针覆盖，Linux 聚合不计入，理由写在 `backend/pyproject.toml`。下限只升不降，不能为让失败的 PR 通过而下调。

## 常见排查路径

| 现象 | 优先检查 |
| --- | --- |
| Web 无法访问 API | 检查 `docker compose ps`、`/health/ready` 和浏览器请求。数据库不可用返回 503。Qdrant 不可用且使用 `auto` 时可返回 HTTP 200 和 `degraded`。 |
| Agent 无法提交或状态不更新 | 核对 `/api/v1/runtime/status` 的 scheduler 心跳，以及该 Run 的 `/api/v1/runs/{id}`。 [Agent 启动配置](api-and-configuration.md#启动持久-agent) |
| 评测/观测接口返回 401/403 | `required` 与 `optional` 使用实例 `OPS_ACCESS_TOKEN`。本地 `disabled` 可直接演示 |
| Evidence 已入库但搜索不到 | 检索诊断中的 `backend/fallback/reason`、Qdrant 健康状态、`/api/v1/evidence/reindex/{user_id}` |
| 模型一直回退 | `AI_PROVIDER`、Base URL、Key、模型名；检查观测摘要中的失败状态，不打印密钥或原文 |
| JD 漏掉技能 | 检查技能别名目录与 `extract_requirements`；当前是规则提取，非任意术语理解 |
| MCP 返回 401/403 | HTTP Token、subject、Scope、API/MCP 是否共用 pepper；区分未认证与权限不足 |
| 数据库 schema 不匹配 | migration job 日志与 Alembic revision；生产环境不要依赖自动建表 |

运行单项检查：

```powershell
pytest backend/tests
ruff check backend
Set-Location frontend
pnpm lint
pnpm build
```

GitHub Actions 配置在 [`.github/workflows/quality.yml`](../.github/workflows/quality.yml)。CI 的具体运行结果以仓库 Actions 页面为准。

## 指标解释

冻结回归门禁的价值在于代码或依赖变化后及时发现结果退化。仓库没有用合成样本的分数推断真实岗位决策的准确率，也没有把默认 Demo Provider 的输出当作真实模型能力。模型比较应在同一份有标注、脱敏且代表目标场景的数据上进行，并同时记录证据引用错误、延迟和成本。

## 评测计划与数据说明

> 对应方案 T10（P1）。仓库内回归使用合成数据；本节说明如何用你自己的数据或授权材料做更接近真实场景的评测，以及如何记录结果。

### 产品与 Agent 评测

先建立小规模、有代表性的脱敏/授权/合成标注集；规模建议 50–100 份 JD 与配套证据，按标注成本调整，**用质量而非数量**。覆盖技术、非技术、资格型、长尾技能、任选条件、明确不足与材料不充分场景。

| 指标 | 需要的验证 |
| --- | --- |
| JD 抽取 Precision / Recall / F1 | 对照人工标注的要求及原文位置 |
| Evidence Recall@K / Citation Precision | 区分召回相关性、引用存在性和语义支持（引用 ID 合法 ≠ 语义支持正确） |
| 状态判断准确性 | 充分 / 部分 / 未知 / 确认缺口的分类与冲突处理 |
| 无依据简历声明率 | 对照已确认个人职责与原始证据，人工审核 |
| Agent 任务完成 / 恢复率 | 明确输入、任务终态、重复执行与失败样例 |
| 成本与耗时 | 说明模型、硬件、样本、参数、延迟与费用来源 |

固定基线与改进条件，保留错误案例。合成回归、真实用户数据、真实模型结果与规则结果**分开报告**，不混写成"真实准确率"。 [评分口径](job-matching-and-planning.md#如何算分)

### 教程与学习反馈

欢迎独立学习者按初学者 / 有编程基础 / 已有 Agent 经验分组反馈，重点记录：

1. 不依赖作者口头指导时，能否找到适合入口、完成首个可运行练习；
2. 哪一课、哪条命令或哪个术语造成卡点，是否清楚本课与下一课的产出关系；
3. 能否区分教学项目与完整应用，能否独立选择一个改造问题；
4. 能否交付可验证的个人增量，而不是只改项目名或复制现成实现；
5. 能否准确解释个人贡献并回答至少三个技术追问。

可以从一次完整入门练习和一个独立改造小任务开始，不要求学完全部课程。自动检查、实际运行与学习者反馈分别记录，并保留原始卡点。

### 传播与转化指标

维护者可在 GitHub Insights / Traffic 查看访问、独立访问、克隆与来源，配合 Stars、Forks、真实 Issue、发布下载、课程反馈与独立改造作品。Traffic API 不开放时以页面实际可见数据为准，不编造访问量。

若要计算转化率，写明统计周期、分母、缺失数据和跨渠道归因限制。目标以可验证行为为主：找到体验入口、完成首次体验、跑通第一课、完成个人改造、产生高质量反馈；不设置"保证获得多少 Stars"的承诺。

### 已执行的合成回归（用于防回归）

本机实际运行冻结开发集 `dev_benchmark_v3`（20 场景 / 80 Evidence / 40 检索问题，Recall@5）：`profile_extraction_f1`、`evidence_recall_at_k`、`supported_claim_rate`、`requirement_matching_f1` 均为 **1.0**，状态 `passed`。数据集 SHA256 `a2dddb525be9…`，运行提交 `21a15a5`，Python 3.13.14，模型配置为确定性规则 + 本地词法检索。原始输出见 [`eval/results/w12-synthetic.json`](../eval/results/w12-synthetic.json)。

这只说明**该冻结合成开发集**没有回归；指标满分为夹具设计使然，不代表真实 JD、真实用户画像或真实模型的效果。合成结果与真实标注结果、学习者反馈应分开报告。

### 反馈模板

自愿反馈请按此结构提交，便于区分「真实卡点」与「作者已验证」：

```text
学习路径与入口：
停在哪一步/哪一课（含文件与行号或命令）：
环境与版本（OS / Python / Node / 依赖 / 模型配置）：
最小复现与实际输出（期望 vs 实际）：
是否愿意公开作品或反馈（默认不公开）：
```

仓库内回归使用合成数据与确定性模型，不包含真实用户材料、付费模型调用记录或第三方平台流量数据。需要这些数据的结论，请用获得的授权材料按上面的方法单独评测，并记录环境与版本。
