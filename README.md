<div align="center">
  <img src="docs/assets/readme-banner.svg" alt="CareerLens：从零构建你的 AI Agent 项目" width="100%">
</div>

> 需要放大查看时可用[高清 PNG（2×）](docs/assets/readme-banner-2x.png)。

<div align="center">

**面向 AI Agent 实习与校招的开源工程实战项目**

从 RAG、Agent Loop、MCP 到 Agent Harness：先跑通，再跟做，再读源码，最后交出一个经得起追问的个人项目。

> **从零开始的完整教程**：18 节概念课用浏览器即可阅读，58 节项目实战课按环境阶梯逐步上手（Python 3.11+，Docker 按需）。
> [**打开在线教程站**](https://wenmo-yu.github.io/careerlens/)

[免安装体验案例](https://wenmo-yu.github.io/careerlens/demo-case/) · [四关互动实验](https://wenmo-yu.github.io/careerlens/demo-case/demo/experiments/) · [跑通最小 Agent](examples/tutorials/course/mini_agent/README.md) · [开始学习](tutorials/README.md) · [源码精读 S01–S10](docs/source-reading-guide.md) · [项目改造](tutorials/个人作品/README.md) · [面试准备](tutorials/附/面试问答参考.md)

`Python` · `LangGraph` · `RAG` · `MCP` · `FastAPI` · `Next.js` · `React` · `Tailwind CSS` · `Motion` · `Tauri` · `MIT`

[![Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) [![GitHub Releases](https://img.shields.io/github/v/release/wenmo-yu/careerlens)](https://github.com/wenmo-yu/careerlens/releases) [![MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<table align="center">
  <tr>
    <td align="center"><b>18+58</b><br>节系统课程</td>
    <td align="center"><b>9</b><br>个工程里程碑</td>
    <td align="center"><b>10</b><br>个源码专题</td>
    <td align="center"><b>8</b><br>类改造方向</td>
    <td align="center"><b>39</b><br>项最小 Agent 测试</td>
  </tr>
</table>

</div>

## 为什么值得花时间

如果你正在学 AI Agent、RAG 或大模型应用开发，想从"会调 API"走到"能交付一个完整工程"；或者缺一个能展示技术能力、经得起面试追问的个人项目——CareerLens 提供的是一条完整实践路线，而不是零散笔记。

项目以**职业成长**为真实业务场景，覆盖知识库、混合检索、多 Agent 协作、工具调用、上下文管理、Agent Harness、MCP、任务调度、权限控制与全栈交付。你可以直接体验产品，也可以跟着教程从零实现核心机制，再读完整源码、独立设计新功能。

**不只是学习 Agent，而是能够独立开发 Agent，并讲清楚背后的工程设计。**

系统教程 + 可运行源码 + 架构精读 + 独立改造 + 评测实验 + 面试准备，这六件事在同一个仓库里互相指向，不是拼凑的资源清单。

**适合谁，不适合谁**——先把预期说清楚，比堆功能更有用：

| 适合 | 不适合 |
| --- | --- |
| 准备 AI Agent / LLM 应用方向实习或校招，需要一个能讲清源码的项目 | 想找一键生成简历、岗位推荐的工具（这里是工程学习项目，不是求职产品） |
| 已经会调 API，想补齐检索、运行时、权限与评测能力 | 只想要 prompt 模板，不愿跑代码或读源码 |
| 愿意按固定基线做改造，接受"先有证据，再写简历" | 期待学完就保证面试或录用 |

## 六个能直接用上的学习价值

| 亮点 | 你能得到什么 |
| --- | --- |
| **从零到完整工程的系统教程** | 18 节概念课、58 节贯穿项目课、9 个工程里程碑。不是框架使用笔记，而是围绕同一个真实项目逐层深入，每课产出写进 `state/`，下一课直接读取。 |
| **不需要密钥就能跑通的 Agent** | `mini_agent` 用 5 个源文件讲清模型调用、工具注册、Agent Loop、结果回灌与多轮会话，自带 39 项测试，一行命令离线复跑；还能直接读你 06–08 课写进 `state/` 的证据。 |
| **不止于 RAG 和简单工作流** | 深入 Agent Harness、会话管理、任务恢复、幂等机制、MCP 权限、SSE 事件流与桌面进程通信，学习完整工程里的设计取舍，而不只是跑通 demo。 |
| **打造属于自己的项目** | 8 类开放式改造方向，分基础实践、工程改造、进阶研究三档深度；固定基线、对照实验、作品模板都有要求，而不是让所有人复制同一个项目。 |
| **用测试和实验验证成果** | 合成评测集、数据集指纹、受控变量与前后指标对照，让"我做过"有可复跑的证据，而不是只在简历上写一句话。 |
| **从源码学习走到技术面试** | S01–S10 源码精读路线 + 54 道面试题的回答框架 + 贡献边界说明，帮你把项目讲成设计取舍，而不是功能列表。 |

## 先跑通一个 Agent

不用装数据库、不用配密钥、不用起后端。第一次使用先在 GitHub 点 **Code → Download ZIP**（或 `git clone https://github.com/wenmo-yu/careerlens.git`）并准备 Python 3.11+；命令在仓库根目录运行（Windows 用 `py` 或 `python`，macOS / Linux 用 `python3`）：

```bash
python3 examples/tutorials/course/mini_agent/main.py --question "查一下 Python 证据" --mock
```

默认使用确定性模型 `EchoModel`，无网络、结果可复现；它每轮先调用检索工具，命中时引用 `[evidence_id]` 与原文，没找到证据时明确说无法判断，不会编造。跑完第 06–08 课后加 `--state-dir examples/tutorials/course/state` 即可换成自己的证据。参数说明、真实模型接法与源码逐文件讲解见 [mini_agent 说明](examples/tutorials/course/mini_agent/README.md)。

这一步的意义是：**离开原作者的完整代码，你能不能自己写出一个基本的 Agent？** 能跑通它，再进 58 节主线，你知道每一层在解决什么问题。

想继续把它变成能启动的小应用，走[教学工程桥接](examples/tutorials/course/bridge/README.md)：同一个 Loop 依次加 HTTP、SQLite、检索、SSE、只读 MCP 与容器，B1–B6 每阶段都能单独运行。

## 真实产品长什么样

![CareerLens 职业工作台：当前目标、建议下一步、投递跟进与已整理材料](docs/assets/workbench-overview-ui.jpg)

这是当前 Web 与 Windows 桌面共用的工作台，使用林澈的虚构案例数据。界面统一采用 **Warm Obsidian 全深色设计系统**（暖墨黑底 `#0B0A08`、暖纸白文字、Ember 橙主行动色与青柠证据色），由 Tailwind CSS v4、Radix UI 原语、Motion 交互与本地打包的 Geist 字体构成，离线与桌面端不请求远程字体或 CDN。想不安装先体验，打开[免安装公开案例](https://wenmo-yu.github.io/careerlens/demo-case/demo/)：按六步引导核对证据、判断岗位、调整排期、下载报告和简历，每一步都可以操作或跳过。想动手做决策，再试[四关互动实验](https://wenmo-yu.github.io/careerlens/demo-case/demo/experiments/)——证据判断题、按公式实算的计分实验、开发者视角和 Agent 执行回放。看完整界面截图与组件栈说明，见[界面导览](docs/showcase.md)。

![林澈案例首页：同一份虚构资料贯穿证据、岗位匹配、报告与投递](docs/assets/demo.jpg)

更多界面分区与操作路径见[界面导览](docs/showcase.md)；想复现这些机制，可以从[开发学习中心](https://wenmo-yu.github.io/careerlens/demo-case/learn/)进入课程。

## 学习路线

![CareerLens 学习路线：概念预备、项目主线、源码精读、独立改造](docs/assets/learning-roadmap.svg)

> 需要放大查看时可用[高清 PNG（2×）](docs/assets/learning-roadmap-2x.png)。

| 你的情况 | 从哪进 | 建议节奏 |
| --- | --- | --- |
| 零基础、时间充裕 | [概念篇 C00–C18](tutorials/C00-概念篇导读.md) → [58 课主线](tutorials/README.md) → 结课作品 | 按课号顺序，每编交一个里程碑 |
| 准备实习面试（3–4 周） | 核心机制 → [源码精读](docs/source-reading-guide.md) → [一项改造](tutorials/个人作品/改造任务库.md) | 跳过重复练习，直接选一项做增量 |
| 已有项目基础、想做作品集 | [项目实战路线](tutorials/学习路线选择.md) → A1–A8 选一项做真实增量 | 先固定基线，再动手改 |
| 只想用产品、不学源码 | [产品能力清单](docs/product-capabilities.md) → [本地部署](#本地部署) | 不需要读代码 |

`mini_agent` 可以提前当入门实验，也可以学完 Agent 核心课后再深入；三条路线的完整说明见[学习路线选择](tutorials/学习路线选择.md)。

## 核心技术架构

![CareerLens 核心工程架构：Web 与桌面共享业务 API，三条执行路径共用业务库](docs/assets/architecture-overview.svg)

> 需要放大查看时可用[高清 PNG（2×）](docs/assets/architecture-overview-2x.png)。

同一份业务库之上有三条执行路径：同步 Copilot 问答、结构化后台任务（Run/Step/Event + Worker）、持久 Agent（Scheduler + 每会话 CLI）。生产持久 Agent 在 `backend/app/runtime/agent/`；`agent-runtime/` 是 M0 协议原型，`mini_agent` 是最小教学回路。责任对照见[执行路径与责任](docs/architecture.md#执行路径与责任)。

下面每项技术都配了**技术文档**与**在线教程对应课**：先快速看实现入口，想动手或深挖就直接跳到课程，文档末尾也都有「继续深入」指向下一主题。

| 核心技术 | 你可以深入掌握的内容 | 技术文档 / 源码 | 在线教程 · 对应知识点 |
| --- | --- | --- | --- |
| Agent Loop | 模型调用、工具执行、结果回灌、循环终止 | [mini_agent](examples/tutorials/course/mini_agent/README.md) | [26 从空目录写证据助手](tutorials/26-从空目录写一个证据助手.md) · [28 工具调用](tutorials/28-工具调用把检索函数变成工具.md) |
| LangGraph | 状态图、意图路由、条件分支与业务工作流 | [Agent 与检索](docs/agent-and-retrieval.md) | [27 状态图与路由](tutorials/27-状态图与路由.md) · [29 带证据的答复](tutorials/29-带证据的答复与三道门.md) |
| 混合检索 | Dense + Sparse、RRF、引用回查与本地降级 | [Agent 与检索](docs/agent-and-retrieval.md) | [12 混合检索与 RRF](tutorials/12-混合检索DenseSparse与RRF.md) · [14 引用校验的边界](tutorials/14-引用校验合法ID不等于语义支持.md) |
| 上下文工程 | 会话历史、上下文组织、Checkpoint | [桌面与持久 Agent](docs/desktop-and-agent.md) | [35 Run/Step/Event](tutorials/35-RunStepEvent数据模型.md) · [43 持久角色与会话](tutorials/43-持久角色与会话.md) |
| 多 Agent 协作 | Coordinator、specialist、任务依赖与结果回传 | [后台任务与恢复](docs/phase-3-runtime.md) | [31 Coordinator 与子 Agent](tutorials/31-Coordinator与子Agent.md) · [45 任务树与团队邮箱](tutorials/45-任务树与团队邮箱.md) |
| Agent Harness | CLI、daemon、事件流、进程监督 | [桌面与持久 Agent](docs/desktop-and-agent.md) | [42 模型网关与流式 SSE](tutorials/42-模型网关与流式SSE.md) · [43 持久角色与会话](tutorials/43-持久角色与会话.md) |
| 可靠运行时 | Run、Step、Event、幂等、租约、fencing | [后台任务与恢复](docs/phase-3-runtime.md) | [34 为什么需要 Run](tutorials/34-为什么需要Run长任务不可靠.md) · [36 幂等](tutorials/36-幂等同键返回同任务.md) · [37 租约与 fencing](tutorials/37-Worker租约与fencing.md) |
| MCP 与权限 | 工具准入、白名单、审批、Windows 沙箱 | [接入、MCP 与安全](docs/integrations-and-security.md) | [50 MCP 与 ACP](tutorials/50-MCP服务与ACP对照.md) · [51 连接器准入](tutorials/51-MCP连接器准入.md) · [53 沙箱与攻击矩阵](tutorials/53-AppContainer沙箱与攻击矩阵.md) |
| 评测 | 检索指标、回归测试、对照实验与数据集指纹 | [评测与运维](docs/evaluation-and-operations.md) | [55 做可复跑练习](tutorials/55-做一个别人能复跑的练习.md) · [57 面试题库互链](tutorials/57-面试题库互链.md) |
| 前端体验与设计系统 | Next.js 16、React 19、Tailwind CSS v4、Radix UI 原语、Motion 交互、Lucide 图标、Sonner 通知、cmdk 命令面板、本地 Geist 字体；Warm Obsidian 深色 token、桌面优先布局与减少动效降级 | [界面导览](docs/showcase.md) · [前端源码](frontend/) | [48 把全部接进工作台](tutorials/48-把全部接进工作台.md) · [C18 桌面版与 daemon](tutorials/C18-桌面版与daemon.md) |
| 全栈交付 | FastAPI、Next.js、Tailwind CSS、PostgreSQL、Docker、Tauri | [系统架构](docs/architecture.md) | [49 里程碑 M6 完整演示](tutorials/49-里程碑M6完整产品演示.md) · [54 里程碑 M7 与 daemon](tutorials/54-里程碑M7与daemon托盘.md) |

## 项目主线：58 课，9 个里程碑

课号 01–58 连续，按系统被建造出来的顺序排列。每完成一编交出一个里程碑，产物能被下一编直接使用。

| 编 | 课 | 里程碑 | 交出什么 |
| --- | --- | --- | --- |
| 一 全景 | 01–03 | M0 | 系统图 + 请求链 + 项目骨架 |
| 二 证据地基 | 04–09 | M1 | 带 ID 的可追溯证据库 |
| 三 检索与知识 | 10–17 | M2 | 检索引擎 + Wiki 页 |
| 四 画像与匹配 | 18–25 | M3 | 画像 + 岗位缺口 + 学习排期 |
| 五 Agent 核心 | 26–33 | M4 | 会调工具、带引用、能多轮的助手 |
| 六 可靠运行时 | 34–41 | M5 | Run / 幂等 / SSE / 审批 |
| 七 完整产品 | 42–49 | M6 | 接进工作台的完整分析 |
| 八 受控执行 | 50–54 | M7 | MCP 准入 + 沙箱证据 |
| 九 作品与结课 | 55–58 | M8 | 可复跑练习 + 讲解稿 |

[课程总览](tutorials/README.md) · [从这里开始](tutorials/从这里开始.md) · [在线教程站](https://wenmo-yu.github.io/careerlens/)

<details>
<summary>随手查阅</summary>

- [术语表](tutorials/附/术语表.md) · [常见问题](tutorials/附/常见问题.md) · [面试问答参考](tutorials/附/面试问答参考.md)
- [从这里开始](tutorials/从这里开始.md) · [全部课程目录](tutorials/课程目录.md) · [示例脚本索引](examples/tutorials/README.md)

</details>

## 打造属于自己的项目

58 课结课后，教程不再给你下一课——接下来的问题是：**你想用它解决什么自己的问题？**

[个人作品路线](tutorials/个人作品/README.md)给出一条完整链路：选题 → 建立个人项目与基线 → 设计开发 → 测试验收与效果对比 → 交付展示 → 写进简历。 想先看完整过程，可以读[个性化学习排期改造示范](tutorials/个人作品/示范-个性化学习排期.md)——它是示范而不是可抄的成品。A1–A8 是八类开放式方向，每项都分**教学项目路线**（在 `my-careerlens` 上重建机制）与**完整源码路线**（在 CareerLens 上做真实增量），并按 L1 基础实践 / L2 工程改造 / L3 进阶研究分三档深度。

下表列出 5 个典型方向，A1–A8 的完整任务见[改造任务库](tutorials/个人作品/改造任务库.md)。

| 方向 | 可以做成什么 | 交付物 |
| --- | --- | --- |
| [A1 复杂文档解析与证据导入](tutorials/个人作品/改造任务库.md) | 表格、扫描件、多栏 PDF 的解析与去重策略 | 解析服务、导入诊断、失败样本 |
| [A4 RAG 检索质量优化](tutorials/个人作品/改造任务库.md) | 查询改写、重排或自适应检索，固定评测集对照 | 检索服务、评测脚本、实验报告 |
| [A5 面试复盘 Agent](tutorials/个人作品/改造任务库.md) | 面试问题分析、知识缺口识别、复习任务生成 | Agent 工作流、结构化输出、验收记录 |
| [A6 后台任务可靠性](tutorials/个人作品/改造任务库.md) | 超时、异常退出、重复请求与恢复机制的故障注入 | 故障注入脚本、运行时改造、可靠性报告 |
| [A8 桌面与 MCP 扩展](tutorials/个人作品/改造任务库.md) | 新工具或连接器、受控执行、权限策略与调用链路 | 工具扩展、协议测试、安全边界文档 |

动手前先核对任务库"当前项目已有能力"一列：A2/A3/A6/A8 的基础机制项目里已经实现，完整源码路线要另找增量点。**课程复现 ≠ 独立开发完整产品**，这条路线会讲清边界，完成的真实改造还可以[带回职业档案](tutorials/个人作品/07-把实践成果带回职业档案.md)重新分析。

### 作者示范：两个能直接跑的改造案例

维护者提供两个真实跑过的教学示范（**不是学习者投稿，也不算你的个人贡献**）：[面试复盘闭环](examples/tutorials/course/bridge/cases/interview_review/README.md) 与 [RAG 查询改写对照](examples/tutorials/course/bridge/cases/rag_query_rewrite/README.md)。前者一条命令打印「复盘 → 确认 → 成果 → 画像提案草稿」；后者在固定 5 条合成查询上做单变量对照，聚合 Recall@1 0.80 → 0.80（q4 修好、q5 改写误伤相互抵消），并保留这个「基线对、改造错」的失败例。

```bash
cd examples/tutorials/course/bridge
tmp=$(mktemp -d); BRIDGE_DB="$tmp/case.db" python review_cli.py demo --owner demo-user
```

学习路线：先复跑示范 → 读每份案例里的「上游已有 / 作者示范新增 / 读者需自己实现」表 → 再按[个人作品路线](tutorials/个人作品/README.md)选 A4 或 A5 做自己的增量。

一个能写进简历的个人作品，建议至少具备这样的结构：

```text
my-agent-project/
├── README.md              # 自己的项目介绍与运行方式
├── docs/
│   ├── architecture.md    # 技术架构与设计取舍
│   └── contribution.md    # 上游已有能力 vs 你的增量
├── src/                   # 实际改造代码
├── tests/                 # 自动化测试
├── eval/
│   ├── baseline.json      # 改造前实测结果
│   ├── improved.json      # 改造后实测结果
│   └── comparison.md      # 实验分析
└── LICENSE                # 保留上游 MIT 版权声明
```

简单地 Fork、改个名字、收藏仓库，都不算个人贡献。目标不是"我也用过 CareerLens"，而是"我在它上面做了一个可验证的增量，并能讲清为什么这样设计"。

## 源码精读与面试准备

[源码精读索引 S01–S10](docs/source-reading-guide.md)面向已了解概念、准备中大型 Agent 岗位的读者：每个专题按同样的 10 个问题展开——解决什么问题、在系统中的位置、关键源码阅读顺序、真实实现与教学实现的区别、局限与替代方案、面试可能如何追问。

想验证"我是否真的读懂了"，用 [54 道面试问答参考](tutorials/附/面试问答参考.md)：每题给出回答框架、源码依据与延伸问题，按 A/B/C 档映射到现行课程，不要求全背。

## 功能一览（不读源码也能用）

### 资料导入、档案与画像

- **导入后能找到原文。** 支持文本自述、PDF、DOCX、XLSX、TXT、Markdown、CSV、TSV、另存 HTML 和支持的导出 ZIP。工作台列出可读块和来源位置，也会提示扫描件待 OCR；图片 OCR 和音视频 ASR 可单独配置。
- **开源项目和平台记录也能整理。** 用只读 GitHub 令牌预览仓库并勾选项目，查看 README 摘录、重复项和导入诊断；也支持 B 站和微博导出、手动浏览器采集和公开链接证据卡。 [GitHub 导入指南](docs/github-token-import.md)
- **自己维护档案，再从证据重建画像。** 教育、工作、项目、奖项等经历可以手填，也可以把资料中的名称、职责或成果逐字段合并。画像提供技能矩阵、经历时间线和可展开的证据；导入新材料后会提示是否需要更新画像。

### 比较岗位并跟踪学习

- 收藏、搜索、编辑或移除岗位描述，按原文打开历史分析。选择两到三份有当前分析的岗位并排核对技能组、招聘资格、待核实项与已确认缺口；只核对资格的分析不显示技能分。
- 用每周可投入时间安排练习。可以预览并保存新排期、回看历史版本；学习看板记录实际工时、备注、状态和可回查的成果，重新排期沿用同一份分析和学习记录。 [岗位评分与学习路线](docs/job-matching-and-planning.md)

### 准备面试、简历和报告

- 从已确认经历起草个人简介、自我介绍、STAR 故事和简历。可以调整经历顺序、重写段落、隐藏区块并保存具体版本；简介和自我介绍支持复制或下载 Markdown，简历另外支持可编辑 DOCX。
- 需要时可请求模型建议措辞，再逐条核对是否采用。职业报告把岗位分析、证据来源和下一步行动集中起来，行动建议和备注可以另存版本；工作风格、RIASEC 和大五量表用于自我探索，可自行选择是否附进报告。 [产出与下载](docs/product-capabilities.md#保存与下载)

### 带出处的问答与可恢复 Agent

- **Copilot 与 Wiki。** 可以问「这段经历能证明我做过什么？」并打开答复里的原文，也能把已确认资料整理成可引用的 Wiki 页。
- **持久 Agent。** 继续查看会话和后台任务结果，查已保存的岗位分析、安排专家任务，或让助手起草报告和求职材料。需要写入时先看审批预览。 [桌面与持久 Agent](docs/desktop-and-agent.md)

### 数据边界与导出

- 工作台提供数据导出、删除与审计入口。删除账号返回匿名回执，审计不包含原文；默认案例使用虚构资料，真实资料只保存在你自己的工作区。

完整能力清单见 [产品能力与数据格式](docs/product-capabilities.md)，界面分区见 [界面导览](docs/showcase.md)。

## 仓库结构

```text
careerlens/
├── backend/          FastAPI 业务 API、领域服务、运行时、Agent CLI、MCP
├── frontend/         Next.js 工作台（Web 与 Windows 桌面共用）
├── agent-runtime/     Agent Core M0 原型：Runner 与 JSONL 协议验证（非生产）
├── desktop/          Tauri 2 宿主：托盘、daemon 监督、NSIS 安装包
├── contracts/        机器可读契约：OpenAPI、Runtime、daemon、Agent
├── docs/             技术文档、架构 ADR 与源码精读索引 S01–S10
├── tutorials/        18 节概念课 + 58 节项目课 + 个人作品路线
├── examples/         最小 Agent 与课程练习脚本
├── eval/             合成评测集、基线与对照实验
└── scripts/          冒烟检查、依赖审计与质量门禁
```

`docs/assets/` 只放公开示意图与截图。

## 本地部署

按需要选一种方式，前两种不需要改代码。三档运行组合（demo / learning / full）见 [deploy/profiles](deploy/profiles/README.md)：同一套环境变量，不新增优先级；启动后用 `/api/v1/runtime/status` 的 `runtime_profile` 核对是否真的启用了语义检索，而不是只看配置。

| 方式 | 需要什么 | 适合 |
| --- | --- | --- |
| [免安装公开案例](https://wenmo-yu.github.io/careerlens/demo-case/) | 浏览器 | 先看产品怎么用，不装任何东西 |
| [四关互动实验](https://wenmo-yu.github.io/careerlens/demo-case/demo/experiments/) | 浏览器 | 做证据判断、动态计分、开发者视角与 Agent 回放实验 |
| Docker Compose | Git + Docker Desktop / Engine + Compose v2 | 完整 Web 工作台与 API |
| Windows 安装预览 | Windows x64 | 桌面宿主、托盘与后台任务 |
| 源码构建 | Python 3.11+、Node 22、pnpm 10 | 改代码、跑测试、做二次开发 |


### Web 工作台

准备 Git、Docker Desktop，或 Docker Engine 与 Compose v2。第一次下载项目后，在仓库根目录启动：

```powershell
git clone https://github.com/wenmo-yu/careerlens.git
cd careerlens
docker compose up -d --build
```

默认组合无需密钥即可用上两阶段重排、岗位原文线索核实与持久 Agent（scheduler + 每会话 CLI，离线 Demo 模型）；切到真实语义检索与模型只需套用 [deploy/profiles](deploy/profiles/README.md) 中的 learning / full 模板。

启动后打开 [本机首页](http://localhost:3000/) 进入虚构案例，或直接进[职业工作台](http://localhost:3000/workspace)；接口调试用 [Swagger](http://localhost:8000/docs)。零容器启动、持久 Agent 与模型配置见 [API 与配置](docs/api-and-configuration.md#本地启动)。

### Windows 桌面

可以下载 Windows x64 安装预览，或使用 `main` 源码构建。安装预览随包携带本机服务、Python 和 SQLite，下载后可核对 SHA256；桌面设置可切换本机模型或连接已有的 CareerLens HTTPS 服务。安装包的功能以对应发行标签为准。 [安装与源码指南](desktop/README.md) · [GitHub Releases](https://github.com/wenmo-yu/careerlens/releases)

## 版本与验证

- 最近一次源码发行为 [v0.6.0](https://github.com/wenmo-yu/careerlens/releases/tag/v0.6.0)（2026-12-23），包含 Warm Obsidian 全深色界面重构、文档与截图同步、`mini_agent` 协议修正、教程修订与依赖补丁更新；Windows x64 安装预览使用独立标签 [desktop-v0.6.0-rc.1](https://github.com/wenmo-yu/careerlens/releases/tag/desktop-v0.6.0-rc.1)。变更记录见 [CHANGELOG](CHANGELOG.md)，后续计划见 [ROADMAP](ROADMAP.md)。
- CI 覆盖 API、前端、Agent 运行时、教程门禁、浏览器测试与 Docker 全栈；桌面工作流另验 NSIS 安装、简历导出与重装恢复。[Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) · [Desktop Host](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml) · [Docsify Pages](https://github.com/wenmo-yu/careerlens/actions/workflows/docs-pages.yml)
- 想在本地接真实模型，可用兼容 API 或本机 Ollama：先看 [API 与配置](docs/api-and-configuration.md) 的模型设置，再用 `mini_agent --no-mock` 做一次最小自测；评测方法见 [评测与运维](docs/evaluation-and-operations.md)。
- 部署前在 `backend/` 运行 `python -m app.core.preflight` 检查生产配置，检查项与阻断规则见[部署前预检](docs/api-and-configuration.md#部署前预检)。

## 常见问题

| 问题 | 回答 |
| --- | --- |
| 需要什么基础？ | 概念篇只用浏览器就能读；项目主线建议会 Python 基础与命令行。环境准备集中在[从这里开始](tutorials/从这里开始.md)，每课也标注前置。 |
| 一定要 API Key 吗？ | 不需要。最小 Agent 与本地 Demo 模式使用确定性模型，无网络也能跑；接真实模型是可选进阶，见 [API 与配置](docs/api-and-configuration.md)。 |
| 课程和这个仓库是什么关系？ | 58 课用标准库重建一套教学简化版 `my-careerlens`，讲清机制；完整产品源码（运行时、MCP、桌面、评测）另外精读。课程复现不等于独立开发。 |
| 学完能写进简历吗？ | 可以，但要求真实增量、固定基线与可复跑证据；只读教程、Fork 改名字不算贡献，边界写在[个人作品路线](tutorials/个人作品/README.md)。 |
| 和普通 RAG demo 的区别？ | 三条执行路径、可靠运行时、受控工具执行与可复跑评测，而不是只有一次检索加生成。见[核心架构](#核心技术架构)。 |
| 在哪里提问或反馈？ | 学习卡点用 [Discussions](https://github.com/wenmo-yu/careerlens/discussions)，可复现的缺陷用 Issue 模板；都想先看[常见问题文档](tutorials/附/常见问题.md)。 |

## 参与贡献

不需要写代码也能帮忙：跑一遍教程指出卡点、报告断链或命令失效、提交一个可复跑的错例，都比 Star 更有用。提 Issue 时请附版本、操作步骤、期望结果和脱敏样本。

| 入口 | 适合 |
| --- | --- |
| [教程答疑与讨论](https://github.com/wenmo-yu/careerlens/discussions) | 正在学课程、遇到卡点 |
| [报告问题](https://github.com/wenmo-yu/careerlens/issues/new?template=bug.yml) | 命令失败、文档错误、行为不符 |
| [课程卡点反馈](https://github.com/wenmo-yu/careerlens/issues/new?template=course-blocker.yml) | 某一课跑不通或讲不清 |
| [练习与作品展示](https://github.com/wenmo-yu/careerlens/issues/new?template=project-showcase.yml) | 已完成改造，愿意公开 |
| [Good First Issue](https://github.com/wenmo-yu/careerlens/contribute) | 想获得开源贡献经历 |
| [贡献指南](CONTRIBUTING.md) · [安全问题](SECURITY.md) | 提交 PR 或报告漏洞 |

## 致谢

课程编排参考了 [ai-agents-from-zero](https://github.com/didilili/ai-agents-from-zero) 的「教程 + 源码 + 实战一条线」结构（见[教程总览](tutorials/README.md)）；产品与工程的取舍记录在[架构决策 ADR](docs/adr/README.md)。界面、教程与案例中的人物、岗位和数据均为合成的教学样例。

## 许可

[MIT](LICENSE)。岗位建议与学习排期供个人参考，不构成录用承诺；合成案例中的人物与数据均为虚构。
