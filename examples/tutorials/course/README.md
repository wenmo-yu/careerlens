# my-careerlens：贯穿练习项目

这是"从空目录到完整 CareerLens"项目课的工作目录。你跟着教程一课一课往里加东西，最后手里有一个能演示、能讲清的完整系统——不是一堆跑完就忘的示例。

## 核心约定

- **一课的产出 = 下一课的输入**。每课把产出写进 `state/`，下一课从 `state/` 读。链不会断。
- **只用 Python 标准库**（除个别需后端依赖的课），不导入 `backend/app`，不依赖真实账号或供应商密钥。
- **可独立重跑**：每课从固定夹具读输入、覆盖式写产出，重跑结果确定。
- **`state/` 不进 git**：那是你本地的工作数据，教程从不提交它。

## 开始之前

```bash
python3 examples/tutorials/course/smoke.py       # 环境自检
```

01–05 不需要启动服务；从 06 起按[从这里开始](../../../tutorials/从这里开始.md)启动本机 Demo（默认 Compose）。

## 状态契约表（每课的产出与消费者）

| key | 产出它的课 | 内容 | 消费它的课 |
| --- | --- | --- | --- |
| `overview.json` | 01 | 你自己填的系统四层 + 两存储分工 | 02 |
| `request_map.json` | 02 | 一条请求的分步时序表 | 03 |
| `checks.json` | 03 | 九个里程碑检查卡 | 全书自检 |
| `evidence.json` | 06 | 带 ID 的第一条证据 | 07 |
| `evidence_dedup.json` | 07 | 去重后的证据库 | 08 · mini_agent |
| `blocks.json` | 08 | 带位置的解析块 | 10 |
| `ranking.json` | 10 | 手算融合排名结果 | 11/12 |
| `search_modes.json` | 13 | 三种检索模式对照 | 14 |
| `wiki.json` | 15 | 编译出的 Wiki 页 | 16 |
| `profile.json` | 18 | 带 evidence_ids 的画像条目与确认缺口 | 19/23（step23） |
| `jd.json` | 22 | 结构化岗位要求 | 23 |
| `match.json` | 23（`step23_match.py`） | 真实算出的匹配分与四档结果 | 24 |
| `plan.json` | 24（`step24_plan.py`） | 由 match.json 生成的真实排期 | 25 |
| `session.json` | 30 | 两轮会话记录 | 31 |
| `idempotency.json` | 36 | 一次可重放的 Run | 37 |
| `approval.json` | 39 | 审批与 digest | 40 |
| `workbench.json` | 48 | 完整工作台演示结果 | 49 |
| `connector.json` | 51 | 准入演示结果 | 52 |
| `sandbox.json` | 53 | 攻击矩阵对照 | 54 |

> 本表只列主链关键产物；各课 `state.write` 的全部键以对应课文为准，完整自查见[课程产物链路自检](课程产物链路自检.md)。 |

> 这张表是链的检查点。写每课时，正文的"产出"字段必须和这里一致；验收时抽查前课产出确实被后课读取。

## 能力边界与扩展

这里是**教学实现**：只用 Python 标准库、按课往 `state/` 写产物，原则上不导入 `backend/app`，不依赖真实账号或供应商密钥。完成 58 课说明你理解了机制、能搭能讲，并**不等于**独立实现了完整 Next.js / FastAPI / Tauri 产品。

完整 CareerLens 有真实业务 API、Evidence、审批、持久 Agent 与桌面宿主。想在这些能力上做自己的改造，走[打造属于你的项目](../../../tutorials/个人作品/README.md)：先固定上游版本与基线，再按[改造任务库](../../../tutorials/个人作品/改造任务库.md)选题。扩展教学产物时**保持 `state/` 前后课契约**——新增字段请写新的 key，并注明生产者/消费者，不要改写别的课消费的 key。

## 目录

```
course/
├── README.md            本文件
├── state.py             读写 state/ 的标准库 helper
├── smoke.py             环境自检
├── step06_evidence.py   第 06 课：写入第一条证据
├── step07_dedup.py      第 07 课：去重
├── step08_blocks.py     第 08 课：切块
├── step23_match.py      第 23 课：真实算出四档匹配与分数 → match.json
├── step24_plan.py       第 24 课：读 match.json 生成真实排期 → plan.json
└── state/               你的本地工作数据（gitignore）
```

**贯通示范（23→24）**：`python3 examples/tutorials/course/step23_match.py` 算出真实结果，`python3 examples/tutorials/course/step24_plan.py 6` 读它生成计划。改 step23 的夹具证据后依次重跑，分数、缺口、计划会一起变化——这是全书"数据链不断"的可运行样例。

## 从最小 Agent 到可启动的小应用：`bridge/`

`mini_agent` 之后如果想知道"真实应用还差哪几层"，看 [`bridge/`](bridge/README.md)。它在同一个 Agent Loop 上依次加 HTTP、SQLite、检索适配、SSE、只读 MCP 和容器，共 B1–B6 六个阶段：

| 阶段 | 加什么 | 对应主线 |
| --- | --- | --- |
| B1 | FastAPI 问答与参数校验 | 42 / 48 |
| B2 | SQLite 会话与消息恢复 | 05 / 35 |
| B3 | 词法默认，显式启用真实 embedding | 10–14 |
| B4 | SSE 观察模型与工具事件 | 38 |
| B5 | 只读 MCP 工具与白名单 | 50–52 |
| B6 | Docker 启动与数据卷 | 快速开始 |

桥接目录独立依赖、独立教学库、只用合成证据；它不改 `state/` 契约，也不读取真实工作区。FastAPI 未安装时，测试会自动跳过 HTTP 层。
