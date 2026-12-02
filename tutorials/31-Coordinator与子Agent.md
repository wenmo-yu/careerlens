# 31 · Coordinator 与子 Agent：一次分析怎样拆给多个角色

第 30 课的助手能记住上下文了，但复杂任务——梳理需求、编译 Wiki、生成报告、校验结果——一个人干既慢又容易错。这一课看 `agents.py` 怎样把任务拆给多个"专才"（specialist），由 Coordinator 汇总。你会理解这不是"多个自主 Agent 自由协作"，而是**受控的分工**。 [上一课：30 两轮会话](30-两轮会话与画像确认.md) · 下一课：32 模型配置

**对应版本**：按当前 `backend/app/runtime/agents.py` 核对。
**对应源码**：`backend/app/runtime/agents.py::specialist::DraftProjection::Coordinator::report_projection`。
**前置**：第 30 课的 `state/session.json`。
**本篇产出**：`state/subagents.json`——一次分工与汇总的记录。

> **概念回链**：子 Agent 是 [C07 模型工具与 LangChain](C07-模型工具与LangChain.md) 里"Agent + 记忆"的进阶形态；"专才只看白名单"延续第 28 课的工具权限边界——给子任务的能力也要最小化。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
s = read('session')
print('接上第 30 课：历史在', s['history_in'])
"
```

## 第 1 块：专才（specialist）是什么

`agents.py` 里有一个 `specialist` 装饰器（第 45 行）：

```python
def specialist(call: Callable[[dict], Awaitable[dict]]):
    ...
```

它把普通异步函数包装成"专才任务"。下面定义了几个：

| 任务 | 函数 | 职责 |
| --- | --- | --- |
| 需求梳理 | `requirements_task`（第 56 行） | 从 JD 抽要求 |
| Wiki 编译 | `wiki_task`（第 61 行） | 编译知识页 |
| 报告生成 | `report_task`（第 71 行） | 生成职业报告 |
| 结果校验 | `verification_task`（第 82 行） | 验证输出 |
| 画像制图 | `profile_cartographer_task`（第 100 行） | 画像相关 |
| 角色侦察 | `role_scout_task`（第 113 行） | 岗位相关 |
| 课程规划 | `curriculum_planner_task`（第 126 行） | 学习计划 |

每个任务有明确的输入输出模型（`SourceExcerpt`、`WikiTask`、`TaskSummary`、`RequirementsTask`、`VerificationTask` 等，第 15-43 行）。**结构化输入输出是受控的关键**——专才只能按约定格式交活，不能自由发挥。

### 代码走读：专才只看白名单，绝不碰原始上传和秘密

最值得学的安全设计是 `DraftProjection`——画像制图专职能看到什么：

```python
# backend/app/runtime/agents.py（当前源码）
class DraftProjection(BaseModel):
    """HY4-E: specialists see only a whitelist, never raw uploads or secrets."""

    skill_names: list[str] = Field(default_factory=list, max_length=100)
    evidence_ids: list[str] = Field(default_factory=list, max_length=500)
    enabled_dimensions: list[str] = Field(default_factory=list, max_length=50)
    gaps: list[str] = Field(default_factory=list, max_length=100)
    weekly_hours: int = Field(default=8, ge=1, le=80)

async def profile_cartographer_task(inputs: dict) -> dict:
    """Draft dimension mapping only; never writes a profile table."""
    task = DraftProjection.model_validate(inputs)
    return {
        "draft": {...},
        "diagnostics": {"readonly": True, "fallback": False},
    }
```

三层保护：

1. **白名单字段**：专才只能看到 `skill_names`/`evidence_ids`/`dimensions`/`gaps`/`weekly_hours` 这几个字段——原始上传文件、用户秘密、完整对话都不在可见范围。注释直说 "never raw uploads or secrets"。
2. **每字段有上限**：`max_length=100/500/50/100`、`weekly_hours` 限 1–80——防止一次塞爆 prompt。
3. **只读不写库**：函数 docstring 明确 "never writes a profile table"，返回 `readonly: True` 诊断——专才只产出草案（draft），写画像还得走 proposals 确认（第 18/30 课）。

这就是**最小权限原则**在子 Agent 上的应用：给专才完成任务所需的最少信息、最少能力。和第 28 课工具调用里"删掉模型传的身份字段"是同一思路。

### Coordinator 的调用预算

```python
# backend/app/runtime/agents.py::Coordinator（当前源码注释）
"""Serial-by-default specialist dispatcher with an explicit call budget.
...
``delegate`` emits a failed step on error so the SSE view never shows a
step stuck at running. ``delegate_many`` is opt-in for genuinely independent
read-only roles and only safe after the event sequence was moved to an
atomic SQL increment."""
```

三个设计点：

- **默认串行 + 显式预算**：`budget` 默认 2、可配置，至少 1（`budget<1` 抛错）。防止一个任务无限调用专才烧钱。
- **出错也发 failed step**：`delegate` 出错时产生一个失败步骤，让 SSE 界面不会永远卡在 "running"——这是可观测性的细节（第 38 课讲 SSE）。
- **并发是 opt-in**：`delegate_many` 只对"真正独立的只读角色"开放，而且要等事件序号改成 SQL 原子递增后才安全——否则并发回调会拿到同一个 seq、写重复事件（第 38 课会看到这段修复）。这是"知道什么时候不能并发"的克制。

## 第 2 块：Coordinator 怎么分工

`Coordinator` 类（第 138 行）负责分派与汇总。它的角色像项目经理：

1. 拿到一个大任务（比如"生成完整职业报告"）；
2. 拆成子任务（需求、Wiki、报告、校验）；
3. 分派给对应专才；
4. 收集结果，按投影规则汇总。

**关键边界**：项目架构文档明确写"意图识别后走有限条件分支，不是多个自主 Agent"。Coordinator 是按固定编排跑的，不是让 Agent 自己商量怎么协作。这个区别很重要：

| | 受控分工（本项目） | 自主多 Agent |
| --- | --- | --- |
| 任务拆分 | 预定义 | Agent 自己决定 |
| 结果汇总 | 固定投影规则 | Agent 协商 |
| 可预测性 | 高 | 低 |
| 适合场景 | 业务流程 | 开放探索 |

<details>
<summary>一张图（Coordinator 分工）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: Coordinator 的受控分工
    accDescr: 大任务经 Coordinator 拆成需求、Wiki、报告、校验四类子任务，按结构化输入输出格式交给专才，结果经 report_projection 投影汇总，避免串扰与幻觉。
    T["大任务"] --> C["Coordinator<br/>固定编排"]
    C --> R["requirements_task"]
    C --> W["wiki_task"]
    C --> P["report_task"]
    C --> V["verification_task"]
    R --> PROJ["report_projection<br/>结果投影"]
    W --> PROJ
    P --> PROJ
    V --> PROJ
    PROJ --> OUT["汇总输出"]
```

**文字版**：Coordinator 按预定义编排分派子任务，专才用结构化格式交活，`report_projection` 统一投影汇总——不是 Agent 自由协商。

</details>

## 第 3 块：结果投影（report_projection）防什么

`report_projection`（第 226 行）不是简单的"把结果拼起来"。它做投影——把各专才的输出映射到统一的报告结构，并过滤掉不符合约定的内容。

防的问题：

1. **串扰**：某个子任务返回了别的任务的字段，投影时丢掉；
2. **幻觉字段**：模型加了约定外的字段，schema 校验拦掉；
3. **引用合法性**：报告里的 evidence ID 要能追回（呼应第 14 课）。

**先预测，再核对**：

| 情形 | 预期 |
| --- | --- |
| 专才返回约定格式 | 投影进报告 |
| 专才多返回一个字段 | 被投影丢掉 |
| 报告引用了不存在的 evidence ID | 引用校验拦掉 |

## 第 4 块：只改一个变量

**只改的变量**：把 `verification_task`（校验专才）从编排里去掉。

| 配置 | 后果 |
| --- | --- |
| 有校验 | 结果多一道检查 |
| 无校验 | 错误更容易漏到用户面前 |

这说明"校验"这个专才存在的价值——它把第 14 课"语义支持要人读"部分自动化了一小块（能自动判的那部分）。

## 第 5 块：诚实边界

- 这是**受控分工**，不是真正自主的多 Agent 系统；
- 专才任务里如果有模型调用，质量依赖模型（Demo 环境下可复现但不等同真实）；
- 并行执行的真实性能、失败重试的真实表现，本课没测。

架构文档原话："不是自主执行的多智能体平台"——教程要把这条边界讲清楚，别让读者以为自己做了一个"AI 军团"。

## 第 6 块：五个分工场景

| # | 场景 | 系统行为 | 设计 |
| --- | --- | --- | --- |
| 1 | 画像制图专才拿到原始上传文件 | 看不到——`DraftProjection` 白名单只放行 5 个字段 | 最小权限 |
| 2 | `weekly_hours=0` 传给专才 | 校验失败 | `ge=1, le=80` |
| 3 | 专才想直接写画像表 | 做不到——`profile_cartographer_task` 只读，返回 draft | readonly 设计 |
| 4 | 专才调用超过预算 | 被 `budget` 挡住（默认 2） | 成本控制 |
| 5 | 专才抛异常 | 发 failed step，SSE 不卡 running | 可观测性 |

**共同教训**：这一课的核心不是"怎么让多个 Agent 协作"，而是"**怎么让子任务安全、可控、可观测地协作**"——白名单限信息、结构化 IO 限输出、预算限成本、投影限汇总、失败 step 保可观测。受控分工的价值恰恰在于这些"限制"，而不是 Agent 有多自由。

## 常见错误，提前绕开

1. **以为子 Agent 能看所有数据**：`DraftProjection` 白名单是硬边界，原始上传/秘密看不到。
2. **以为专才能直接写库**：画像制图只读，产出 draft，写库走 proposals。
3. **以为并发总是更快**：`delegate_many` 只对独立只读角色开放，且有 seq 原子递增前提。
4. **把受控分工吹成"自主多 Agent"**：项目明说不是自主多智能体平台。
5. **忽略失败步骤**：专才出错必须发 failed step，否则 SSE 永远卡 running。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 源码事实 | 7 个专才、Coordinator、结构化 IO、投影 | `agents.py` |
| 你的推演 | 受控分工 vs 自主多 Agent 的区别 | 架构文档 + 源码 |
| 未验证 | 真实并行性能、真实模型下的汇总质量 | 源码分析，**未验证** |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('subagents', {
  'specialists': ['requirements','wiki','report','verification','profile_cartographer','role_scout','curriculum_planner'],
  'orchestration': 'controlled not autonomous',
  'io': 'structured models',
  'projection': 'report_projection filters',
  'not_a_multi_agent_platform': True
})
print('已写入 state/subagents.json')
"
```

下一课 [32 模型配置](32-模型配置Demo兼容API与本地.md) 会讲这些专才背后的模型从哪来：Demo、兼容 API、本地 Ollama，以及为什么真实供应商端到端要老实标未验证。

## 下一步

第 32 课拆 `backend/app/llm/provider.py` 与 `tools/openai_conformance_server.py`：三种模型路线各适合什么，一致性服务器测的是传输语义而非供应商质量。
