# 架构决策记录（ADR）

本目录记录 CareerLens 中不可在编码阶段随意改动的架构决定。每条 ADR 写明选择、替代方案、风险、回滚方式和验证证据。

建议先读 8 条核心决定（下表第一组），需要追溯某个机制时再按主题查其余条目。各 ADR 记录作出决定时的状态与默认值；当前运行配置以 `backend/app/core/config.py` 与 `deploy/profiles/` 为准。决策按编号保留，执行边界的演进在对应 ADR 正文的关联与更新字段中说明。

## 核心决定（先读 8 条）

| 编号 | 决策 | 状态 | 对应阶段 |
| --- | --- | --- | --- |
| [0001](0001-v4-process-topology-and-ownership.md) |  V4 目标进程拓扑与唯一所有权 | Accepted | M0–M9 |
| [0002](0002-api-compatibility-baseline.md) | API 兼容基线 | Accepted | M0–M3 |
| [0010](0010-m3-agent-runtime-contract.md) |  M3 持久 Agent 运行契约与自研 Runner 实装 | Accepted | M3 |
| [0011](0011-m4-runtime-manager.md) |  M4 Runtime Manager（预热、租约、代际与准入） | Accepted | M4 |
| [0013](0013-m5-tool-ledger-and-approval.md) |  M5 durable tool ledger and approval/recovery loop | Accepted | M5 |
| [0015](0015-m6-multi-agent-task-tree.md) | M6 多任务树、角色隔离与结果投影 | Accepted | M6 |
| [0029](0029-appcontainer-sandbox.md) | Agent CLI 的 AppContainer 执行边界 | Accepted | M9 |
| [0037](0037-agent-context-budget.md) | Agent 上下文预算与会话级记忆边界 | Accepted | Agent 运行时 |

## 运行时、协议、桌面与沙箱

| 编号 | 决策 | 状态 | 对应阶段 |
| --- | --- | --- | --- |
| [0003](0003-runtime-jsonl-protocol-v1.md) | Runtime JSONL v1 自定义协议 | Accepted | M0、M3、M4 |
| [0004](0004-m0-scripted-runner-prototype.md) |  M0 自研 Runner 原型与验证边界 | Accepted | M0、M3 |
| [0005](0005-m0-static-export-packaging-and-job-object.md) |  M0 静态导出、Python 打包与 Job Object 原型边界 | Accepted | M0 |
| [0006](0006-runtime-jsonl-v1-method-registry.md) | Runtime JSONL v1 方法注册表与错误码 | Accepted | M0、M3 |
| [0007](0007-m1-daemon-supervision-prototype.md) | M1 用户级 Daemon 原型与进程监督边界 | Accepted | M1、M2 |
| [0008](0008-daemon-control-protocol-v1.md) |  Daemon 控制协议 v1 | Accepted | M2 |
| [0009](0009-daemon-implementation-step-one.md) |  Daemon 实装第一步（模块边界与可测性） | Accepted | M2 |
| [0014](0014-tauri-host-and-daemon-control.md) | Tauri 2 桌面宿主与 Daemon 控制面骨架 | Accepted | M2、M6 |
| [0017](0017-m5-workspace-file-broker.md) | M5 工作区文件 broker 与路径授权 | Accepted | M5 |
| [0018](0018-runtime-heartbeat-health.md) |  Worker 与 Scheduler 的显式心跳健康语义 | Accepted | M2、M9 |
| [0019](0019-agent-workbench-ui.md) | Agent 工作台最小界面 | Accepted | M6 |
| [0025](0025-desktop-autostart-and-wake.md) | 开机自启与唤醒计划任务 | Accepted | M2/M8 |
| [0027](0027-local-logs-and-backup.md) | 本地日志滚动与数据库备份 | Accepted | M2 |
| [0028](0028-agent-workbench-live-events.md) |  Agent 工作台的实时事件与计划/通知视图 | Accepted | M6 |
| [0030](0030-desktop-notification-delivery.md) | 桌面通知投递 | Accepted | M8 |
| [0031](0031-sandboxed-cli-execution.md) |  把 scheduler 的 CLI 放进 AppContainer（管道 + 运行时暂存） | Accepted | M9 |
| [0033](0033-mcp-execution-in-appcontainer.md) | 在 AppContainer 内执行 MCP 工具 | Accepted | M8/M9 |
| [0038](0038-evidence-driven-source-convergence.md) |  从可举证的环境构造重复开始收敛 | Accepted | Agent 运行时 |

## 多 Agent、计划、角色与通知

| 编号 | 决策 | 状态 | 对应阶段 |
| --- | --- | --- | --- |
| [0016](0016-m8-durable-schedules.md) | M8 持久计划与去重触发 | Accepted | M8 |
| [0020](0020-m8-role-lifecycle.md) | M8 持久角色生命周期与工具收窄 | Accepted | M8 |
| [0021](0021-m8-inbox-and-search.md) | M8 应用内通知与任务搜索 | Accepted | M8 |
| [0022](0022-m8-mcp-connector-admission.md) |  M8 MCP 受控接入——准入策略层 | Accepted | M8 |
| [0023](0023-m8-role-schedule-linkage.md) | M8 角色与计划联动 | Accepted | M8 |
| [0024](0024-m8-wake-reconciliation.md) | M8 唤醒感知与错过策略对账 | Accepted | M8 |
| [0032](0032-task-retry-semantics.md) |  任务重跑是"新增一棵树"，不是"改旧记录" | Accepted | M6 |

## 业务、隐私与一致性

| 编号 | 决策 | 状态 | 对应阶段 |
| --- | --- | --- | --- |
| [0034](0034-requirement-evidence-review.md) | JD 要求级补证候选与引用审查生命周期 | Accepted | 业务评分 |
| [0035](0035-goal-level-aggregation.md) | 目标级只读聚合与岗位—分析精确关联 | Accepted | 业务评分/成长 |
| [0036](0036-interview-review-case-boundary.md) |  面试复盘最小闭环只作为教学案例 | Accepted | 业务成长/教学 |
| [0039](0039-shared-budget-preview-only.md) | 统一预算预览与正式计划存储边界 | Accepted | 产品范围 |
| [0041](0041-goal-plan-storage-off-by-default.md) |  目标级正式计划存储：独立实体，默认关闭 | Accepted | 业务成长 |
| [0042](0042-saved-job-link-authority.md) | 岗位身份由 saved_job_id 决定，不用 JD 文本认领分析 | Accepted | 业务/一致性 |
| [0043](0043-analysis-availability-projection.md) | 分析可用性由服务端统一投影，不靠表单比较猜测 | Accepted | 业务/一致性 |
| [0044](0044-goal-plan-redaction-on-evidence-delete.md) | 单条 Evidence 删除时红删目标计划派生快照 | Accepted | 隐私/一致性 |
| [0045](0045-consistency-c1-to-c5.md) |  全链路一致性收敛（首页决策、候选核实与证据边界） | Accepted | 产品一致性 |
| [0046](0046-resource-identity-and-browser-boundary.md) |  资源身份收敛与 Demo 静态边界 | Accepted | 交互/验收 |
| [0047](0047-e-release-teaching-evaluation-boundary.md) |  版本状态、教学成果与合成评测边界 | Accepted | 发布/教学/评测 |
| [0048](0048-final-gap-closure.md) | 快照生命周期与删除传播 | Accepted | 一致性/隐私 |
| [0049](0049-final-wrap-up.md) |  业务闭环与门槛契约 | Accepted | 发布/门禁 |
| [0050](0050-residual-acceptance.md) |  浏览器视口、规模基线与独立目录教学复核 | Accepted | 一致性/浏览器 |
| [0051](0051-goal-level-execution-deferred.md) | 目标级执行系统范围 | Accepted | 产品范围 |

## 模型、评测与发布

| 编号 | 决策 | 状态 | 对应阶段 |
| --- | --- | --- | --- |
| [0012](0012-m5-model-gateway-provider.md) |  M5 Agent Model Gateway 接入 OpenAI-compatible 流式供应商 | Accepted | M5 |
| [0026](0026-model-provider-conformance.md) |  模型网关一致性服务器 | Accepted | M5 |
| [0040](0040-release-and-evaluation-boundary.md) | 发布与评测边界 | Accepted | 部署/评测 |

## 索引约定

- 新增 ADR 使用 `00NN-短名.md`，并归入上面某一组；跨组时只在主组列一次。
- 状态 `Accepted` 表示该决策已纳入当前基线；具体实现范围以源码为准。
- 被新决定替代时保留原文，在状态列标注由哪条 ADR 取代。

## 优先级

1. 项目架构与协议设计中的明确决定；
2. 当前仓库的实际契约与测试；两者冲突时先提新 ADR，不能私下改范围；
3. 学习资料中的架构原则；
4. 上游实现细节。
