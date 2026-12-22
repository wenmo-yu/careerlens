# 0038. W10 从可举证的环境构造重复开始收敛

- 状态：Accepted（W10 第一步已实现；Scheduler/Store/隐私等大热点未拆）
- 日期：2026-12-15
- 关联：[`docs/source-reading-guide.md`](../source-reading-guide.md) S05/S06、[ADR 0037](0037-agent-context-budget.md)
- 影响工作包：W10（局部）、后续热点拆分（待证据）

## 证据先行

W10 规范明确「文件行数或字节数不等于设计缺陷」，禁止为缩短文件拆事务、移除锁或改变 API。因此先核对实际重复与调用面，而不是按行数切文件：

| 证据 | 实测 |
| --- | --- |
| 重复构造 | `scheduler.py` 的 `_cli_env()` 与 `_sandbox_cli_env()` 各写一次 `PYTHONUNBUFFERED`、`PYTHONUTF8`、`AGENT_MAX_TURNS`、`AI_MAX_PROMPT_CHARS`；再加 W09 已抽出的 6 个 `AGENT_CONTEXT_*`，共 **10 个共享键** |
| 调用面 | 生产代码只有 2 处调用（`_spawn` 普通 CLI 与 `_spawn_in_container`），测试以模块属性 monkeypatch `_cli_env`；没有外部 import |
| 规模 | `scheduler.py` 收敛前后都是 **1001 行**——本次不是为减行而拆，而是消除字面重复 |
| 边界 | 未触及领取/租约/fencing/取消/恢复、Run 所有权、事务提交与锁顺序，也未改 JSONL v1 或任何 schema |

更大的热点（`store.py`、`multi.py`、`privacy.py`、`agent_internal.py`、前端 `career-workspace.tsx` / `lib/api.ts`）尚无同等清晰、低风险的重复证据，本批次不动。

## 决策

1. 新增纯函数 `_agent_env(settings)`：返回 4 个通用启动键 + 6 个上下文预算键；不读进程环境、不写文件、不抛配置外的副作用，对部分 `SimpleNamespace` 仍可用。
2. `_cli_env()` 与 `_sandbox_cli_env()` 保留为 facade：前者继续白名单继承系统变量，后者继续只给 `PYTHONPATH` + 共享环境；两者返回值键集合与值不变。
3. `_agent_context_env(settings)` 保持独立职责（从 `input_budget()` 结果映射环境变量），`_agent_env()` 组合它；不新增模块，不引入循环依赖。
4. 不为「看起来更整齐」改变环境变量名、启动命令、cwd、凭据隔离或沙箱白名单。

## 验证

- `test_agent_context_budget.py` 新增 1 项：共享 helper 确定性、无密钥键、两个启动路径逐键一致、`PYTHONPATH` 仍各自存在。
- 定向回归：`test_agent_context_budget.py`、`test_scheduler_sandbox.py`、`test_agent_scheduler.py` 共 28 项通过；Ruff 全量通过。完整后端与 CI 结果见对应提交的 CI 记录。

## 后续局部收敛

W06 G2 存储落地时，`career_tracking.py` 新路由又出现了 3 处相同的开关门禁与 2 处相同的写授权；已抽成 `_require_goal_plan_feature()` 与 `_authorize_goal_plan_write()`，状态机、事务与响应行为不变，15 项目标相关测试通过。这仍属于「先举证、再消重」，不是按行数拆文件。

## 大热点最终评估（W10 收尾）

| 热点 | 实测规模与耦合 | 结论 |
| --- | --- | --- |
| `scheduler.py` / `store.py` / `multi.py` | 1001 / 888 / 752 行；`store.py` 内直接 `session.commit()` 0 处，事务由业务入口控制；租约、fence、取消、任务树终态互相牵连 | 已抽共享 CLI 环境；不按行数拆事务/状态机 |
| `privacy.py` / `agent_internal.py` | 936 / 626 行；删除闭包涉及代际与多表依赖，网关涉及 scope/审批/审计 | W06 G2 仅按既有清单登记新表；不抽公共写路径 |
| `career-workspace.tsx` / `lib/api.ts` | 853 / 1921 行；工作区面板有 17 处 `useState`，但单一状态所有者与路由恢复正常，API 文件是领域端点集合 | 无重复逻辑证据，不为减行拆分 |

行数本身不是缺陷；上述热点没有同等清晰的重复/耦合证据与行为冻结测试，贸然拆分会违反 W10 的「不拆事务、不改 API」边界。W10 在可举证范围内已完成。

## 未做 / 后续

Scheduler 的计划触发、领取与恢复，Store 的事务/CAS，隐私清理的删除闭包，网关授权与前端面板拆分均未改；若后续要做，必须同样先提交重复/耦合证据与行为冻结测试，再逐项抽取。
