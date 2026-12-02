# 54 · 里程碑 M7 + daemon 与托盘：谁管窗口，谁管进程

第八编最后一课先看进程边界：Tauri Host 管窗口、daemon 管进程监督、Agent CLI 每会话独立——关掉窗口为什么不中断 Run。然后验收 M7。 [上一课：53 AppContainer 沙箱](53-AppContainer沙箱与攻击矩阵.md) · 下一课：55 做一个别人能复跑的练习（第九编开始）

**对应版本**：按当前 `backend/app/runtime/daemon/` 与 `contracts/daemon-control-v1.json` 核对。
**对应源码**：`backend/app/runtime/daemon/__main__::control_ipc::supervisor::contract`、`contracts/daemon-control-v1.json`、`desktop/src-tauri/`。
**前置**：第 53 课的 `state/sandbox.json`。
**本篇产出**：`state/daemon.json` + 勾选 M7。
**概念回链**：进程边界是 C18「桌面版与 daemon」的核心概念——那课讲"为什么要分进程"，这课看 M7 怎样验收这个边界。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
s = read('sandbox')
print('接上第 53 课：OS 隔离 =', s['mechanism'])
"
```

## 第 1 块：三个进程边界

V4 的进程边界按状态权威划分：

| 进程 | 管什么 | 不管什么 |
| --- | --- | --- |
| Tauri Host | 窗口、托盘、原生文件对话框 | 不生成回答、不监督长期进程 |
| 用户级 daemon | 进程监督、调度、心跳 | 不生成回答、不直连业务库 |
| Agent CLI | 每会话独立的执行循环 | 不直连业务库（走网关） |
| FastAPI + 业务库 | Run/会话/事件/审批/证据唯一事实 | — |

**关键**：daemon **不生成回答**，CLI **不直连业务库**。回答由 CLI 经网关调模型产生，事实由 FastAPI 事务写入。这样职责清晰，不会出现"谁都能改事实"的混乱。

## 第 2 块：daemon 控制协议

`contracts/daemon-control-v1.json` 定义五条命令：

| 命令 | 作用 |
| --- | --- |
| `hello` | 握手、版本协商 |
| `ping` | 存活检查 |
| `status` | 查询监督状态 |
| `restart` | 重启被监督进程 |
| `stop` | 停止 |

`daemon/` 下的模块分工：`__main__.py`（入口）、`control_ipc.py`（控制通道）、`lifecycle.py`（进程生命周期）、`supervisor.py`（监督）、`contract.py`（协议）。

**代码走读：控制协议的安全设计**。契约不只列命令，还规定了传输与鉴权，这些细节最能说明"daemon 不是随便能控制的"：

| 契约字段 | 值 | 意味着什么 |
| --- | --- | --- |
| `transport.kind` | `windows_named_pipe` | 用 Windows 命名管道，不走 TCP 端口 |
| `transport.name_pattern` | `\\.\pipe\careerlens-daemon-<instance>` | 每个实例一个管道名 |
| `transport.framing` | 每行一条 UTF-8 JSON 请求/响应 | 行协议，简单可预测 |
| `transport.max_message_bytes` | `65536` | 单条消息上限，防超大消息 |
| `transport.acl.sddl` | `D:P(A;;GA;;;SY)(A;;GA;;;BA)(A;;GA;;;<current_user_sid>)` | **只给 SYSTEM、Administrators、当前用户** |
| `transport.acl.rule` | 不得给 Everyone / ANONYMOUS | 明确禁止泛授权 |
| `transport.acl.verification` | 客户端不带令牌，身份由管道 DACL + 进程所有者决定 | 鉴权在 OS 层，不靠应用层 token |

**握手是强制的**：`handshake.rule` 写明"任何客户端必须先发 `hello`，再发其它命令；未握手的连接只能收到 `not_ready`"。`hello` 请求带 `protocol`（整数，必须是 1）、`client`（1–64 字符）、`client_version`；响应返回 `ok/protocol/daemon_version/pid/instance_id/started_at/roles`（roles 是 `api/worker/scheduler` 三种）。协议版本不匹配返回 `protocol_mismatch` + `supported: [1]`。

这套设计的两个关键点：

1. **鉴权靠 OS 管道 ACL，不靠应用 token**——和 capability（Agent 内部工牌）是不同层次的安全机制。daemon 控制通道是本机进程间通信，用 OS 的进程身份就够了。
2. **M1/M2 的位置参数写法仅作兼容读取**——契约明确"新客户端禁止使用"，说明协议演进时保留了旧格式读取但引导迁移。这是协议版本化的实践。

**为什么有独立 daemon**：Tauri Host（前端壳）会随窗口关闭而退出，但 Run 不能因此中断。daemon 是用户级常驻进程，窗口关了它还在，继续监督 CLI 与 worker。重开窗口，`status` 能查到进行中的 Run。

## 第 3 块：关窗不中断 Run 的完整链路

1. 工作台提交 turn → FastAPI 写 Run（事实在库）；
2. daemon 调度 CLI 进程执行，监督其生命周期；
3. 用户关窗 → Tauri Host 退出，daemon 继续；
4. CLI 经网关调模型/工具，事件写业务库；
5. 重开窗口 → 从业务库读回状态，SSE 续看。

**先预测，再核对**：

| 情形 | 预期 |
| --- | --- |
| 关窗时 Run 在跑 | 继续，daemon 监督 |
| 重启 daemon | Run 状态从业务库恢复 |
| daemon 停了 | 新 turn 被拒（心跳不健康） |

**M7 逐项验收标准**（勾 M7 前逐条对照）：

| 验收项 | 可判定标准 | 依据 |
| --- | --- | --- |
| 进程边界 | daemon 不生成回答、CLI 不直连库 | 源码职责划分 |
| 控制协议 | 五条命令、先 hello 后其它 | `daemon-control-v1.json` |
| 通道鉴权 | 管道 ACL 只给 SYSTEM/Admin/当前用户 | `transport.acl.sddl` |
| 关窗不中断 | 窗口退出后 daemon 继续监督 Run | 进程结构 |
| 优雅降级 | daemon 停时新 turn 被拒非挂起 | 心跳门禁（第 48 课） |
| 诚实标注 | OS 睡眠唤醒、安装升级标为未验证 | 教程边界声明 |

**失败样例：四个 daemon 边界**：

| 输入 | 预期 | 依据 |
| --- | --- | --- |
| 未发 hello 直接发 status | `not_ready` | `handshake.rule` |
| 客户端协议版本=2 | `protocol_mismatch`，supported=[1] | 握手校验 |
| 非当前用户连管道 | 连接被拒 | 管道 DACL |
| 消息超过 65536 字节 | 被拒/截断 | `max_message_bytes` |

**常见错误**：

1. 以为 daemon 会生成回答——它只监督进程；回答由 CLI 经网关调模型产生。
2. 以为 CLI 直连业务库——它经 FastAPI 网关，事实由服务端事务写入（第 42 课）。
3. 把 capability 和管道 ACL 混了——前者是 Agent 内部工牌，后者是本机进程间鉴权，层次不同。
4. 跳过 hello 直接发命令——握手强制，未握手只收到 `not_ready`。
5. 把"有 daemon 代码"说成"真机自启/托盘已验收"——项目按决定不做真实 OS 睡眠唤醒验收，安装升级也未发布。

## 第 4 块：开机自启与托盘

桌面应用提供开机自启与托盘图标（ Windows 注册表 Run 项等，实现见 daemon/windows_tasks.py 与 tauri 配置）。托盘让 daemon 在"无窗口"状态下仍可被用户看到与控制。

**诚实边界**：项目按用户决定**不做真实 OS 睡眠/唤醒验收**，Windows 安装/签名/升级的完整产品也未发布（只做源码版与未签名预览）。教程要如实标注，不把"有代码"说成"已真机验收"。

<details>
<summary>一张图（进程边界与事实归属）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: 桌面宿主、daemon、CLI 与业务库的边界
    accDescr: Tauri Host 管窗口随开关，用户级 daemon 常驻监督进程，CLI 每会话独立经网关调模型不直连库，FastAPI 与业务库是 Run 与事件的唯一事实源。
    T["Tauri Host<br/>窗口 + 托盘"] -->|"控制命令"| D["daemon<br/>监督 + 调度"]
    D --> C["CLI 进程<br/>每会话独立"]
    C -->|"capability"| G["FastAPI 网关"]
    G --> DB[("业务库<br/>唯一事实")]
    D -->|"status"| DB
    T -. "关窗退出" .-> X["daemon 继续"]
    DB -. "重开读回" .-> T
```

**文字版**：窗口可关、daemon 常驻、CLI 独立、事实在库——四者的边界让"关窗不丢 Run"成为结构保证，而非偶然。

</details>

## 第 5 块：勾选 M7

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write, read
write('daemon', {
  'commands': ['hello','ping','status','restart','stop'],
  'daemon_not_answer': True,
  'cli_not_direct_db': True,
  'close_window_keeps_run': True,
  'os_wake_not_verified': True
})
c = read('checks'); c['M7']['done'] = True; write('checks', c)
print('M7 已勾选')
"
```

M0–M7 完成。你的系统功能完整、可靠、受控。第九编是最后一块：让别人能复跑你的项目，并能讲清楚。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 契约事实 | 五条 daemon 命令 | `daemon-control-v1.json` |
| 源码事实 | 进程边界、关窗不中断 | `daemon/`、`tauri.conf.json` |
| 未验证 | 真机自启/托盘、OS 唤醒、安装升级 | 未验证 |

## 本篇产物 → 被谁用

`state/daemon.json` + M7 勾选完成。第九编「作品与结课」会把整个 my-careerlens 变成别人能复跑的练习，并写出你能讲 5 分钟的讲解稿。

## 下一步

第 55 课 [做一个别人能复跑的练习](55-做一个别人能复跑的练习.md) 会讲怎样把你的项目整理成别人照着说明就能跑通的练习包——包括固定输入、预期输出、失败对照。从这一课起进入最后一编「作品与结课」：前面造的东西，现在要能被别人复跑、被你讲清。
