# 37 · Worker 租约与 fencing：两个 Worker 抢同一任务怎么办

第 36 课你保证了"同样的请求不会建两个任务"。这一课解决另一个真实故障：**Worker 领了任务，卡住了，被判定死亡，另一个 Worker 接手做完了——这时第一个 Worker 又醒了，拿着旧结果来写。系统应该听谁的？**

阅读约 40 分钟，动手约 45 分钟。 [上一课：36 幂等同键返回同任务](36-幂等同键返回同任务.md) · 下一课：38 SSE 事件流与持久 seq

**对应源码**：`backend/app/runtime/store.py::{claim_next,event,interrupt,live_claim}`、`backend/app/runtime/worker.py::keep_lease`、`backend/app/models/run.py`。
**前置**：第 36 课的 `state/idempotency.json`。
**前置**：第 36 课的 `state/idempotency.json`。开课时先接上它：`python3 -c "import sys; sys.path.insert(0, 'examples/tutorials'); from course.state import read; print(read('idempotency'))"`。

**本篇产出**：`state/lease.json`——租约代次与 fencing 拒绝的对照。

---

## 先看最终效果：学完你能做出什么

学完这一课，你用一个**假时钟**（不真的 sleep）模拟出这段过程：

```text
t=0    Worker A 领取 Run，generation=1，租约有效
t=30   推进时钟到租约过期，A 被标记中断
t=31   Worker B 领取同一个 Run，generation=2
t=32   A 醒来，持 generation=1 写回  → 拒绝
t=33   B 持 generation=2 写回        → 接受，结果保留
```

关键不是让 A"消失"，而是让系统能分辨"这是旧代次的写入"并拒绝它。这就是 fencing。

## 上一课留下的问题

第 36 课的幂等保证了"同一个请求键只建一个任务"。但任务建好后，由一个 Worker 执行。如果 Worker 卡住：

- 不做租约：任务永远卡在 running，没人救。
- 做租约但没 fencing：B 接手做完后，A 醒来又把旧结果写回去，覆盖 B 的正确结果。

先看三个容易混的概念：

| 概念 | 是什么 | 解决什么 |
| --- | --- | --- |
| 任务意图 | "要分析这份 JD" | 同一个任务，谁来做都一样 |
| 租约有效期 | 一段时间内你有权做 | 卡死的任务能被别人接管 |
| fencing（围栏） | 新旧代次的写入边界 | A 的旧结果不能覆盖 B 的新结果 |

**意图相同，不代表两次执行可以都写。** 这是这一课的核心。

## 第一层：理解租约 + fencing 的配合

用一个生活类比：你借了一本书（领了租约），图书管理员给你一个借阅号（generation）。你借太久没还，管理员把书借给别人，并给了新借阅号。你后来拿旧借阅号来还书——管理员一看号码过期，拒绝。

对应到代码：

- **租约**：`lease_until` 时间戳，过期前只有持租约的 Worker 能续租/写。
- **generation / fencing_token**：每次接管递增的整数。写回时带上它，服务端比对当前值，不一致就拒绝。

看生产源码里的代次（`backend/app/runtime/store.py`）：

```python
# 领取时递增 fencing_token（claim_next，第 315 行起）
run.status = "running"
run.fencing_token += 1
run.lease_owner = owner
run.lease_until = now_seconds() + settings.run_lease_seconds

# 写事件时把代次记进事件（event，第 129 行起）
session.add(RunEvent(
    run_id=run.id, ..., seq=seq,
    generation=run.fencing_token,   # 事件打上当前代次标记
    event_type=kind, data=data,
))

# 中断时再递增，让旧代次失效（interrupt，第 373 行）
run.fencing_token += 1
```

注意源码里 fencing 靠的是**数据库层的条件更新**，不是应用层一句 `if token != current: return`。真正挡住旧执行的是 `store.py::live_claim`（第 385 行）——它把一个执行者的代次、owner、租约是否过期拼成 `WHERE` 条件：

```python
def live_claim(claim):
    return (
        AgentRun.id == claim.run_id,
        AgentRun.status == "running",
        AgentRun.lease_owner == claim.owner,
        AgentRun.fencing_token == claim.token,   # 代次不符就匹配不到
        AgentRun.lease_until > now_seconds(),
    )
```

`heartbeat`（续租）和 `lock_claim`（结算前锁定）都用 `UPDATE ... WHERE *live_claim(claim)`。为什么不在应用层判断？因为两个 Worker 可能同时写，应用层的 `if` 有竞态——两个进程都读到"我是最新的"，都写进去。数据库的条件更新在同一个语句里完成"检查 + 写入"，保证只有一个成功。

> 别混：`check_write_scope` 也存在，但它管的是**资源作用域是否过期**（抛 `StaleInput`），用在画像、报告等写操作上；Worker 租约这层的 fencing 是 `fencing_token` + `live_claim`。两者都是"过期写回要拒绝"，但作用在不同对象上。

## 第二层：用假时钟写可观察的接管实验

真实并发需要 sleep 等待超时，慢且不稳定。教学用**假时钟**：把"现在"做成一个变量，想推进就推进。

新建 `my-practice/lease_practice.py`：

```python
class FakeClock:
    def __init__(self):
        self.now = 0

    def advance(self, seconds):
        self.now += seconds

class Lease:
    def __init__(self, clock, owner, generation, ttl=10):
        self.clock = clock
        self.owner = owner
        self.generation = generation
        self.lease_until = clock.now + ttl

    def is_expired(self):
        return self.clock.now >= self.lease_until

    def renew(self):
        self.lease_until = self.clock.now + 10
```

逐行解释：

- `FakeClock.now` 是整数，不依赖真实时间。`advance(30)` 一下跳过 30 秒——测试瞬间完成，可重复。
- `Lease.is_expired()` 用 `>=` 判断：到期那一刻就算过期。边界要测。
- `renew()` 把到期时间重置为"现在 + ttl"。只有持租约者能续租。

### 第 1 步：写"按代次比较才能落地"的写入函数

```python
def write_result(run, owner_generation, value, log):
    if owner_generation != run["generation"]:        # ① fencing 检查
        log.append(f"拒绝：持有 {owner_generation}，当前 {run['generation']}")
        return False
    run["result"] = value                            # ② 才允许写
    log.append(f"接受：generation={owner_generation}, result={value}")
    return True
```

**① 为什么必须先比较**：这是围栏。旧代次的写入在这里被挡住，不能碰 `run["result"]`。
**② 为什么写在检查之后**：顺序反了就会先覆盖再发现错误，无法回滚。

### 第 2 步：把整个接管过程跑出来

```python
clock = FakeClock()
run = {"generation": 1, "result": None}
log = []

lease_a = Lease(clock, "A", generation=1, ttl=10)
assert write_result(run, 1, "A的部分结果", log)       # A 正常写，接受

clock.advance(11)                                     # 推进到 A 租约过期
assert lease_a.is_expired()

run["generation"] = 2                                 # B 接管，代次递增
lease_b = Lease(clock, "B", generation=2, ttl=10)
assert write_result(run, 1, "A的迟到结果", log) is False  # A 醒来写 → 拒绝
assert write_result(run, 2, "B的最终结果", log) is True   # B 写 → 接受

assert run["result"] == "B的最终结果"                  # 最终结果是 B 的
print("\n".join(log))
```

预期输出：

```text
接受：generation=1, result=A的部分结果
拒绝：持有 1，当前 2
接受：generation=2, result=B的最终结果
```

最后那条断言是全课重点：**A 的迟到写入没有覆盖 B 的结果**。

## 第三层：故意制造三个失败

1. **删掉 fencing 检查**（注释掉第①行）：A 的迟到写入会覆盖 B 的结果。跑测试看到 `run["result"] == "A的迟到结果"`——这就是没有围栏的灾难。补回检查。
2. **把 `is_expired` 的 `>=` 改成 `>`**：在恰好到期那一刻（t=10），A 还没算过期，还能续租。写一个 t=10 的边界测试抓住它。
3. **让 B 用 A 的 generation 写**：`write_result(run, 1, ...)` 在 B 接管后应该被拒。确认代次是"绑定的"，不是"谁都能用"。

这三个实验分别对应：围栏存在、过期边界、代次不可伪造。

## 第四层：回到生产源码

生产里 fencing 不是应用层 if，而是数据库条件更新。看 `store.py::event`（第 129 行起）——每个事件都带 `generation=run.fencing_token`：

```python
session.add(RunEvent(
    run_id=run.id, ..., seq=seq,
    generation=run.fencing_token,   # 事件打上当前代次标记
    event_type=kind, data=data,
))
```

而 `interrupt`（第 373 行）会递增 token、`end`（第 229 行起）在终态时清掉租约，确保旧代次的执行写不进来。真正拦截旧写回的是 `live_claim` 里的 `fencing_token == claim.token`：

```python
# heartbeat 续租：只有代次、owner、租约都匹配的行才更新成功
update(AgentRun).where(*live_claim(claim)).values(lease_until=...)
```

**为什么要数据库层做**：两个 Worker 同时写时，应用层的 `if` 有竞态窗口（都读到"我是最新"）。数据库用行锁 + 条件更新（`UPDATE ... WHERE fencing_token = current AND ...`）保证只有一个成功。教学版用单线程模拟逻辑，生产版靠数据库保证原子性——**逻辑相同，保证强度不同**。

还有一个兜底：DB 约束 `ck_running_has_lease` 保证 running 状态必须有租约。两层保护：

| 保护 | 防什么 |
| --- | --- |
| 租约 + 续租 | 正常任务不被误抢 |
| 租约过期 + 接管 | 卡死任务能被救活 |
| fencing token | 旧执行不能写回 |
| DB 约束 | 不允许无租约的 running |

## 独立挑战：事件游标（接第 38 课）

第 38 课讲 SSE 断线重连，需要一个"游标"告诉客户端"你看到哪了"。请给上面的实验加一个 `seen_seq`：

1. 每次写事件时给它一个递增的 seq。
2. 客户端重连时带上 `seen_seq`，系统只返回 seq 更大的新事件。
3. 测试"读取历史但不重复显示已见事件"。

用合成事件列表测试，不碰真实数据库。这个练习把 fencing 的"代次"和 SSE 的"游标"接起来——两者都是"用序号标记进度"。

## 本课结论的依据

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 可复跑结果 | 假时钟模拟的接管全过程；旧代次写被拒；三个失败实验按预期 | 你的断言 |
| 源码事实 | `generation`/`fencing_token` 递增、事件带 generation、写回校验、DB 约束 | `store.py`、`run.py` 源码 |

**不要用玩具示例声称生产的多机一致性已经验证**。教学版让你理解 fencing 的逻辑，生产版的正确性靠数据库事务保证，那需要真实并发测试。

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('lease', {
  'concepts': ['lease','renew','expiry','generation','fencing'],
  'key_rule': 'write only if owner_generation == current_generation',
  'rejected': 'stale generation write (A after B took over)',
  'production': 'DB conditional update + ck_running_has_lease constraint',
  'boundary': 'expired when now >= lease_until'
})
print('已写入 state/lease.json')
"
```

下一课 [38 SSE 事件流与持久 seq](38-SSE事件流与持久seq.md) 会用 `UPDATE ... RETURNING` 讲事件序号怎么在并发下依然连续——今天你写的事件游标会派上用场。
