# CareerLens Agent Core — M0 原型

这是 V4 §16.1 / §18.3 的 **M0-04 技术门禁原型**（与生产运行时的职责对照见[执行路径与责任](../docs/architecture.md#执行路径与责任)）：用 ScriptedModel 和内存端口验证自研 Agent Core 的模型→工具→回灌主循环、审批屏障、取消、安全断点恢复和 Runtime JSONL v1 双向 RPC。

**它不是生产运行时**：没有真实模型、真实业务库、真实文件/网络权限、OS 沙箱、持久化事件游标或 HTTP 鉴权。不要把它接入用户数据，也不要把脚本化结果说成模型推理结果。

## 运行

需要 Node 22（本机 22.22.2 已验证）。TypeScript 使用 Node 内置类型剥离，无需安装依赖：

```bash
cd agent-runtime
node --test tests/*.test.ts   # 23 项：引擎 8 + 协议(帧/取消) 4 + 方法/事件契约 9 + CLI 1
node src/cli.ts               # stdio JSONL 入口，等待 scheduler 帧
```

CLI 只向 stdout 写 JSONL 协议帧；诊断写 stderr。Scheduler → CLI 请求使用 `s-<n>` ID，CLI → Scheduler 请求使用 `c-<n>` ID。

## 已验证的行为

| 行为 | 测试 |
| --- | --- |
| 零工具正常结束；工具参数分片、重复 delta 幂等、结果回灌后再进入模型 | `tests/engine.test.ts` |
| 截断/非法 JSON 不产生工具意图；慢速流取消后不执行工具 | `tests/engine.test.ts`（T28/T32） |
| 三个工具中间需审批：后续工具不越过屏障；批准后只执行剩余项；拒绝生成结构化结果 | `tests/engine.test.ts`（T29） |
| 预算跨轮累计后停止；断点 JSON 往返与旧版本拒绝 | `tests/engine.test.ts`（T36） |
| 半行缓冲、CRLF/巨帧/非法 UTF-8 拒绝；取消请求不与长任务互相阻塞 | `tests/protocol.test.ts`（T32） |
| `gateway.invoke` 双向配对；CLI 子进程 stdout 全是合法帧 | `tests/cli.test.ts` |
| 未知方法、缺必填参、重复请求 id、活动 Run 冲突、旧代 `runtime_generation` 都有确定错误码；`runtime.ping` 返回绑定状态 | `tests/methods.test.ts`（T09/T27） |

## 模块范围

- 自研最小引擎，不依赖 Pi / ACP 或其他 Agent SDK。
- 审批屏障在引擎内闭环，业务库事务、fencing token 与工具账本由上层运行时承担。
- 引擎聚焦循环与协议；进程监督、预热池与 OS 沙箱由独立模块承担。
- 预算与上下文策略在引擎侧按帧与轮次控制。

方法注册表与错误码冻结在 [`contracts/runtime-jsonl-v1.methods.json`](../contracts/runtime-jsonl-v1.methods.json)，设计理由见 [`docs/adr/0006-runtime-jsonl-v1-method-registry.md`](../docs/adr/0006-runtime-jsonl-v1-method-registry.md)；原型结论与后续门禁见 [`docs/adr/0004-m0-scripted-runner-prototype.md`](../docs/adr/0004-m0-scripted-runner-prototype.md)。
