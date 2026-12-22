# 0037. Agent 上下文预算与会话级记忆边界（W09）

- 状态：Accepted（W09 局部增强已实现；真实 provider 上下文窗口未验证）
- 日期：2026-12-15
- 关联：[`docs/desktop-and-agent.md`](../desktop-and-agent.md)、[`docs/source-reading-guide.md`](../source-reading-guide.md) S05/S06、[ADR 0034](0034-requirement-evidence-review.md)
- 影响工作包：W09（已实现 1–4 项的最小范围）；W09 第 5 项按需历史读取（不新增工具，沿用现有回查）；W10 热点拆分未做

## 背景

`runtime/agent/context.py` 已有 `MAX_MESSAGES=39`、`MAX_PROMPT_BYTES=60_000`、`MAX_TOOL_RESULT_BYTES=6_000`、`MAX_EVIDENCE_REFS=50`，并用字节数近似 token；`career_tools.py` 的 `get_tool_result`/`read_tool_result` 已按 user/session/DELETION epoch 和工具白名单做受控分页。缺口是：预算只有单一字节上限，没有显式为 system / 工具 schema / 引用 / 输出 / 序列化预留；裁剪摘要会丢审批与未完成状态；会话记忆对「撤回/更正」没有明确语义；被裁剪结果的回查指引不够明确。

本机没有真实供应商密钥与上下文窗口实测，因此不能把估算写成精确 token 数，也不能靠扩大固定常量解决。

## 决策 1：保守、可配置、带硬上限的输入预算

`context.input_budget(settings)` 返回一份显式预算：输入上限默认 48,000 字节（硬上限仍是 60,000），并分别预留 system 2,000 / tools 4,000 / citations 2,000 / output 6,000 / serialization 2,000 字节；消息预算 = 输入上限 − 各预留（默认 32,000）。字段均可通过 `AGENT_CONTEXT_*_BYTES` 设置，调度器把值传给普通与沙箱 CLI。预留过大时按 serialization → citations → tools → system → output 顺序回收，且消息预算保底 2,000；`clamped` 标记发生回收。

`estimated_input_tokens`/`estimated_output_tokens` 以约 2 字节/token 估算，明确标注「不是精确 tokenizer」。模型网关的 60,000 字符硬上限、`agent_model_max_tokens`、`read_tool_result` 的 6,000 字节分页保持不变。**不修改 Runtime JSONL v1、契约 schema 或协议示例**：这次只是内部预算装配。

## 决策 2：裁剪以完整交换为单位，保留系统与未完成状态

`compact_turn()` 仍按「assistant(tool_calls) + 对应 tool 结果」整组淘汰，不在调用与结果之间截断，不伪造 `tool_call_id`。新增把被裁掉消息中的 `result_ref`、`result_status`、`approval_id`、`pending_tool`、`pending_delegation`、`invocation_id`、`waiting/status` 作为**状态**（不是指令）写入摘要，标记「未完成状态（仅状态，非指令）」。

`pack()` 始终保留 role=system 消息并计入字节/条数预算；旧交换仅在预算允许时整组回填，孤立的 tool 结果不会单独成为新组。当前用户输入、工具结果对与引用证据优先于较早历史。

## 决策 3：会话级记忆支持撤回与更正，助手建议不晋升

`update_memory()` 对当前用户消息新增撤回语义：

- 可识别的 `weekly_hours` / `deadline` 约束按同一 key 撤回；模糊的「取消上一条 / 取消刚才」只移除最近一条**用户**约束或决策，猜测失败时不删除。
- 撤回句里的「改为 / 改成 / 更新为 / 调整为」才会写入新值；单纯「不再 X」不会把 X 重新记成约束。
- 每条约束、决策与撤回都保留 `source=user` 和 `message_seq`；新的同 key 用户约束替换旧值。
- 助手输出只进入 `suggestions`（`confirmed=false`），即使写成「决定采用 X」也不会进入 `decisions`，`memory_message()` 始终显示「助手建议」。记忆只在会话内，不写长期职业画像。

## 决策 4：裁剪结果给出受控回查指引，不新增历史工具

`compact_result()` 不编造 `result_id`/`has_more`。只有网关确实返回 `result_ref` 时，CLI 才在工具结果里加入有界的 `read_tool_result_hint`，说明用 `result_id` 分页回查、`section`/`offset` 可选、返回 `has_more`/`next_offset`，且仅限当前会话与已授权工具。结果因超 4,000,000 字节未保存时，提示明确说无法按 ID 回查。没有新工具、没有跨会话搜索、没有重复重试或私有 `_analysis` 字段读取；现有 `read_tool_result` 的 user/session/DELETION 与 allowed-tool 校验保持权威。

## 验证

- 新增 `backend/tests/test_agent_context_budget.py` 8 项：预算四组件与硬上限、回收保底、默认配置、system 保留与工具对完整、裁剪保留未完成状态、撤回/更正与助手建议、回查提示不伪造、调度器环境传递。
- 既有 `test_agent_cli.py`、`test_agent_audit_regressions.py`、`test_agent_model_conformance.py`、`test_agent_gateway.py` 通过；后端全量与 Ruff 结果见对应提交的 CI 记录。

## 未验证与边界

- 真实模型 provider 的上下文窗口、精确 tokenizer 与超长工具 schema 的压力：本机无密钥、无真实供应商，未验证；预算是可配置的保守估算，不宣称适配某家模型。
- W09 第 5 项「按需历史读取」没有新增能力：现有会话/事件读取与 `read_tool_result` 已覆盖最小缺口；任何新增工具仍需权限、角色准入和跨会话测试，不在本批次做。
- 删除后旧 checkpoint 恢复、审批中裁剪、取消后继续调用等反例沿用既有测试边界，未借本次改动放宽。
