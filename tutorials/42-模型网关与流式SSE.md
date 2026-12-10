# 42 · 模型网关与流式 SSE：模型客户端不是 Agent SDK

第七编开始把前面所有能力接进工作台。第一站是模型网关：CLI 需要模型能力时，不直接连供应商，而是走内部网关的 `/internal/agent/model/complete`。这一课看网关的职责——模型客户端不是 Agent SDK，工具分片怎样装配，为什么这样分层。 [上一课：41 capability 五元组](41-capability五元组与里程碑M5.md) · 下一课：43 持久角色

**对应版本**：按当前 `backend/app/runtime/agent/model.py` 与 `api/routes/agent_internal.py` 核对。
**对应源码**：`backend/app/runtime/agent/model.py::stream_provider`、`backend/app/api/routes/agent_internal.py::complete`、`backend/app/llm/provider.py`。
**前置**：M5 + 第 32 课的模型配置。
**本篇产出**：`state/gateway.json`——网关职责与调用链。
**概念回链**：网关是 C17「MCP 与 ACP」和 C10「真实模型与兼容 API」两课概念的代码汇合点——协议在服务端收口，CLI 只说内部语言。

> **零基础提示**：把网关想成"公司前台"。CLI（员工）不自己打电话给供应商（外部），而是把请求交前台；前台核对工牌（capability）、决定能转哪些分机（工具白名单）、记录来访（观测），再把外部回复逐字传回。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
c = read('capability')
print('接上第 41 课：五元组 =', c['five_tuple'])
"
```

## 第 1 块：为什么不直接连供应商

第 32 课讲了三条模型路线。CLI 若直接连供应商，会有几个问题：

1. **密钥散落**：每个 CLI 进程都要配密钥；
2. **无法统一审计**：模型调用不进业务库；
3. **身份无法校验**：工具调用的权限没法绑定可信上下文。

网关的做法：CLI 拿 capability 调 `POST /internal/agent/model/complete`，网关校验令牌、用配置的 provider 调模型、记录观测、返回结果。**供应商细节只在服务端配置一处**。

<details>
<summary>一张图（网关在链路中的位置）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: CLI 经网关调用模型的链路
    accDescr: CLI 持 capability 调内部网关的 model/complete，网关校验令牌后经 provider 调模型，记录观测，把结果返回 CLI；密钥只在服务端配置。
    C["CLI 进程"] -->|"capability"| G["内部网关<br/>model/complete"]
    G --> V["校验 capability"]
    V --> P["provider<br/>Demo/兼容/本地"]
    P --> M["模型服务"]
    G --> O["观测记录"]
    G --> R["结果回 CLI"]
```

**文字版**：CLI 不直连模型，拿 capability 经网关调用；网关校验身份、选 provider、记录观测——密钥与审计集中在服务端。

</details>

## 第 2 块：模型客户端不是 Agent SDK

`model.py` 和 `llm/provider.py` 实现的是"模型协议客户端"——发消息、收 JSON、处理 SSE 流。**它不是 Agent SDK**（不替你管理 Agent 循环、不决定调哪个工具）。

项目红线明确：自研 Agent Core/Harness，不 fork 也不 vendor 别人的 Agent SDK，保留 LangGraph 领域工作流。网关只负责"把模型能力安全地接进来"，Agent 的决策循环由自研代码控制。

这个分层很重要：如果直接用 Agent SDK，SDK 会接管工具选择、循环、状态——那就失去对权限、审计、进程边界的控制了。

## 第 3 块：工具分片怎样装配

`agent_internal.py::model/complete` 接收 CLI 传来的 messages 与 tools 定义，其中：

- tools 来自 `tools.definitions()`（第 28 课讲的注册表，当前 34 个，按角色白名单裁剪前是全量）；
- 网关按角色白名单裁剪（第 43 课）；
- 模型返回的 tool_call 分片要正确拼接（一致性服务器测过这个，第 32 课）。

网关还会过滤工具：只保留在注册表里的（`allowed = {tool["name"] for tool in tools.definitions()}`），CLI 塞进来的未知工具名被丢弃。

**代码走读：网关的 `complete()` 路由逐行拆**。它是整个第七编最关键的一段服务端代码，值得完整看：

```python
@router.post("/internal/agent/model/complete")
async def complete(payload: ModelRequest, session: Session, capability: CapabilityHeader = None):
    claim, run, role_allowed = await _capability(session, capability)   # ① 验工牌+取角色白名单
    messages = [m.model_dump() for m in payload.messages]
    allowed = {tool["name"] for tool in tools.definitions()}            # ② 注册表基线
    if role_allowed is not None:
        allowed &= role_allowed                                          # ③ 角色只收窄
    offered = [t for t in payload.tools if t.get("name") in allowed]     # ④ 过滤未知工具
    if role_allowed is None:
        external = await mcp_execution.model_tools(...)                  # ⑤ 无角色时扩外部MCP工具
        offered.extend(t.definition() for t in external)
    provider = get_settings().agent_model_provider

    async def generate():                                                # ⑥ SSE 流
        try:
            async for event in model.stream_provider(messages, offered, provider=provider):
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
        except ModelUnavailable as exc:
            yield f"data: {json.dumps({'type':'done','stop_reason':'model_unavailable',...})}\n\n"
        except ValueError as exc:
            yield f"data: {json.dumps({'type':'done','stop_reason':'invalid_request',...})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream",
        headers={"Cache-Control":"no-store", "X-Accel-Buffering":"no", "X-Agent-Run": claim.run_id})
```

这段里有五个设计点：

1. **第③步 `allowed &= role_allowed` 是集合取交集**——角色白名单永远只能让工具集变小，不能变大。CLI 就算在 payload 里塞满工具，也过不了这一步。这正是第 43 课"只收窄不提权"的实现。
2. **第⑤步只有无角色时才扩 MCP 外部工具**——因为 MCP 工具的准入要靠 `caller_scopes`（第 51 课讲），有角色的场景先把角色白名单这条路走干净。
3. **第⑥步异常不中断流**：模型不可用或请求非法时，不抛 HTTP 错误让前端白屏，而是发一个 `stop_reason` 明确的 `done` 事件，最后照样发 `[DONE]`。前端永远能收到完整流。
4. **响应头 `X-Agent-Run` 带 Run ID**——前端可把这次 SSE 流对到具体 Run，排查时不用猜。
5. `X-Accel-Buffering: no` 是关掉 Nginx 缓冲，保证 token 真的一字一字流出来而不是攒一批。

**先预测，再核对**：

| 情形 | 预期 |
| --- | --- |
| CLI 传未知工具名 | 被网关过滤 |
| CLI 传带 capability 的请求 | 校验通过才处理 |
| 模型返回分片 tool_call | 客户端正确拼接（一致性测试覆盖） |

**失败样例：网关的四类拒绝/降级**：

| 输入 | 预期 | 依据 |
| --- | --- | --- |
| 不带 capability 调 model/complete | 401，无 SSE 流 | `_capability` 首行 `if not token` |
| capability 合法但 Run 已 not running | 409 | 网关五元组核对（第 41 课） |
| CLI 传 `tools` 里有一个 `drop_database` | 该工具从 `offered` 消失 | 不在 `tools.definitions()` 注册表 |
| 模型服务返回 5xx | SSE 里 `stop_reason=model_unavailable` + `[DONE]`，非 HTTP 500 | `generate()` 的 except 兜底 |

最后一行最容易被误解：**模型故障在 SSE 流内表达，不在 HTTP 状态码里**。因为流已经开始了（200 + StreamingResponse），中途改状态码是不可能的，所以只能在流里发一个带错误原因的 `done`。前端要认这个约定，不能只看 HTTP 200 就当成功。

**常见错误**：

1. 以为网关"转发模型请求"就够了——它还要验 capability、取角色白名单、过滤工具、记观测，任何一步都不能省。
2. 在 CLI 侧做工具过滤——CLI 是不可信的，过滤必须在服务端（`allowed &= role_allowed` 在网关里）。
3. 模型报错就抛 HTTP 500——流已开始，要在流内发 `stop_reason`，前端才有稳定处理。
4. 把"模型客户端"当"Agent SDK"——本项目自研 Agent Core，模型客户端只管协议，不管循环和工具决策（第 32 课的 T27 门禁）。
5. 忘了 `ensure_ascii=False`——中文 tool_call 参数会被转义成 `\uXXXX`，虽能解析但日志难读。

## 第 4 块：只改一个变量

**只改的变量**：`retrieval_backend` / provider 配置。

| 配置 | 网关行为 |
| --- | --- |
| Demo | 确定性输出，可复现 |
| 兼容 API | 走外部服务，需网络 |

## 第 5 块：诚实边界

- 网关代码是源码事实；
- 真实供应商调用、真实密钥、真实计费，本课没验证（第 32 课已明确）；
- "模型客户端不是 Agent SDK"是架构决策（ADR + T27 依赖门禁保证没有引入 Pi/OpenAI Agents SDK）。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码事实 | 网关职责、工具过滤、provider 抽象 | `model.py`、`agent_internal.py` |
| 架构事实 | 不用 Agent SDK | ADR、T27 门禁 |
| 未验证 | 真实模型调用质量与成本 | 未验证 |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('gateway', {
  'endpoint': '/internal/agent/model/complete',
  'identity': 'capability',
  'not_agent_sdk': True,
  'tool_filter': 'registry names only'
})
print('已写入 state/gateway.json')
"
```

下一课 [43 持久角色](43-持久角色与会话.md) 会看角色怎样冻结配置成快照、工具白名单怎样"只收窄不提权"。

## 下一步

第 43 课拆 `roles.py`：5 个模板、版本字段、allowlist 取交集、撤销自动暂停。
