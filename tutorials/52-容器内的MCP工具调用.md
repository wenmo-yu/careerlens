# 52 · 容器内的 MCP 工具调用：stdio JSON-RPC 与可判定错误

第 51 课的准入通过后，这一课看真正的执行：工具怎样在 AppContainer 内用 stdio JSON-RPC 调用、结果怎样限制为 text-only、失败怎样变成可判定的错误码。 [上一课：51 MCP 连接器准入](51-MCP连接器准入.md) · 下一课：53 AppContainer 沙箱

**对应版本**：按当前 `backend/app/runtime/agent/mcp_client.py` 与 `mcp_execution.py` 核对。
**对应源码**：`backend/app/runtime/agent/mcp_execution.py::execute`、`backend/app/runtime/agent/mcp_client.py`、`backend/tools/mcp_sandbox_e2e.py`、`docs/evidence/mcp-sandbox-e2e.json`。
**前置**：第 51 课的 `state/connector.json`。
**本篇产出**：`state/mcp_exec.json`——调用与错误码对照。
**概念回链**：容器执行是 C09「MCP 与 ACP」+ C18「桌面版与 daemon」两课概念的交汇——协议在这里落地成一次真实的沙箱内调用。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
c = read('connector')
print('接上第 51 课：admit 纯判定 =', c['admit_is_pure'])
"
```

## 第 1 块：stdio JSON-RPC 握手

`mcp_client.py` 实现标准 MCP 客户端：启动外部 server 子进程，通过 stdin/stdout 交换 JSON-RPC 消息。

流程：
1. `initialize` 握手，协商协议版本与能力；
2. `tools/list` 拿工具清单；
3. `tools/call` 调用具体工具；
4. 解析响应，处理 `isError`。

**为什么 stdio**：本地子进程的简单通信方式，不需要网络端口。配合 AppContainer 隔离（第 53 课），子进程在一个受限环境里跑。

限制：消息大小有上限（`MAX_` 常量），响应里的 `content` 只取 text 部分——这就是 text-only 边界。外部 server 返回图片、二进制资源，不会直接进模型上下文。

## 第 2 块：admit 之后的 execute

`mcp_execution.py` 把准入与执行接起来：

1. 解析 `namespace.tool` 全限定名；
2. 查 connector（按调用方 user_id 隔离）；
3. 调 `admit()` 判定——未准入返回具体拒绝码；
4. 准入后，检查沙箱可用性；
5. 有沙箱则经 `mcp_client` 执行；无沙箱则明确返回 `sandbox_unavailable`——**不伪造结果**（若 connector 没配 launch_command 则是 `execution_unavailable`，两个码含义不同，见第 3 块）。

这套设计的关键：准入判定是真实的（第 51 课），执行边界是明确的（有沙箱才执行）。

## 第 3 块：可判定的错误码

执行层把失败分成明确的码。按当前 `mcp_execution.py::execute` 逐一核对：

| 错误码 | 含义 | 触发（源码条件） |
| --- | --- | --- |
| `connector_not_found` | 没有这个 connector | 按 user_id + namespace 查不到 |
| `config_digest_mismatch` 等 | 准入被拒 | `admit()` 返回的拒绝码（第 51 课五个） |
| `tool_not_allowed` | 工具不在白名单 | `_tool_name` 不在 allowed_tools |
| `execution_unavailable` | 没有可执行的启动配置 | `launch_command` 为空 |
| `sandbox_unavailable` | 沙箱不可用 | `not sandbox.supported()` 或 SandboxUnavailable |
| `tool_timeout` | 调用超时 | `McpTimeout`，超过 `agent_mcp_timeout_seconds` |
| `tool_protocol_error` | 协议错误 | `McpProtocolError`（JSON-RPC 格式/版本问题） |
| `tool_failed` | OS 级失败 | `OSError`（如子进程启动失败） |
| `tool_error` | 工具自己报的错 | 结果里 `is_error=true` |
| `ok` | 成功 | 正常返回 text 结果 |

**为什么要细分**：每个码对应不同的处理——超时可能重试，协议错误说明版本不兼容，`tool_error` 要读工具给的错误消息，`sandbox_unavailable` 是环境问题而不是工具问题。笼统的"调用失败"让诊断无从下手。

**注意两个容易记混的码**（这也是旧教程讲错的地方）：

- `execution_unavailable` 不是"无沙箱"，而是"connector 没有审核过的 launch_command"——注册了但没配启动命令，准入能过但执行不了。
- `sandbox_unavailable` 才是环境不支持（非 Windows 或 AppContainer 不可用）。工具主动返回错误是 `tool_error`，OS 级异常才是 `tool_failed`——两者来源不同。

**代码走读：`execute()` 的判定链**。这个函数把准入与执行串起来，错误码就是它每一步的返回：

```python
async def execute(session, *, user_id, qualified_name, arguments, config_digest_supplied, caller_scopes):
    namespace = qualified_name.split(".", 1)[0]
    record = await session.scalar(select(AgentMcpConnector).where(
        AgentMcpConnector.user_id == user_id,
        AgentMcpConnector.namespace == namespace))
    if record is None: return McpDecision(..., "connector_not_found", ...)
    allowed, reason = admission.admit(record, qualified_name=qualified_name, ...)  # 纯判定
    if not allowed: return McpDecision(..., reason, ...)                            # 透传拒绝码
    tool = _tool_name(qualified_name)
    if tool not in record.allowed_tools: return McpDecision(..., "tool_not_allowed", ...)
    if not record.launch_command: return McpDecision(..., "execution_unavailable", ...)
    if not sandbox.supported(): return McpDecision(..., "sandbox_unavailable", ...)
    try:
        result = await _call(command=list(record.launch_command), cwd=record.launch_cwd,
                             tool=tool, arguments=arguments or {}, timeout=timeout)
    except sandbox.SandboxUnavailable as exc: return McpDecision(..., "sandbox_unavailable", ...)
    except mcp_client.McpTimeout: return McpDecision(..., "tool_timeout", ...)
    except mcp_client.McpProtocolError as exc: return McpDecision(..., "tool_protocol_error", ...)
    except OSError as exc: return McpDecision(..., "tool_failed", ...)
    if result.get("is_error"): return McpDecision(..., "tool_error", ..., result)
    return McpDecision(..., "ok", "", result)
```

注意 `caller_scopes` 的注释：**"Callers scopes come from the trusted invocation context, never the model"**——scope 来自可信上下文，不是模型给的。这和第 28 课"身份不来自模型"一脉相承。

`McpDecision` 的第一个布尔字段是 `truncated`（结果是否被截断），第二个是 `ok`，然后是 code/message/payload——五个字段把"成没成、为什么不、结果是什么、有没有截断"一次说清。

一致性服务器（第 32 课）测过客户端对 429/5xx/慢响应的处理，这套错误码是那套处理在 MCP 场景的延伸。

**先预测，再核对**：

| 情形 | 错误码 |
| --- | --- |
| 外部 server 卡住不回 | tool_timeout |
| 返回格式错误的 JSON-RPC | tool_protocol_error |
| 工具主动返回错误（isError） | tool_error |
| 不在 Windows/无 AppContainer | sandbox_unavailable |
| connector 没配 launch_command | execution_unavailable |

<details>
<summary>一张图（MCP 工具调用链）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: MCP 工具从准入到执行的链路
    accDescr: 全限定工具名经 admit 判定，未准入返回拒绝；准入后检查沙箱可用，可用则在 AppContainer 内用 stdio JSON-RPC 调外部 server，结果限 text-only，失败按错误码分类。
    T["namespace.tool"] --> AD["admit 判定"]
    AD -->|deny| DENY["拒绝码"]
    AD -->|allow| SB{"沙箱可用？"}
    SB -->|否| EU["sandbox_unavailable"]
    SB -->|是| EX["AppContainer 内 stdio JSON-RPC"]
    EX --> TX["text-only 结果"]
    EX --> ERR["分类错误码"]
```

**文字版**：准入→沙箱检查→（有沙箱）stdio 调用→text-only 结果或分类错误；无沙箱明确返回 `sandbox_unavailable`，不伪造。

</details>

## 第 4 块：跑 e2e 实验

`backend/tools/mcp_sandbox_e2e.py` 用项目自带的 fixture server 跑：

- `fixture.echo` — 正常调用；
- `fixture.boom` — 工具失败；
- 旧指纹调用 — 被拒。

证据在 `docs/evidence/mcp-sandbox-e2e.json`。

**注意（诚实边界）**：这是本机 fixture + AppContainer 的机器验证，证明"执行路径与错误码按设计工作"。它不证明真实第三方 MCP server 的兼容性，也不代表真人验收。

## 第 5 块：只改一个变量

**只改的变量**：调用 `fixture.boom` 代替 `fixture.echo`。

| 工具 | 结果 |
| --- | --- |
| fixture.echo | `ok`，返回 text 结果 |
| fixture.boom | `tool_error`，工具主动报错 |

**失败样例：e2e 证据里的三种结果**（`docs/evidence/mcp-sandbox-e2e.json` 实测）：

| 调用 | 证据里的 code | 为什么 |
| --- | --- | --- |
| `fixture.echo` | `ok` | text 结果正常返回，`is_error=false`、`truncated=false` |
| `fixture.boom` | `tool_error` | 工具自己报 `is_error=true` |
| 用旧 fingerprint 调 | `config_digest_mismatch` | 准入层就拒了，根本没进沙箱 |

这三个例子覆盖了"成功 / 执行层失败 / 准入层拒绝"三类路径。注意第三个——它在 `admit()` 就被拦下（第 51 课），没走到沙箱，所以错误码是准入码而不是执行码。

**常见错误**：

1. 把 `execution_unavailable` 当成"没沙箱"——它是"没配 launch_command"；没沙箱是 `sandbox_unavailable`。
2. 把 `tool_error` 和 `tool_failed` 混了——前者是工具主动报 `is_error`，后者是 OS 级 OSError，触发源不同。
3. 以为准入拒绝也会启动子进程——`admit()` 纯判定、零 I/O，拒绝时直接返回拒绝码，不碰沙箱。
4. 把 caller_scopes 从模型参数里取——源码注释明确"never the model"，scope 来自可信调用上下文。
5. 以为 text-only 意味着"内容绝对安全"——它只保证不把图片/二进制塞进上下文，文本里的提示注入仍要警惕。

## 第 6 块：诚实边界

- 调用链与错误码是源码事实，有 e2e 证据；
- 真实第三方 server、真实网络、真实沙箱攻击测试，本课没做；
- text-only 边界是代码保证，不等于所有内容都安全（提示注入仍需注意）。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | fixture 调用成功/失败、错误码分类 | `mcp-sandbox-e2e.json` |
| 源码事实 | stdio JSON-RPC、text-only、错误码 | `mcp_client.py`、`mcp_execution.py` |
| 未验证 | 真实第三方 server、真实网络 | 未验证 |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('mcp_exec', {
  'protocol': 'stdio JSON-RPC',
  'boundary': 'text-only',
  'error_codes': ['tool_timeout','tool_protocol_error','tool_error','tool_failed','sandbox_unavailable','execution_unavailable'],
  'e2e_evidence': 'docs/evidence/mcp-sandbox-e2e.json'
})
print('已写入 state/mcp_exec.json')
"
```

下一课 [53 AppContainer 沙箱与攻击矩阵](53-AppContainer沙箱与攻击矩阵.md) 会看隔离由 OS 强制的实证，以及攻击矩阵测出什么。

## 下一步

第 53 课拆 `runtime/sandbox.py` 与 `docs/evidence/appcontainer-attack-matrix.json`：-supported 检测、受限 token、攻击矩阵结果。
