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

默认（等价于显式 `--mock`）用确定性模型 `EchoModel`，无网络、无密钥、结果可复现。它每轮先请求 `search_evidence`，工具结果回来后按真实结果回答：命中时逐条引用 `[evidence_id]` 与原文；0 条命中时明确说材料里没有相关证据、暂时无法判断；工具报错时明确说检索失败，不会编造结论。

选项：

- `--max-turns N`：最多工具轮数（默认 5），到上限会明确以 `stopped_by=max_turns` 结束，不会死循环；输出里的 `turns` 是模型调用轮数（一轮检索 + 一轮回答 = 2）；
- `--state-dir examples/tutorials/course/state`：读取你在 06–08 课产出的证据产物，接上自己的课程数据；不传则用内置的两条示例证据。显式传入但目录不存在、为空或只有去重元数据时，会打印「证据加载失败」并以退出码 2 结束，**不会**静默换成示例数据；
- 不带 `--question` 进入交互模式；`--no-mock` 切到真实模型（见下）；`--mock` 与 `--no-mock` 互斥，同时传会报错并以退出码 2 结束。

## 接上自己 06–08 课的产物

先按主线教程跑完第 06 课（或 06–08 课），再让最小 Agent 读同一份 `state/`：

```bash
python3 examples/tutorials/course/mini_agent/main.py \
  --state-dir examples/tutorials/course/state \
  --question "查一下 Python 证据" --mock
```

启动第一行会打印证据条数与来源，下一行给出证据文件的完整路径，例如「加载证据 1 条 | 来源：第 06 课证据（evidence.json）」与「证据文件：…/state/evidence.json」；回答里的 `[evidence_id]` 就是你第 06 课写入的 ID。三类产物这样处理：

| 课程 | state 文件 | 最小 Agent 如何处理 |
| --- | --- | --- |
| 第 06 课 | `evidence.json`（单条证据对象，含 `evidence_id` / `content`） | 读取为可检索证据，保留你的 ID 与正文 |
| 第 07 课 | `evidence_dedup.json`（去重验证结果，无正文） | 识别为验证元数据并跳过，在来源行提示；不会当成证据 |
| 第 08 课 | `blocks.json`（DOCX 解析出的证据块） | 取 `content_preview`（前 60 字）作为可检索证据；没有 06 产物时用它 |

如果只跑了第 07 课、目录里只有 `evidence_dedup.json`，程序会明确报错告诉你缺少证据正文，而不会用内置示例假装读到了你的材料。

想感受词面检索的边界，可以换几种问法：

```bash
python3 examples/tutorials/course/mini_agent/main.py --question "查一下Python证据" --mock      # 中英连写也能命中
python3 examples/tutorials/course/mini_agent/main.py --question "查一下状态管理" --mock        # 中文二元词匹配
python3 examples/tutorials/course/mini_agent/main.py --question "查一下 Rust 证据" --mock       # 没有证据：明确说无法判断
```

## 文件与职责

```
mini_agent/
├── model.py      模型接口：EchoModel（确定性，命中/未命中/失败分别回答）/ OpenAICompatModel（可选真实）
├── retrieval.py  词面检索（英文词 + 中文二元词），读 06–08 课 state 产物并标明来源
├── tools.py      工具注册表 + 参数 schema + 白名单 + 非法调用拒绝
├── agent.py      Agent Loop：模型 → 工具 → 结果回灌 → 再模型 → 终止
├── main.py       CLI 入口（打印证据条数与来源，加载失败返回 2）
└── tests/        unittest（39 项）：回路、回灌、多轮、非法工具、终止、CLI 参数、课程产物衔接与中文混合检索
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

Windows PowerShell 把 `export` 换成 `$env:变量名 = "值"`。运行后应能看到模型自己决定调用 `search_evidence`，再把检索结果回灌成带 `evidence_id` 的答复；不同模型写出工具参数的能力有差异，小模型偶尔会直接作答而不调用工具。更完整的后端与 Agent 接法见 [API 与配置](../../../../docs/api-and-configuration.md)。

## 与完整 CareerLens 的边界（别把教学实现当生产）

| 能力 | 本最小应用 | 完整 CareerLens |
| --- | --- | --- |
| 检索 | 词面重合度（英文词 + 中文二元词，无向量/无语义） | Dense + Sparse + 服务端 RRF + 引用校验 |
| 工具 | 2 个内存工具、schema 校验 | 白名单、scope、审批账本、幂等、沙箱 |
| 会话 | 内存 messages | 消息表 + checkpoint + 画像长期事实 |
| 任务 | 同步回路 + max_turns | Run/Step/Event + Worker 租约 + fencing |
| 模型 | 确定性 mock / 兼容 API | 多 provider、流式、预算约束 |

本应用**不做**前端、桌面宿主、数据库或另一套 Harness，也不复制完整业务服务。它是脚手架：看懂这 5 个文件，再按[源码精读索引](../../../../docs/source-reading-guide.md)进入完整源码。

配套：[课程产物链路自检](../课程产物链路自检.md)（检查 06–08 课的 state 产物是否齐全）——那是静态自检，本目录才是能交互的最小应用。

## 继续深入

想动手验证上面这些内容，按对应课程继续：

- [在线教程 · 26 从空目录写一个证据助手](../../../../tutorials/26-从空目录写一个证据助手.md)
- [在线教程 · 28 工具调用把检索函数变成工具](../../../../tutorials/28-工具调用把检索函数变成工具.md)
- [在线教程 · 27 状态图与路由](../../../../tutorials/27-状态图与路由.md)

**下一技术主题**：[LangGraph：状态图与意图路由](../../../../docs/agent-and-retrieval.md) · [返回核心技术架构总览](../../../../README.md#核心技术架构)
