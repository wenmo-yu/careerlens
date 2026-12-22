# Level 2 · 最小可运行 Agent 应用（CLI）

这是三级学习体系的中间层：

| 层级 | 产物 | 你现在在哪 |
| --- | --- | --- |
| Level 1 · 理解机制 | [my-careerlens 贯穿课](../../../../tutorials/README.md)（18+58 节，标准库 + JSON 状态） | 已学完或在学 |
| **Level 2 · 独立实现** | **本目录：最小 Agent，自己写、能跑、有测试** | 👈 这里 |
| Level 3 · 完整工程 | CareerLens 源码精读与二次开发（可靠运行时、MCP、桌面、权限、评测） | 下一步 |

它回答一个问题：**离开原作者的完整代码，你能不能自己写出一个基本的 Agent？**

## 快速运行（无需密钥、无需后端）

```bash
# 从仓库根目录
python3 examples/tutorials/course/mini_agent/main.py \
  --question "查一下 Python 证据" --mock
```

默认（等价于显式 `--mock`）用确定性模型 `EchoModel`，无网络、无密钥、结果可复现。它按问题关键词决定是否请求检索工具，工具结果回来后给出答复——足够演示完整回路。

选项：

- `--max-turns N`：最多工具轮数（默认 5），到上限会明确以 `stopped_by=max_turns` 结束，不会死循环；
- `--state-dir examples/tutorials/course/state`：改为读你在 06–08 课产出的 `evidence*.json`，接上自己的课程产物；不传则用自带的两条夹具证据；
- 不带 `--question` 进入交互模式；`--no-mock` 切到真实模型（见下）；`--mock` 与 `--no-mock` 互斥，同时传会报错并以退出码 2 结束。

## 文件与职责

```
mini_agent/
├── model.py      模型接口：EchoModel（确定性）/ OpenAICompatModel（可选真实）
├── retrieval.py  词面检索，返回带 evidence_id 的证据（或用课程 state 产物）
├── tools.py      工具注册表 + 参数 schema + 白名单 + 非法调用拒绝
├── agent.py      Agent Loop：模型 → 工具 → 结果回灌 → 再模型 → 终止
├── main.py       CLI 入口
└── tests/        unittest（20 项）：回路、回灌、多轮、非法工具、终止、CLI 互斥参数
```

跑测试：

```bash
python3 -m unittest discover -s examples/tutorials/course/mini_agent/tests -v
```

## 这个最小回路真正在教什么

对着源码看这五件事，再去读 Level 3 的完整实现会自然很多：

1. **为什么需要循环**：一次模型调用可能不够，要先取证据再回答。`agent.py` 的 `for` 就是回路。
2. **工具参数从哪来**：模型按 `tools.py` 的 schema 给，registry 先校验才执行；未知工具、缺参数、多字段都被拒。
3. **工具结果如何回灌**：作为 `role=tool` 消息追加进 `messages`，下一轮模型能看到。
4. **会话历史怎么组织**：`messages` 按 user / assistant / tool 顺序累积，`ask()` 多次调用会接着聊。
5. **循环如何终止**：模型不再请求工具，或达到 `max_turns`；非法调用不会让会话崩，而是把错误回灌让模型纠正。

## 可选：接真实模型

改用 `--no-mock`（默认模式下不加任何参数仍是 mock），并设置环境变量（密钥只从环境读，不写进任何文件）：

```bash
export AGENT_MODEL_URL="https://your-endpoint/v1/chat/completions"
export AGENT_MODEL_KEY="..."
export AGENT_MODEL_NAME="qwen-plus"
python3 examples/tutorials/course/mini_agent/main.py --no-mock --question "查一下 Python 证据"
```

没有云端密钥时，可以用本机 [Ollama](https://ollama.com/) 跑真实模型（示例模型 `qwen2.5:3b`，约 1.9GB；不需要时 `ollama rm qwen2.5:3b` 可释放磁盘）：

```bash
ollama pull qwen2.5:3b
export AGENT_MODEL_URL="http://127.0.0.1:11434/v1/chat/completions"
export AGENT_MODEL_KEY="ollama"
export AGENT_MODEL_NAME="qwen2.5:3b"
python3 examples/tutorials/course/mini_agent/main.py --no-mock --question "查一下 Python 证据"
```

Windows PowerShell 把 `export` 换成 `$env:变量名 = "值"`。运行后应能看到模型自己决定调用 `search_evidence`，再把检索结果回灌成带 `evidence_id` 的答复；不同模型写出工具参数的能力有差异，小模型偶尔会直接作答而不调用工具。更完整的后端与 Agent 接法见 [API 与配置](../../../../docs/api-and-configuration.md#对话模型api-与本地双路线)。

## 与完整 CareerLens 的边界（别把教学实现当生产）

| 能力 | 本最小应用 | 完整 CareerLens |
| --- | --- | --- |
| 检索 | 词面重合度 | Dense + Sparse + 服务端 RRF + 引用校验 |
| 工具 | 2 个内存工具、schema 校验 | 白名单、scope、审批账本、幂等、沙箱 |
| 会话 | 内存 messages | 消息表 + checkpoint + 画像长期事实 |
| 任务 | 同步回路 + max_turns | Run/Step/Event + Worker 租约 + fencing |
| 模型 | 确定性 mock / 兼容 API | 多 provider、流式、预算约束 |

本应用**不做**前端、桌面宿主、数据库或另一套 Harness，也不复制完整业务服务。它是脚手架：看懂这 5 个文件，再按[源码精读索引](../../../../docs/source-reading-guide.md)进入完整源码。

配套：[课程产物链路自检](../课程产物链路自检.md)（检查 06–08 课的 state 产物是否齐全）——那是静态自检，本目录才是能交互的最小应用。
