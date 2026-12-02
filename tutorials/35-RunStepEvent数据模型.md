# 35 · Run / Step / Event 数据模型：一次执行怎样被追踪

第 34 课知道 Run 是业务事实。这一课看一次执行怎样被拆成可追踪的单元：Run 是整体，Step 是阶段，Event 是过程事件。重点是 `event_seq`——它为什么必须是持久的，以及前端怎样用它断点续看。 [上一课：34 为什么需要 Run](34-为什么需要Run长任务不可靠.md) · 下一课：36 幂等

**对应版本**：按当前 `backend/app/models/run.py` 核对。
**对应源码**：`backend/app/models/run.py`、`backend/app/runtime/store.py::event`、`backend/app/api/routes/runs.py`。
**前置**：第 34 课的 `state/run_basics.json`。
**本篇产出**：`state/run_model.json`——三层关系与关键字段。

> **概念回链**：`event_seq` 是第 02 课 SSE 持久序号、第 31 课"并发要等原子递增才安全"的落点；`fencing_token` 在第 37 课展开，"generation" 字段就是它写进事件里的痕迹。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
r = read('run_basics')
print('接上第 34 课：提交原子三件事 =', r['submit_atomically'])
"
```

## 第 1 块：三层关系

| 层 | 回答什么 | 关键字段 |
| --- | --- | --- |
| Run | 这次执行整体状态如何 | `status`、`fencing_token`、`attempts`、`event_seq` |
| Step | 执行到哪个阶段 | 步骤名、开始/结束、结果 |
| Event | 过程中发生了什么 | `seq`、`type`、`payload` |

Run 上的 `event_seq`（第 50 行）是事件计数器。每写一条事件就递增，保证序号连续、持久。

**为什么三层都要**：只看 Run 状态，你不知道卡在哪一步；只看 Event，你没有整体结论；Step 填补中间。三者一起构成可诊断的执行记录。

## 第 2 块：event_seq 为什么必须持久

第 02 课讲过 SSE 用持久序号。现在看它在数据层的实现：

- 事件写进 `run_events` 表，每条带 `seq`；
- Run 上的 `event_seq` 记录当前最大序号；
- 前端订阅时带 `Last-Event-ID`（上次看到的 seq），服务端从那之后推。

**如果序号只在内存里**：进程重启就归零，前端重连时不知道从哪续，要么从头重放、要么漏事件。持久 seq 让"续看"可靠。

### 代码走读：seq 不能靠 Python 自增，要让数据库分配

这是第 31 课埋下的伏笔——"并发要等事件序号改成 SQL 原子递增才安全"。看 `store.py::event` 的真实实现和它的注释：

```python
# backend/app/runtime/store.py::event（当前源码）
"""Append an event with a database-assigned, race-free sequence number.

HY4-E: the old ``run.event_seq += 1`` happened in Python on an ORM object.
With parallel specialists each progress callback opens its own transaction,
so two callbacks could read the same seq and write duplicate RunEvent rows.
``UPDATE ... RETURNING`` makes the database assign the next number inside a
row lock, so concurrent writers always get distinct, consecutive values.
"""
seq = await session.scalar(
    update(AgentRun)
    .where(AgentRun.id == run.id)
    .values(event_seq=AgentRun.event_seq + 1)   # 数据库端 +1
    .returning(AgentRun.event_seq)              # 返回新值
)
if seq is None:
    raise RunConflict("Run no longer exists")
run.event_seq = seq
session.add(RunEvent(
    run_id=run.id, user_id=run.user_id, seq=seq,
    generation=run.fencing_token,              # ← 写入当前 fencing 令牌
    event_type=kind, data=data,
))
```

**旧做法为什么错**：`run.event_seq += 1` 是 Python 里对 ORM 对象自增。当第 31 课的并行专才各自开事务写事件时，两个回调可能**读到同一个 seq**，写出两条相同序号的 `RunEvent`——前端去重时丢事件，序号出现空洞。

**新做法为什么对**：`UPDATE ... SET event_seq = event_seq + 1 RETURNING event_seq` 把自增交给数据库。数据库在**行锁**内完成"读旧值→加一→写回→返回新值"，并发写者拿到的一定是不同且连续的值。这是"把并发 correctness 交给数据库"的经典手法。

**`generation=run.fencing_token` 这个字段**：每条事件都记录当时的 fencing 令牌。重放/排查时能看到"这条事件是第几代执行产生的"——旧执行写出的事件（旧 generation）能被识别出来（第 37 课 fencing）。这又是"让错误可发现"的一处设计。

**和第 31 课的关系**：那时说 `delegate_many` 并发"only safe after the event sequence was moved to an atomic SQL increment"——指的就是这段修复。两条课在这里闭环。

**先预测，再核对**：

| 情形 | 预期 |
| --- | --- |
| 前端看到 seq=5 后断线 | 重连带 Last-Event-ID=5，从 6 续 |
| 服务重启 | seq 从库里读，不归零 |
| 重复事件 | 按 seq 去重 |

## 第 3 块：fencing_token 与租约字段

Run 上还有两个可靠性字段：

```python
fencing_token: Mapped[int]        # 防旧执行写回
lease_owner: Mapped[str | None]   # 哪个 Worker 持有
lease_until: Mapped[int | None]   # 租约到什么时候
```

以及约束：

```python
CheckConstraint("status <> 'running' OR (lease_owner IS NOT NULL AND lease_until IS NOT NULL)",
    name="ck_running_has_lease")
```

**running 状态必须有租约**——这是数据库层的硬约束。防止出现"状态是 running 却没人持有"的僵尸任务。第 37 课讲 Worker 怎样领取和续租。

## 第 4 块：attempts 与 max_attempts

```python
attempts: Mapped[int] = 0
max_attempts: Mapped[int] = 3
```

一次 Run 最多尝试 3 次。每次尝试对应一个 capability 的 `attempt`（第 41 课）——旧 attempt 的令牌在新 attempt 开始后失效，防止重试时旧执行"复活"。

## 第 5 块：查一次 Run 的三层

用 `GET /api/v1/runs/{id}` 或 SSE 流：

| 观察 | 从哪读 |
| --- | --- |
| 整体结论 | Run 的 status 与 result |
| 卡在哪步 | Step 列表 |
| 过程细节 | Event 列表（按 seq） |

## 第 6 块：四个三层模型的判断

| # | 场景 | 从哪层看 | 为什么 |
| --- | --- | --- | --- |
| 1 | "这次分析到底成功了没" | Run.status | 整体结论在 Run |
| 2 | "卡在哪一步了" | Step 列表 | Step 记录各阶段状态 |
| 3 | 前端断线重连从哪续 | Event.seq + Last-Event-ID | 持久序号支持续看 |
| 4 | 两条事件序号撞了 | 不会发生 | `UPDATE...RETURNING` 行锁分配 |

**共同教训**：三层模型回答三个不同问题——Run 管"整体结论"、Step 管"阶段进度"、Event 管"过程细节"。而 `event_seq` 从"Python 自增"改成"数据库原子分配"，是这套模型在并发下依然可靠的关键——**序号不是装饰，是断点续看和去重的基础**。

## 常见错误，提前绕开

1. **只看 Run 状态就以为能诊断**：要看卡在哪步得查 Step，要看过程得查 Event。
2. **用 Python 自增写 event_seq**：并发下会撞号，必须用 `UPDATE...RETURNING`。
3. **把 seq 放内存**：重启归零，前端无法续看。
4. **忽略 generation 字段**：它记录事件属于哪代执行，排查旧执行写回时要用。
5. **以为序号连续就没丢事件**：还要按 seq 去重、核对 Last-Event-ID。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码事实 | 三层字段、event_seq、租约约束、attempts | `models/run.py` |
| 你的推演 | 为什么序号要持久、为什么要租约 | 设计分析 |
| 未验证 | 真实断线重连、真实并发租约争用 | 未实测 |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('run_model', {
  'layers': ['Run','Step','Event'],
  'cursor': 'event_seq (persistent)',
  'running_requires_lease': True,
  'max_attempts': 3
})
print('已写入 state/run_model.json')
"
```

下一课 [36 幂等：同键返回同任务](36-幂等同键返回同任务.md) 会验证 `(user_id, request_key)` 唯一约束怎样让重试不重复建 Run。

## 下一步

第 36 课用同一个 request_key 提交两次，看是否返回同一 Run；换键则新建。这是 agent_api 测试覆盖的真实行为。
