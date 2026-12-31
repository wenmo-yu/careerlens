# 41 · capability 五元组与里程碑 M5：把一次执行锁死

第六编最后一课先看 capability——一个 HMAC 令牌怎样把一次执行限定在"指定用户、会话、Run、尝试、代次"里，然后验收 M5。 [上一课：40 三阶段结算](40-三阶段结算ACK不算成功.md) · 下一课：42 模型网关与流式 SSE（第七编开始）

**对应版本**：按当前 `backend/app/runtime/agent/capability.py` 与 `backend/app/api/routes/agent_internal.py` 核对。
**对应源码**：`backend/app/runtime/agent/capability.py::issue::verify`、`backend/app/api/routes/agent_internal.py::_capability`。
**前置**：第 40 课的 `state/settlement.json`。
**本篇产出**：`state/capability.json` + 勾选 M5。
**概念回链**：五元组是 C14「长任务为什么需要 Run」里"一次执行"概念的代码落地——符号本身只是身份，代次与尝试才隔离了旧执行。

> **零基础提示**：capability 就是一个"加签名的工牌"。工牌上写着你是谁、在哪个会话、跑哪次任务；签名让你改不了上面的字；过期时间让工牌有时效。网关每次都重新验工牌，不信 CLI 自己报的身份。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
s = read('settlement')
print('接上第 40 课：业务事实 =', s['truth'])
"
```

## 第 1 块：五元组是什么

`capability.py` 的 dataclass：

```python
class Capability:
    user_id: str
    session_id: str
    run_id: str
    attempt: int
    runtime_generation: int
    fencing_token: int
    expires_at: int
```

scheduler 绑定会话与代次后签发令牌。六个字段把一次执行锁死在：

| 字段 | 锁住什么 |
| --- | --- |
| `user_id` | 只能操作这个用户的数据 |
| `session_id` | 只能在这个会话里 |
| `run_id` | 只能对应这一次 Run |
| `attempt` | 只能是第几次尝试（重试后旧的失效） |
| `runtime_generation` | 只能是当前代次（换代后旧的失效） |
| `fencing_token` | 只能是当前 Worker 代次（旧租约写回被数据库条件更新挡住） |

`expires_at` 加时间上限。

**代码走读：令牌里实际装的是什么**。`issue()` 把六个字段压成短键名再签名，不是直接塞 dataclass：

```python
def issue(*, user_id, session_id, run_id, attempt, runtime_generation, fencing_token, ttl_seconds=None):
    ttl = ttl_seconds or get_settings().agent_capability_ttl_seconds
    payload = {
        "v": VERSION,        # 令牌格式版本
        "sub": user_id,      # subject：用户
        "sid": session_id,   # 会话
        "rid": run_id,       # Run
        "att": attempt,      # 第几次尝试
        "gen": runtime_generation,  # 运行时代次
        "fence": fencing_token,     # Worker 租约代次
        "exp": int(time.time()) + ttl,  # 过期时间戳
    }
    body = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    signature = hmac.new(_secret(), body, hashlib.sha256).digest()
    return f"{_encode(body)}.{_encode(signature)}"
```

三个细节值得留意：

- `sort_keys=True` + `separators=(",", ":")` 让 JSON 序列化**确定化**——同样的字段永远得到同样的字节串，签名才稳定。若序列化顺序不定，验签会随机失败。
- 令牌是 `body.signature` 两段 base64url 拼成，密钥来自 `auth_token_pepper|agent-capability|v{VERSION}` 再 SHA256——和站点登录 token 用了不同的派生材料，互不串味。
- TTL 默认取 `agent_capability_ttl_seconds` 配置，调用方可传 `ttl_seconds` 覆盖。

## 第 2 块：HMAC 签发与校验

密钥来自配置：

```python
material = f"{settings.auth_token_pepper}|agent-capability|v{VERSION}"
return hashlib.sha256(material.encode()).digest()
```

令牌用 HMAC 签发，客户端改不了内容——改一个字节，签名就不匹配。网关的 `_capability` 校验时：

1. 验签；
2. 查 Run，核对 `user_id` / `session_id` / `attempt` / 状态 / `executor_kind`；
3. 用 `undefer(AgentRun.payload)` 显式加载角色快照，做工具收窄（第 43 课）。

**一个真实 bug 的教训**：早期网关代码用 `session.get(AgentRun, ...)`，`payload` 列是 deferred 的，读角色快照时触发 `MissingGreenlet`。修复是用 `undefer()` 显式加载。这个坑说明：deferred 列在异步 context 里访问要小心。

**代码走读：`verify()` 的五道校验**，每一道对应一种拒绝理由：

```python
def verify(token: str) -> Capability:
    body_part, signature_part = token.split(".", 1)   # ① 格式
    expected = hmac.new(_secret(), body, hashlib.sha256).digest()
    if not hmac.compare_digest(signature, expected):  # ② 签名（恒定时间比较）
        raise CapabilityError("Capability signature mismatch")
    payload = json.loads(body)
    if payload.get("v") != VERSION:                   # ③ 版本
        raise CapabilityError("Unsupported capability version")
    if int(payload.get("exp", 0)) <= int(time.time()):  # ④ 过期
        raise CapabilityError("Capability expired")
    return Capability(user_id=str(payload["sub"]), ...)  # ⑤ 必需字段齐全
```

`hmac.compare_digest` 而不是 `==` 是关键——前者是恒定时间比较，防时序侧信道猜签名。网关把 `CapabilityError` 统一转成 HTTP 401——缺头时是「Missing agent capability」，签名或 Run 不匹配时透出具体原因（如签名不匹配）——客户端拿到的是干净的认证失败，不是堆栈。

**网关 `_capability` 的第五道校验**（verify 之后）：查到的 Run 还要满足 `user_id / session_id / executor_kind=="agent" / status=="running" / attempts==claim.attempt` 全部匹配，否则 409「Capability no longer matches an active run」——这才是把五元组"钉"在活 Run 上的一步。令牌本身合法、但 Run 已经结束或换代，照样拒绝。

## 第 3 块：为什么需要 attempt 和 generation

只用 `run_id` 不够吗？不够。考虑两个场景：

1. **重试**：Run 尝试了 2 次，`attempt=1` 的旧执行如果没死透，可能还在调工具。`attempt` 让网关只接受当前 attempt。
2. **换代**：会话重置（`runtime_generation` 递增），旧代次的令牌全失效，即使 run_id 相同。

这两个字段配合第 37 课的 `fencing_token` 和第 40 课的结算语义，构成完整的"旧执行隔离"体系。

**先预测，再核对**：

| 篡改/情形 | 结果 | 依据 |
| --- | --- | --- |
| 改 user_id | 签名失败 | HMAC |
| 用旧 attempt 的令牌 | 409 不匹配 | attempt 校验 |
| 换代后用旧令牌 | 拒绝 | generation 校验 |
| 过期令牌 | 拒绝 | expires_at |

## 第 4 块：角色快照也在 payload 里

第 43 课会讲角色：`run.payload["role"]` 冻结了角色配置与工具白名单。网关从 capability 定位到 Run，读 payload 里的角色快照做工具收窄——模型不能靠改提示词提权，因为白名单是服务端在触发时冻结的。

## 第 5 块：跑一次校验实验

`tests/test_agent_gateway.py` 或 `test_agent_api.py` 有 capability 相关测试。核对：

| 断言 | 证明 |
| --- | --- |
| 正常令牌能调工具 | 基线 |
| 改过的令牌被拒 | HMAC 有效 |
| attempt/generation 不符被拒 | 五元组生效 |

**失败样例：四种被拒的令牌**（自己跑一遍，看错误码对不对）：

| 输入 | 预期 | 实际依据 |
| --- | --- | --- |
| 把令牌 base64 解出来，改 `sub` 为别人，重新编码（签名不变） | 401 signature mismatch | `compare_digest` 失败 |
| 把令牌从中间截断（只剩一段） | 401 Malformed capability | `split(".", 1)` 只拿到一段 |
| 手动把 `exp` 改成过去时间并重新签名（若有密钥） | 401 expired | `exp <= now` |
| 用一个合法令牌，但对应的 Run 已被另一次 attempt 覆盖 | 409 no longer matches | 网关 `run.attempts != claim.attempt` |

注意前三个是 `verify()` 拒的（令牌本身坏），第四个是网关拒的（令牌合法但世界变了）。这个区分很重要:**认证失败是 401，授权/状态失配是 409**——看错误码就知道问题在令牌还是在 Run。

**常见错误**：

1. 把 capability 当长期凭证存前端 localStorage——它是绑一次执行的短令牌，Run 结束就失效，存了也用不了，还可能误导自己。
2. 在 CLI 里根据模型输出重新签发 capability——签发密钥只在服务端，CLI 根本签不了；这也是设计的一部分。
3. 以为 `run_id` 一个字段就能隔离旧执行——重试和换代场景必须靠 `attempt` + `runtime_generation`，第 3 块两个例子就是为什么。
4. 序列化 payload 时忘了 `sort_keys`——字段顺序一变签名就对不上，报 mismatch 却找不到原因。
5. 用 `==` 比签名——功能上能跑，但留了时序侧信道；源码用 `compare_digest` 是有意的。

## 第 6 块：勾选 M5

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write, read
write('capability', {
  'five_tuple': ['user_id','session_id','run_id','attempt','runtime_generation'],
  'hmac': True,
  'expires_at': True,
  'deferred_payload_fix': 'undefer'
})
c = read('checks'); c['M5']['done'] = True; write('checks', c)
print('M5 已勾选')
"
```

M0–M5 完成。你的系统现在既能干活又可靠：可追溯、可重放、抗中断、写只落一次、旧执行隔离。

## 本课结论的依据

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码事实 | 五元组、HMAC、校验流程、undefer 修复 | `capability.py`、`agent_internal.py` |
| 可复跑结果 | 令牌篡改/过期被拒 | pytest 测试 |

## 本篇产物 → 被谁用

`state/capability.json` + M5 勾选完成。第七编「完整产品」会把前面所有能力接进工作台，跑通一次完整分析。

## 下一步

第 42 课 [模型网关与流式 SSE](42-模型网关与流式SSE.md) 开始第七编：模型客户端怎样接、工具分片怎样装配、网关的职责边界在哪。你已经理解了网关最硬的一层——capability 校验；接下来看它的另一层——模型调用与流式输出。
