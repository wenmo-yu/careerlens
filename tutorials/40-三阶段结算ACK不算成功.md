# 40 · 三阶段结算：ACK 不算成功，业务库才是事实

第 39 课讲完写工具的审批。这一课讲一个容易误解的边界：CLI 视角的 `run.settled` 事件**不等于**业务库已提交。契约里专门写了这句话："run.settled 事件是 CLI 视角的结算信号，不等于业务库已提交；业务事实以 FastAPI 事务为准。" 这一课把结算链讲清楚。 [上一课：39 写工具审批](39-写工具审批与幂等账本.md) · 下一课：41 capability 五元组

**对应版本**：按当前 `contracts/runtime-jsonl-v1.methods.json` 核对。
**对应源码**：`contracts/runtime-jsonl-v1.methods.json`（lifecycle 段）、`backend/app/runtime/agent/cli.py`、`backend/app/runtime/worker.py`。
**前置**：第 39 课的 `state/approval.json`。
**本篇产出**：`state/settlement.json`——三阶段与事实归属。

> **概念回链**：这课是全书"信号 ≠ 事实"主题的收官——第 14 课引用合法≠语义支持、第 32 课一致性≠真实质量、第 38 课 settled≠提交，到这里完整闭环。fencing_token 来自第 37 课，capability.attempt 下一课讲。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
a = read('approval')
print('接上第 39 课：账本键 =', a['key'])
"
```

## 第 1 块：为什么 ACK 不算成功

一次 Agent 轮次涉及两个进程边界：CLI（每会话独立进程）和 FastAPI（业务库唯一事实源）。CLI 说"我收到了、我要结算了"，只是它自己的视角——它没有业务库事务的最终话语权。

教程把结算归纳成三阶段（ACK/SETTLED/COMMITTED 是本课的教学命名，契约本身只定义了 settlement 一条规则）：

| 阶段 | 含义 | 谁的事实 |
| --- | --- | --- |
| ACK | CLI 确认收到任务 | CLI 视角，不算成功 |
| SETTLED | CLI 视角结算完成 | 仍不是业务提交 |
| COMMITTED | FastAPI 事务提交 | **业务事实** |

契约原文（`contracts/runtime-jsonl-v1.methods.json` 第 367 行）：

> run.settled 事件是 CLI 视角的结算信号，不等于业务库已提交；业务事实以 FastAPI 事务为准。

**为什么这样设计**：CLI 进程是每会话独立的，可能崩溃、被杀、重启。它说的话不能当最终事实。只有写进业务库、经过事务提交的结果才算数。这和整个 V4 架构"进程边界按状态权威划分"一致（ADR 0001）。

## 第 2 块：三阶段怎样配合

<details>
<summary>一张图（三阶段与进程边界）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: ACK、SETTLED、COMMITTED 三阶段与事实归属
    accDescr: CLI 收到任务发 ACK，执行后发 run.settled 表示 CLI 视角结算完成；最终业务事实由 FastAPI 事务提交写进业务库，前两阶段都不是最终事实。
    S["调度器提交"] --> ACK["CLI: ACK 收到"]
    ACK --> EX["CLI 执行模型/工具"]
    EX --> SET["CLI: run.settled"]
    SET --> API["FastAPI 事务提交"]
    API --> COM["COMMITTED<br/>业务事实"]
    ACK -. "CLI 视角" .-> V1["不是成功"]
    SET -. "CLI 视角" .-> V2["不是业务提交"]
```

**文字版**：前两阶段是 CLI 进程自己的信号，第三阶段 FastAPI 事务提交才是业务事实——CLI 崩溃不影响已提交的事实，重启也不会把 SETTLED 误当成功。

</details>

## 第 3 块：这对用户意味着什么

页面显示 Run 成功，读的是业务库的 Run `status`（如 `succeeded`），不是 CLI 发的 settled 事件。所以：

- CLI 崩了但业务库没提交 → 页面不会显示成功，任务会被重试；
- CLI 说 settled 但事务提交失败 → 仍然不算成功；
- 反过来，业务库已提交 → 就算 CLI 进程没了，结果也在。

**先预测，再核对**：

| 情形 | 页面显示什么 | 为什么 |
| --- | --- | --- |
| CLI 发了 settled，事务未提交 | 不算成功 | settled 是 CLI 视角 |
| 事务提交，CLI 已退出 | 成功 | 业务事实在库里 |
| CLI 崩溃 | 重试或失败态 | 由业务库状态机决定 |

## 第 4 块：和结算相关的两个字段

- `run.fencing_token`（第 37 课）：旧代次的执行写不回来；
- `capability.attempt`（下一课）：旧 attempt 的令牌在新 attempt 后失效。

两者一起保证：结算时写库的是"当前合法执行者"，不是某个迟到的旧进程。

### 契约 lifecycle 的三条相邻规则

`runtime-jsonl-v1.methods.json` 的 `lifecycle` 段除了 settlement，还有两条同样在讲"信号不等于事实"：

```json
{
  "ordering": "调度器可以并发发送请求，但 run.start 的响应不保证先于 run.cancel 的响应返回；调用方必须以 id 配对，不得依赖到达顺序。",
  "settlement": "run.settled 事件是 CLI 视角的结算信号，不等于业务库已提交；业务事实以 FastAPI 事务为准。",
  "reconnect": "断线后调度器必须先 runtime.bind 再 run.start；CLI 不持有跨会话状态。"
}
```

逐条讲：

1. **ordering（按 id 配对，不靠到达顺序）**：并发请求时，`run.start` 的响应可能比 `run.cancel` 晚到。如果客户端按"谁先到就对应谁"处理，就会张冠李戴。契约要求**用 id 配对**——这又是"不要依赖不可靠的信号顺序"的例证，和第 35 课"序号要可靠、要原子分配"呼应。
2. **settlement（本课主题）**：settled 是 CLI 视角，业务事实以 FastAPI 事务为准。
3. **reconnect（CLI 无状态）**：断线重连后必须先 `runtime.bind` 再 `run.start`，因为 CLI 不持有跨会话状态。这和第 30 课"图无状态、历史在关系库"是同一原则在进程边界上的体现——CLI 也是无状态的，状态都在调度器/业务库。

还有一条 `runtime_closed` 错误码的 meaning 也值得记：**"stdin 关闭时仍有未返回的 CLI 请求，调度器按未确认处理，不得假定成功"**——连"连接断了"这种信号都不许当成"任务失败"或"任务成功"的断言，只能当"未确认"。这是全书最彻底的"不臆测"表述。

## 第 5 块：只改一个变量

**只改的变量**：把"以 settled 事件判断成功"改成"以业务库 status 判断"。

| 判断依据 | 后果 |
| --- | --- |
| settled 事件 | 可能误报成功（事务没提交） |
| 业务库 status | 准确，但要多一次查询 |

项目选后者——准确性优先。

## 第 6 块：设计边界

- 三阶段语义是契约定义与源码事实；
- 这是架构级设计，不是"跑一次就能看到"的演示。

## 第 7 块：五个"信号 vs 事实"的判断

| # | 你看到的信号 | 正确判断 | 契约依据 |
| --- | --- | --- | --- |
| 1 | CLI 发了 ACK | 只说明收到任务，不是成功 | ACK 是 CLI 视角 |
| 2 | CLI 发了 `run.settled` | 不能当业务已提交 | settlement：以 FastAPI 事务为准 |
| 3 | 业务库 Run status 已是 succeeded，但 CLI 进程没了 | 成功 | 事实在业务库 |
| 4 | 并发响应乱序到达 | 按 id 配对，不按到达顺序 | ordering |
| 5 | stdin 关闭时还有未返回请求 | 当"未确认"，不假定成功 | `runtime_closed` meaning |

**共同教训**：这课把全书最核心的态度推到了极致——**任何信号都只是视角，不是事实**。ACK 是 CLI 视角、settled 是 CLI 视角、响应到达顺序不可靠、连接断开只说明"未确认"。唯一的事实是业务库里已提交的状态。判断成功永远回业务库查，不用信号猜。这也是为什么"进程边界按状态权威划分"——谁能提交事实，谁才是权威。

## 常见错误，提前绕开

1. **拿 settled 事件当成功**：它是 CLI 视角信号，必须查业务库 status。
2. **按响应到达顺序配对请求**：并发下会乱序，必须用 id 配对。
3. **断线就当任务失败**：契约说按"未确认"处理，不臆测结果。
4. **重连直接 run.start**：必须先 `runtime.bind`，CLI 不持有跨会话状态。
5. **以为 CLI 崩了数据就没了**：已提交的业务事实在库里，进程无关。

## 本课结论的依据

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 契约事实 | settled ≠ 业务提交、业务事实以 FastAPI 为准 | `runtime-jsonl-v1.methods.json` |
| 源码事实 | CLI 与 worker 的分工 | `cli.py`、`worker.py` |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('settlement', {
  'stages': ['ACK','SETTLED','COMMITTED'],
  'truth': 'FastAPI transaction',
  'settled_is_not_commit': True,
  'page_reads': 'business库 status'
})
print('已写入 state/settlement.json')
"
```

下一课 [41 capability 五元组与里程碑 M5](41-capability五元组与里程碑M5.md) 会把五元组怎样锁死一次执行讲清，并验收第六编。

## 下一步

第 41 课拆 `capability.py`：user_id/session_id/run_id/attempt/runtime_generation 怎样组成 HMAC 令牌，网关怎样校验，篡改/过期/换代为什么都被拒。
