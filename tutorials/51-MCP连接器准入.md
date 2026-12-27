# 51 · MCP 连接器准入：默认禁用、命名空间、配置指纹

第 50 课分清了两个方向。这一课看 Agent 接入外部工具的第一道门：一个 `AgentMcpConnector` 怎样注册、为什么默认禁用、命名空间怎样隔离、配置指纹怎样固定审核过的启动配置。 [上一课：50 MCP 服务与 ACP](50-MCP服务与ACP对照.md) · 下一课：52 容器内 MCP 调用

**对应版本**：按当前 `backend/app/runtime/agent/mcp_connectors.py` 与 `models/mcp_connector.py` 核对。
**对应源码**：`backend/app/runtime/agent/mcp_connectors.py::admit::config_digest::_validate::register`、`backend/app/models/mcp_connector.py`、`contracts/agent-mcp-connector-v1.json`。
**前置**：第 50 课的 `state/protocols.json`。
**本篇产出**：`state/connector.json`——准入判定对照。
**概念回链**：连接器准入是 C09「MCP 与 ACP」里"受控接入"概念的代码落地——协议让你能连，准入策略决定该不该连。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
p = read('protocols')
print('接上第 50 课：两个方向 =', p['two_directions'])
"
```

## 第 1 块：默认禁用

`register` 创建的 connector 状态是 `registered`（未启用）。要真正启用，必须显式调用状态变更接口把它设为 `enabled`。这是"默认 deny"原则：**新接入的外部工具默认不工作，直到有人审核并启用**。

为什么这样设计：外部 MCP server 可能来自第三方，代码不受控。默认禁用保证"装上不等于跑起来"——不会因为配置了一个 connector 就自动获得执行权限。

## 第 2 块：命名空间隔离

`_validate` 校验命名空间格式（`NAMESPACE_RE`），每个 namespace 只能注册一个 connector（`connector already registered for this namespace`）。工具用全限定名 `namespace.tool_name` 调用。

**代码走读：三个正则与一个上限**。准入policy开头定义了四个硬约束：

```python
NAMESPACE_RE = re.compile(r"^[a-z][a-z0-9_-]{2,31}$")  # 小写字母开头，总长3-32
TOOL_RE = re.compile(r"^[a-z][a-z0-9_-]{0,63}$")       # 工具名最长64
VALID_SCOPES = ("read", "write", "manage")             # scope 只有三种
MAX_TOOLS = 50                                          # 每个connector最多50个工具
```

`_validate` 据此拒绝非法配置：namespace 不符 `ConnectorConflict("invalid_config: bad namespace")`；`allowed_tools` 不是 list 或不在 1–50 之间也拒；`required_scope` 不在三种之列拒。工具名经 `dict.fromkeys` 去重保序。**这些校验在注册时做，不在每次调用时做**——坏配置进不了库。

命名空间的价值：

- 不同外部 server 的工具不会撞名；
- 网关能按 namespace 快速定位 knob；
- 权限白名单按 namespace 组织。

## 第 3 块：配置指纹固定启动配置

`config_digest`（`backend/app/runtime/agent/mcp_connectors.py` 第 30 行）把 namespace、启动命令、工作目录、required_scope 等规范化后算 SHA256。源码注释（第 40-41 行）很关键：

> The launch command decides which program runs and the working directory decides what relative paths it can resolve. Both are part of the digest: swapping either invalidates every approval bound to the old digest.

意思是：**启动命令和工作目录都在指纹里**。改了其中任何一个，指纹就变，之前基于旧指纹的审批全部失效——必须重新审核。

这是防"审批后偷换配置"的关键：你批准的是这个命令+目录的组合，不是笼统的"这个 connector"。

**先预测，再核对**：

| 情形 | 结果 |
| --- | --- |
| 新注册 connector | 默认 registered（未启用），admit 拒绝 |
| 启用 + 工具在白名单 + scope 够 | admit 通过 |
| 改启动命令 | 指纹变，旧审批失效 |
| 撤销 | 状态 disabled，且永久禁（不能重新启用） |

**失败样例：五个拒绝码各来一次**：

| 输入 | 返回的 reason | 对应检查 |
| --- | --- | --- |
| 状态 disabled 的 connector | `connector_disabled` | ① |
| 审核时指纹 A，调用带指纹 B | `config_digest_mismatch` | ② |
| 调 `other.tool` 但 connector 是 `github` | `namespace_mismatch` | ③ |
| `github.read_file` 不在 allowed_tools | `tool_not_allowed` | ④ |
| required_scope=write 但调用方只有 read | `scope_insufficient` | ⑤ |

**常见错误**：

1. 以为"注册了就能用"——register 出来是 registered（未启用），必须显式启用，admit 才放行。
2. 改了启动命令但忘了重新审核——指纹里含 launch_command 和 launch_cwd，一改全失效，旧审批不再认。
3. 以为 admit 会去连 server 验证——它纯判定、零 I/O；连不连得上是执行层（第 52 课）的事。
4. 把 `manage` 当普通 scope——它是通配，持有者跳过 required_scope 检查，权限最高，发放要谨慎。
5. 混淆"撤销"和"禁用"——撤销是永久的（revoked 标记不能翻回），禁用可以再启用；状态语义不同。

## 第 4 块：admit 是纯判定

`mcp_connectors.py` 的文档字符串说得很清楚：

> answers one question deterministically: given a trusted caller scope and the exact reviewed digest, is a fully-qualified tool name admitted? Execution lives elsewhere.

`admit()` 只判定，不执行、不联网、不加载第三方代码。这符合本项目的设计边界："不得把任意第三方代码加载进 daemon"。真正执行在 `mcp_execution.py`（第 52 课），且受沙箱约束。

**代码走读：`admit()` 的五个拒绝码**。这个函数短小但把默认拒绝写得极清楚：

```python
def admit(record, *, qualified_name, caller_scopes, config_digest_supplied=None) -> tuple[bool, str]:
    """Deterministic default-deny admission. No I/O, no side effects."""
    if record.state != "enabled" or record.revoked:
        return False, "connector_disabled"          # ① 未启用/已撤销
    if config_digest_supplied is not None and config_digest_supplied != record.config_digest:
        return False, "config_digest_mismatch"      # ② 指纹不符
    prefix = f"{record.namespace}."
    if not qualified_name.startswith(prefix):
        return False, "namespace_mismatch"          # ③ 命名空间不符
    short_name = qualified_name[len(prefix):]
    if short_name not in record.allowed_tools:
        return False, "tool_not_allowed"            # ④ 工具不在白名单
    scopes = set(caller_scopes)
    if "manage" not in scopes and record.required_scope not in scopes:
        return False, "scope_insufficient"          # ⑤ scope 不够
    return True, "admitted"
```

五个拒绝码对应五道检查，顺序固定、无 I/O、无副作用——给定同样的输入永远得到同样的判定（docstring 的 "deterministic" 就是这个意思）。注意第⑤道的 `manage` 通配：持有 `manage` scope 的调用方跳过 required_scope 检查，和 MCP server 的鉴权逻辑一致。返回 `(bool, reason)` 而不只是 bool，是为了让调用方知道**为什么拒**——排查时不用猜。

<details>
<summary>一张图（准入的五道检查）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: MCP 连接器 admit 的五道检查
    accDescr: 全限定工具名先查 namespace 对应的 connector 是否存在、再查是否启用且未撤销、再查工具名是否在 allowed_tools、再核对调用方 scope 与 required_scope，最后核对配置指纹与审核时一致，五道全过才准入。
    T["namespace.tool 全限定名"] --> E{"connector 存在？"}
    E -->|否| D["deny"]
    E -->|是| S{"enabled 且未撤销？"}
    S -->|否| D
    S -->|是| TL{"工具在 allowed_tools？"}
    TL -->|否| D
    TL -->|是| SC{"scope 够？"}
    SC -->|否| D
    SC -->|是| DG{"配置指纹匹配？"}
    DG -->|否| D
    DG -->|是| OK["admit"]
```

**文字版**：存在、启用、工具白名单、scope、指纹五道检查，缺一 deny——默认拒绝，不因为"名字对"就放行。

</details>

## 第 5 块：只改一个变量

**只改的变量**：connector 状态从 registered 改成 enabled。

| 状态 | admit |
| --- | --- |
| disabled | deny |
| enabled | 继续检查 scope/指纹/白名单 |

## 第 6 块：设计边界

- 准入逻辑是源码事实，可测；

## 本课结论的依据

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码事实 | 默认禁用、命名空间、指纹、admit 纯判定 | `mcp_connectors.py` |
| 可复跑结果 | 默认 deny、撤销拒绝 | 测试 |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('connector', {
  'default': 'disabled',
  'namespace': 'unique + qualified name',
  'digest_includes': ['launch_command','launch_cwd','scope'],
  'admit_is_pure': True,
  'revoked_permanent': True
})
print('已写入 state/connector.json')
"
```

下一课 [52 容器内的 MCP 工具调用](52-容器内的MCP工具调用.md) 会看准入通过后，工具怎样在 AppContainer 内用 stdio JSON-RPC 调用，错误怎样可判定。

## 下一步

第 52 课拆 `mcp_client.py` 与 `mcp_execution.py`：stdio JSON-RPC 握手、text-only 边界、超时/协议错/执行失败的错误码。
