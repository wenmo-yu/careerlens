# 50 · MCP 服务与 ACP：两个协议各接哪一段

第八编讲受控执行。先分清两个容易混淆的方向：**CareerLens 作为 MCP Server 对外暴露职业库工具**，和 **Agent 作为客户端接入外部 MCP connector**——它们是两件事。这一课看前者：MCP server 暴露什么工具、怎样鉴权，以及它和 ACP 的对照。 [上一课：49 里程碑 M6](49-里程碑M6完整产品演示.md) · 下一课：51 MCP 连接器准入

**对应版本**：按当前 `backend/app/mcp/server.py` 与相关契约核对。
**对应源码**：`backend/app/mcp/server.py::_authorized_principal`、`docs/integrations-and-security.md`、`contracts/` MCP 相关。
**前置**：M6 + 第 42 课网关。
**本篇产出**：`state/protocols.json`——MCP/ACP 对照与两个方向。
**概念回链**：MCP server 是 C09「MCP 与 ACP」概念的生产实现——那课讲协议解决什么问题，这课看 CareerLens 怎样把职业库工具对外暴露并鉴权。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
c = read('checks')
assert c['M6']['done'], '请先完成 M6'
print('接上 M6：功能完整，开始讲受控执行')
"
```

## 第 1 块：两个方向不要混

| 方向 | 谁调用谁 | 代码位置 | 权限边界 |
| --- | --- | --- | --- |
| **CareerLens 作 MCP Server** | 外部 MCP 客户端调职业库工具 | `backend/app/mcp/server.py` | read/write/manage scope 鉴权 |
| **Agent 接入外部 connector** | CareerLens Agent 调外部 MCP server | `runtime/agent/mcp_connectors.py` + `mcp_execution.py` | 默认禁用、命名空间、配置指纹 |

第 51-53 课讲的是第二个方向。这一课看第一个。

**关键事实**：connector 不会自动获得职业库管理权限。外部 MCP server 接入进来，不等于它能调 `manage` 级别的职业库工具。两条路权限隔离。

## 第 2 块：MCP Server 暴露什么

`mcp/server.py` 用 `@mcp.tool()` 注册工具。按当前源码一共 **10 个**，分三组（与 [C09](C09-MCP与ACP.md) 的 MCP 合约一致）：

| 组 | 工具 | 作用 |
| --- | --- | --- |
| 证据 | `list_user_content`、`get_evidence`、`import_text_evidence`、`search_evidence` | 列/读/写/检索证据 |
| 画像与岗位 | `get_user_profile`、`list_job_analyses`、`analyze_job_description` | 读画像、列岗位、分析 JD |
| 报告 | `generate_career_report`、`list_career_reports`、`get_career_report` | 生成/列/读报告 |

（不同工具要求不同 scope：读类要 `read`，导入类要 `write`，生成报告要更高权限。）每个工具第一件事都是：

```python
principal = await _authorized_principal(user_id, "read")
```

**代码走读：`_authorized_principal` 的三道校验**。这是 MCP server 的安全核心：

```python
async def _authorized_principal(user_id: str, required_scope: str) -> Principal:
    token = get_access_token()
    transport = _active_transport or settings.mcp_transport
    if token is None:
        if transport == "stdio" and settings.app_env != "production":
            # 本地 stdio 且非生产：允许用配置 token 或（auth 全禁用时）固定 user
            if settings.mcp_stdio_token: ...
            elif settings.auth_mode == settings.mcp_auth_mode == "disabled":
                if user_id == settings.mcp_stdio_user_id:
                    return Principal(user_id=user_id, scopes=("*",))
        if token is None: raise ToolError("A verified MCP identity is required")
    if token.subject != user_id:              # ① 身份绑定
        raise ToolError("The access token cannot access another user")
    scopes = tuple(token.scopes)
    if required_scope not in scopes and "manage" not in scopes:  # ② scope 校验
        raise ToolError(f"Missing required scope: {required_scope}")
    return Principal(...)
```

三个关键点：

1. **身份绑定**（`token.subject != user_id` 就拒）——工具参数里的 `user_id` 不是权限来源，它必须和已鉴权 token 的 subject 一致。这和第 28 课"身份不来自模型"是同一原则：调用方说"我是 user A"没用，token 说了才算。
2. **scope 校验**——`required_scope` 不在 token scopes 里就拒；`manage` 是万能 scope（第③课的"不自动获得 manage"就是指这个）。
3. **stdio 特殊放行**——本地开发用的 stdio 传输、非生产环境、且 auth 全禁用时，才允许固定 user 免 token；生产环境这条短路不存在。这是"本地可复现、生产严格"的平衡。

鉴权通过后，工具还要查数据库确认资源属于这个用户（`get_evidence` 里的 `item.user_id != user_id` 再挡一次），并写审计记录（`_commit_audit`）。**身份、scope、资源归属、审计**四层都在。

## 第 3 块：MCP 与 ACP 对照

ACP（Agent Communication Protocol）是另一个协议方向，关注 Agent 之间的通信。MCP 关注工具/资源接入。

|  | MCP | ACP |
| --- | --- | --- |
| 解决什么 | Agent 怎么调用外部工具/资源 | Agent 之间怎么通信 |
| 本项目定位 | 职业库工具对外暴露 + connector 受控接入 | 对照参考，非主路径 |
| 借鉴边界 | 只借鉴协议思想，不照搬实现 | 同上 |

教程要讲清"两个协议各接哪一段"，避免读者以为它们能互换。

**先预测，再核对**：

| 说法 | 对不对 |
| --- | --- |
| MCP server 是 Agent 用的 | 看方向，CareerLens 自己也有对外 server |
| 接了 connector 就能管职业库 | 错，权限不自动获得 |
| ACP 是 MCP 的替代品 | 错，解决不同问题 |

## 第 4 块：跑一次 MCP 工具

用项目自带的 MCP 客户端脚本或 Swagger，调 `get_user_profile`：

| 断言 | 为什么 |
| --- | --- |
| 无鉴权被拒 | scope 校验 |
| 传别人的 user_id 被拒 | 身份绑定 |
| 有 scope 能读到自己的 | 基线 |

**失败样例：四个 MCP 鉴权边界**：

| 输入 | 预期 | 依据 |
| --- | --- | --- |
| 无 token 调 `get_evidence` | `ToolError: A verified MCP identity is required` | token 为 None 且非 stdio 放行 |
| token subject=user A，参数 user_id=user B | `cannot access another user` | 身份绑定 |
| token 只有 `read` scope，调 `import_text_evidence` | `Missing required scope: write` | scope 校验 |
| 鉴权通过但 evidence_id 属于别人 | `Evidence not found for this user` | 资源归属二次校验 |

第4行值得注意：**鉴权通过不等于能读到**──token 合法、scope 够，但资源 ID 是别人的，仍要拒。这是"身份→权限→资源归属"三层校验的最后一层。

**常见错误**：

1. 混淆两个方向——"CareerLens 作 MCP Server"（对外暴露职业库）和"Agent 接入外部 connector"（调别人的工具）是两码事，权限隔离。
2. 以为接了外部 connector 就自动获得 `manage` 权限——不会，两条路权限完全隔离。
3. 把工具参数里的 `user_id` 当权限来源——它只是"要访问谁"的声明，必须和 token subject 一致才算数。
4. 以为 ACP 是 MCP 的替代品——MCP 管工具/资源接入，ACP 管 Agent 间通信，解决不同问题。
5. 把 stdio 免 token 当生产可用——那只在本地、非生产、auth 全禁用时才放行，生产没有这条短路。

## 第 5 块：诚实边界

- MCP server 的工具与鉴权是源码事实；
- 真实外部 MCP 客户端的兼容性、真实网络行为，本课没测；
- 这是"职业库工具对外暴露"方向，不是"Agent 受控接入外部工具"（下一课）。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码事实 | MCP 工具清单、鉴权、权限隔离 | `mcp/server.py` |
| 契约事实 | MCP/ACP 定位 | `docs/integrations-and-security.md` |
| 未验证 | 真实外部客户端、真实网络 | 未验证 |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('protocols', {
  'two_directions': ['careerlens_as_mcp_server','agent_as_connector_client'],
  'no_auto_manage': True,
  'mcp_vs_acp': 'tools vs agent-communication'
})
print('已写入 state/protocols.json')
"
```

下一课 [51 MCP 连接器准入](51-MCP连接器准入.md) 会看 Agent 接入外部工具的第一道门：默认禁用、命名空间、配置指纹、默认 deny。

## 下一步

第 51 课拆 `mcp_connectors.py::admit`：注册默认禁用、config_digest 固定配置、scope 门槛、撤销永久禁用。
