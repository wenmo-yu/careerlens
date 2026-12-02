# C14 · 长任务为什么需要 Run：网络会断，工作不能重来

**只用浏览器。** 阅读约 16–20 分钟。学完你能回答："点一次发送，为什么系统要创建一个 Run 记录？"——并且能说清 Run、Step、Event 三层各管什么，以及断线后靠什么接着看。

## 一次"简单"的提问，其实很长

前面所有概念都假设"一次请求 → 一次回答"。但真实的 Agent 任务是这样的：

1. 用户提问；
2. 系统检索证据（可能几百毫秒）；
3. 模型生成，一个字一个字往外吐（几秒到几十秒）；
4. 模型说"我要调用 search_evidence 工具"；
5. 工具执行，结果回到模型；
6. 模型继续生成；
7. 如果要写东西，还得停下来等人批准；
8. 最后给出带引用的答复。

这条链可能跑几十秒甚至几分钟。期间会发生：浏览器标签被关、Wi-Fi 断一下、模型服务超时、Worker 进程重启。**每一次中断，都不能让用户从头再来，更不能让一次提问产生两份答复。**

这就是 Run 存在的原因：**把"一次提问背后的长工作"变成一个可以观察、可以恢复、可以防重的独立记录**。

## Run、Step、Event 三层

CareerLens 把长工作拆成三层，对应 `backend/app/models/run.py`：

| 层 | 是什么 | 类比 |
| --- | --- | --- |
| **Run** | 一次完整任务，有状态、有租约、有事件序号 | 一趟快递的运单 |
| **Step** | Run 里的一次尝试（attempt），有执行者 | 这趟快递的每一次派送 |
| **Event** | 过程中发生的一件小事，带持久序号 | 运单上的每条物流更新 |

一句话：**Run 管"这活儿干到哪一步"，Step 管"谁在干第几次"，Event 管"中间发生了什么"**。

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":24,"rankSpacing":30,"curve":"basis"}}}%%
flowchart TB
    U["用户提问<br/>带 request_key"] --> R["Run<br/>status=queued→running→..."]
    R --> S1["Step 1<br/>attempt=1"]
    S1 --> E1["Event seq=1<br/>检索完成"]
    E1 --> E2["Event seq=2<br/>工具调用"]
    S1 -.->|进程崩了| S2["Step 2<br/>attempt=2"]
    R --> E3["Event seq=3<br/>等待审批"]
    style R fill:#eaf6f1,stroke:#60a28d,color:#143f36
    style S2 fill:#fff4d9,stroke:#ba893b,color:#644117
```

读图看那条虚线：第一次尝试的 Step 崩了，Run 没丢，第二次 Step 接着来。事件序号一直往上加，所以界面能显示完整过程。

## Run 身上那些"看不懂"的字段

`AgentRun` 模型有一些初看奇怪的字段，每个都在解决一个真实问题：

| 字段 | 解决什么 |
| --- | --- |
| `request_key` | 用户这次提问的唯一键；同一个键重发，返回同一个 Run，不重复执行（见 C15） |
| `status` | queued/running/waiting_approval/...，任务当前状态 |
| `fencing_token` | 防"僵尸 Worker"——旧的执行者回来交结果时，令牌已过期，写入被拒 |
| `lease_owner` / `lease_until` | 租约：谁在干、干到什么时候；超时后别人可以接手 |
| `attempts` / `max_attempts` | 第几次尝试、最多几次；防止无限重试 |
| `event_seq` | 事件持久序号；断线后从上次序号续订 |

一个设计约束很能说明问题：源码里有个 CheckConstraint `ck_running_has_lease`——状态是 `running` 时必须同时有 `lease_owner` 和 `lease_until`。这在数据库层面禁止了"没有租约却在跑"的非法状态。**规则不只是写在文档里，而是写进数据库约束里**——这是可靠系统的做法。

## 先预测，再核对

**预测**：用户点了发送，Run 正在 running。这时 Worker 进程崩了。会发生什么？

- A. Run 永远卡在 running，用户得手动重试
- B. 租约到期后，另一个 Worker 接手这个 Run
- C. Run 自动变成 failed

**核对**：选 B。因为 `lease_until` 到期后，租约失效，Run 可以被其他 Worker 重新领取（`status` 与 `lease_until` 上有索引 `ix_run_leases` 支撑这个查询）。新 Worker 领取时更新 `fencing_token`，旧 Worker 若"诈尸"回来，令牌不匹配，它的写入会被拒。这就是租约 + fencing 的组合拳：**既不丢任务，也不让两个 Worker 同时写一个 Run**。

主线 [37 Worker 租约与 fencing](37-Worker租约与fencing.md) 会让你亲手制造一次"僵尸 Worker"来验证。

## 能证明什么 / 不能证明什么

| 层次 | 判断 |
| --- | --- |
| **机器验证** | `AgentRun` 有 `request_key`/`fencing_token`/`lease`/`event_seq` 字段，`(user_id, request_key)` 是唯一约束，`ck_running_has_lease` 是数据库 CheckConstraint——均可在源码核对。 |
| **源码推算** | "Run 可恢复"由租约超时 + 重新领取推出；"事件可续订"由 `event_seq` 推出。 |
| **未验证** | 真实进程崩溃下的恢复时延、fencing 冲突的实际频率，未做生产压测；真实 OS 睡眠/唤醒触发的 Run 恢复不在项目验收范围。 |

## 本篇产物 → 被谁用

你带走了 **Run/Step/Event 三层模型**和"租约 + fencing"的直觉：

- 主线 [34 为什么需要 Run](34-为什么需要Run长任务不可靠.md) 用一个不可靠的任务让你亲手撞上这个问题；
- 主线 [35 Run/Step/Event 数据模型](35-RunStepEvent数据模型.md) 把这里的字段落到表结构；
- 主线 [36 幂等](36-幂等同键返回同任务.md) 与 [37 租约](37-Worker租约与fencing.md) 讲 C15 和刚才那道题的完整实现。

## 下一步

下一课 [C15 幂等、重试与确认](C15-幂等重试与确认.md)：同一个 `request_key` 重发两次，为什么系统只执行一次？"ACK 了"为什么还不算成功？
