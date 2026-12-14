<div align="center">
  <img src="docs/assets/readme-banner.svg" alt="CareerLens：从零构建你的 AI Agent 项目" width="100%">
</div>

<div align="center">

**面向 AI Agent 实习与校招的开源工程实战项目**

从 RAG、Agent Loop、MCP 到 Agent Harness：先跑通，再跟做，再读源码，最后交出一个经得起追问的个人项目。

[**免安装体验案例**](https://wenmo-yu.github.io/careerlens/demo-case/) · [跑通最小 Agent](examples/tutorials/course/mini_agent/README.md) · [开始学习](tutorials/README.md) · [源码精读 S01–S10](docs/source-reading-guide.md) · [项目改造](tutorials/个人作品/README.md) · [面试准备](tutorials/附/面试问答参考.md)

`Python` · `LangGraph` · `RAG` · `MCP` · `FastAPI` · `Next.js` · `Tauri` · `MIT`

[![Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) [![GitHub Releases](https://img.shields.io/github/v/release/wenmo-yu/careerlens)](https://github.com/wenmo-yu/careerlens/releases) [![MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<table align="center">
  <tr>
    <td align="center"><b>18+58</b><br>节系统课程</td>
    <td align="center"><b>9</b><br>个工程里程碑</td>
    <td align="center"><b>10</b><br>个源码专题</td>
    <td align="center"><b>8</b><br>类改造方向</td>
    <td align="center"><b>15</b><br>项最小 Agent 测试</td>
  </tr>
</table>

</div>

## 为什么值得花时间

如果你正在学 AI Agent、RAG 或大模型应用开发，想从"会调 API"走到"能交付一个完整工程"；或者缺一个能展示技术能力、经得起面试追问的个人项目——CareerLens 提供的是一条完整实践路线，而不是零散笔记。

项目以**职业成长**为真实业务场景，覆盖知识库、混合检索、多 Agent 协作、工具调用、上下文管理、Agent Harness、MCP、任务调度、权限控制与全栈交付。你可以直接体验产品，也可以跟着教程从零实现核心机制，再读完整源码、独立设计新功能。

**不只是学习 Agent，而是能够独立开发 Agent，并讲清楚背后的工程设计。**

系统教程 + 可运行源码 + 架构精读 + 独立改造 + 评测实验 + 面试准备，这六件事在同一个仓库里互相指向，不是拼凑的资源清单。

## 六个能直接用上的学习价值

| 亮点 | 你能得到什么 |
| --- | --- |
| **从零到完整工程的系统教程** | 18 节概念课、58 节贯穿项目课、9 个工程里程碑。不是框架使用笔记，而是围绕同一个真实项目逐层深入，每课产出写进 `state/`，下一课直接读取。 |
| **不需要密钥就能跑通的 Agent** | `mini_agent` 用 5 个源文件讲清模型调用、工具注册、Agent Loop、结果回灌与多轮会话，自带 15 项测试，一行命令离线复跑。 |
| **不止于 RAG 和简单工作流** | 深入 Agent Harness、会话管理、任务恢复、幂等机制、MCP 权限、SSE 事件流与桌面进程通信，学习完整工程里的设计取舍，而不只是跑通 demo。 |
| **打造属于自己的项目** | 8 类开放式改造方向，分基础实践、工程改造、进阶研究三档深度；固定基线、对照实验、作品模板都有要求，而不是让所有人复制同一个项目。 |
| **用测试和实验验证成果** | 合成评测集、数据集指纹、受控变量与前后指标对照，让"我做过"有可复跑的证据，而不是只在简历上写一句话。 |
| **从源码学习走到技术面试** | S01–S10 源码精读路线 + 54 道面试题的回答框架 + 贡献边界说明，帮你把项目讲成设计取舍，而不是功能列表。 |

## 先跑通一个 Agent

不用装数据库、不用配密钥、不用起后端。从仓库根目录运行：

```bash
python3 examples/tutorials/course/mini_agent/main.py --question "查一下 Python 证据" --mock
```

默认使用确定性模型 `EchoModel`，无网络、结果可复现；它按问题决定是否调用检索工具，工具结果回灌后给出答复。参数说明、真实模型接法与源码逐文件讲解见 [mini_agent 说明](examples/tutorials/course/mini_agent/README.md)。

这一步的意义是：**离开原作者的完整代码，你能不能自己写出一个基本的 Agent？** 能跑通它，再进 58 节主线，你知道每一层在解决什么问题。

## 真实产品长什么样

![CareerLens 职业工作台：当前目标、建议下一步、投递跟进与已整理材料](docs/assets/workbench-overview-ui.jpg)

这是当前 Web 与 Windows 桌面共用的工作台，使用林澈的虚构案例数据。想不安装先体验，打开[免安装公开案例](https://wenmo-yu.github.io/careerlens/demo-case/demo/)：按六步引导核对证据、判断岗位、调整排期、下载报告和简历，每一步都可以操作或跳过。

更多界面分区与操作路径见[界面导览](docs/showcase.md)；想复现这些机制，可以从[开发学习中心](https://wenmo-yu.github.io/careerlens/demo-case/learn/)进入课程。

## 学习路线

![CareerLens 学习路线：概念预备、项目主线、源码精读、独立改造](docs/assets/learning-roadmap.svg)

| 你的情况 | 从哪进 | 建议节奏 |
| --- | --- | --- |
| 零基础、时间充裕 | [概念篇 C00–C18](tutorials/C00-概念篇导读.md) → [58 课主线](tutorials/README.md) → 结课作品 | 按课号顺序，每编交一个里程碑 |
| 准备实习面试（3–4 周） | 核心机制 → [源码精读](docs/source-reading-guide.md) → [一项改造](tutorials/个人作品/改造任务库.md) | 跳过重复练习，直接选一项做增量 |
| 已有项目基础、想做作品集 | [项目实战路线](tutorials/学习路线选择.md) → A1–A8 选一项做真实增量 | 先固定基线，再动手改 |
| 只想用产品、不学源码 | [产品能力清单](docs/product-capabilities.md) → [本地部署](#本地部署) | 不需要读代码 |

`mini_agent` 可以提前当入门实验，也可以学完 Agent 核心课后再深入；三条路线的完整说明见[学习路线选择](tutorials/学习路线选择.md)。

## 核心技术架构

![CareerLens 核心工程架构：Web 与桌面共享业务 API，三条执行路径共用业务库](docs/assets/architecture-overview.svg)

同一份业务库之上有三条执行路径：同步 Copilot 问答、结构化后台任务（Run/Step/Event + Worker）、持久 Agent（Scheduler + 每会话 CLI）。下面这些技术不是名词，而是各有真实实现、教程与源码入口的模块：

| 核心技术 | 你可以深入掌握的内容 | 入口 |
| --- | --- | --- |
| Agent Loop | 模型调用、工具执行、结果回灌、循环终止 | [mini_agent](examples/tutorials/course/mini_agent/README.md) |
| LangGraph | 状态图、意图路由、条件分支与业务工作流 | [Agent 与检索](docs/agent-and-retrieval.md) |
| 混合检索 | Dense + Sparse、RRF、引用回查与本地降级 | [Agent 与检索](docs/agent-and-retrieval.md) |
| 上下文工程 | 会话历史、上下文组织、Checkpoint | [桌面与持久 Agent](docs/desktop-and-agent.md) |
| 多 Agent 协作 | Coordinator、specialist、任务依赖与结果回传 | [后台任务与恢复](docs/phase-3-runtime.md) |
| Agent Harness | CLI、daemon、事件流、进程监督 | [桌面与持久 Agent](docs/desktop-and-agent.md) |
| 可靠运行时 | Run、Step、Event、幂等、租约、fencing | [后台任务与恢复](docs/phase-3-runtime.md) |
| MCP 与权限 | 工具准入、白名单、审批、Windows 沙箱 | [接入、MCP 与安全](docs/integrations-and-security.md) |
| 评测 | 检索指标、回归测试、对照实验与数据集指纹 | [评测与运维](docs/evaluation-and-operations.md) |
| 全栈交付 | FastAPI、Next.js、PostgreSQL、Docker、Tauri | [系统架构](docs/architecture.md) |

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
<summary>按主题查阅旧版分章教程与配套资料</summary>

- **概念与上手** [八篇概念课](tutorials/旧版/入门/01-什么是Agent与证据.md) · [第一次运行](tutorials/旧版/上手/09-第一次跑起来.md) · [环境与编号](tutorials/旧版/上手/11-环境与编号.md)
- **源码专题** [Agent 基础](tutorials/旧版/Agent基础/README.md) · [证据助手练习](tutorials/旧版/Agent基础/13-从空目录写证据助手.md) · [数据与知识库](tutorials/旧版/数据与知识库/README.md) · [Agent 运行时](tutorials/旧版/Agent运行时/README.md)
- **任务与接入** [后台 Run 与幂等](tutorials/旧版/运行时/35-后台任务Run与幂等.md) · [MCP 服务](tutorials/旧版/接入与边界/38-MCP服务与ACP对照.md) · [受控执行](tutorials/旧版/受控执行/README.md)
- **随手查阅** [术语表](tutorials/附/术语表.md) · [常见问题](tutorials/附/常见问题.md) · [更新记录](tutorials/附/更新记录.md) · [旧编号跳转表](tutorials/附/旧编号跳转表.md)

旧版 57 课只作按主题查阅的参考，现行学习路径以 01–58 主线为准。

</details>

## 打造属于自己的项目

58 课结课后，教程不再给你下一课——接下来的问题是：**你想用它解决什么自己的问题？**

[个人作品路线](tutorials/个人作品/README.md)给出一条完整链路：选题 → 建立个人项目与基线 → 设计开发 → 测试验收与效果对比 → 交付展示 → 写进简历。A1–A8 是八类开放式方向，每项都分**教学项目路线**（在 `my-careerlens` 上重建机制）与**完整源码路线**（在 CareerLens 上做真实增量），并按 L1 基础实践 / L2 工程改造 / L3 进阶研究分三档深度。

| 方向 | 可以做成什么 | 交付物 |
| --- | --- | --- |
| [A1 复杂文档解析与证据导入](tutorials/个人作品/改造任务库.md) | 表格、扫描件、多栏 PDF 的解析与去重策略 | 解析服务、导入诊断、失败样本 |
| [A4 RAG 检索质量优化](tutorials/个人作品/改造任务库.md) | 查询改写、重排或自适应检索，固定评测集对照 | 检索服务、评测脚本、实验报告 |
| [A5 面试复盘 Agent](tutorials/个人作品/改造任务库.md) | 面试问题分析、知识缺口识别、复习任务生成 | Agent 工作流、结构化输出、验收记录 |
| [A6 后台任务可靠性](tutorials/个人作品/改造任务库.md) | 超时、异常退出、重复请求与恢复机制的故障注入 | 故障注入脚本、运行时改造、可靠性报告 |
| [A8 桌面与 MCP 扩展](tutorials/个人作品/改造任务库.md) | 新工具或连接器、受控执行、权限策略与调用链路 | 工具扩展、协议测试、安全边界文档 |

动手前先核对任务库"当前项目已有能力"一列：A2/A3/A6/A8 的基础机制项目里已经实现，完整源码路线要另找增量点。**课程复现 ≠ 独立开发完整产品**，这条路线会讲清边界，完成的真实改造还可以[带回职业档案](tutorials/个人作品/07-把实践成果带回职业档案.md)重新分析。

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

想验证"我是否真的读懂了"，用 [54 道面试问答参考](tutorials/附/面试问答参考.md)：每题给出回答框架、源码依据与诚实边界，按 A/B/C 档映射到现行课程，不要求全背。

## 产品功能（不读源码也能用）

- **资料与档案**：导入文本、PDF、DOCX、XLSX、Markdown、CSV 等，保留可读块与来源位置；从证据重建画像，技能矩阵和经历时间线都能打开原文。
- **岗位与学习**：收藏、搜索、对比两到三份岗位，区分"待核实"与"确认缺口"；按每周可投入时间生成排期，在学习看板记录实际工时与可回查成果。
- **产出与助手**：起草简介、自我介绍、STAR 故事和简历，可导出 Markdown 或 DOCX；Copilot 带引用回答，持久 Agent 支持后台任务、审批与结果回看。
- **数据边界**：默认使用合成案例；真实资料只保存在你自己的工作区，删除与审计入口在工作台内。

完整能力清单见[产品能力与数据格式](docs/product-capabilities.md)，界面分区见[界面导览](docs/showcase.md)。

## 本地部署

**Web 工作台**（需要 Git、Docker Desktop 或 Docker Engine + Compose v2）：

```powershell
git clone https://github.com/wenmo-yu/careerlens.git
cd careerlens
docker compose up -d --build
```

启动后打开 [本机首页](http://localhost:3000/) 进入虚构案例，或直接进[职业工作台](http://localhost:3000/workspace)；接口调试用 [Swagger](http://localhost:8000/docs)。零容器启动、持久 Agent 与模型配置见 [API 与配置](docs/api-and-configuration.md#本地启动)。

**Windows 桌面**：可下载 x64 安装预览（未签名，功能以对应发行标签为准），或用 `main` 源码构建。安装预览随包携带本机服务、Python 与 SQLite，设置里可以切换本机模型或连接已有服务。见 [安装与源码指南](desktop/README.md) 与 [Releases](https://github.com/wenmo-yu/careerlens/releases)。

## 版本与验证

- 最近一次源码发行为 [v0.5.0](https://github.com/wenmo-yu/careerlens/releases/tag/v0.5.0)（2026-12-02）；其后的教程修订、`mini_agent` 协议修正与首页改版已合入 `main`，尚未另发版本。变更记录见 [CHANGELOG](CHANGELOG.md)。
- CI 覆盖 API、前端、Agent 运行时、教程门禁、浏览器测试与 Docker 全栈；桌面工作流另验 NSIS 安装、简历导出与重装恢复。[Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) · [Desktop Host](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml) · [Docsify Pages](https://github.com/wenmo-yu/careerlens/actions/workflows/docs-pages.yml)
- **诚实边界**：仓库内的测试与门禁证明代码基线稳定，不代表真人独立试学、真实模型回答质量或 OCR/ASR 效果已经验收；这些项目在文档中标注为待验证，而不是写成已完成。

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

## 许可

[MIT](LICENSE)。岗位建议与学习排期供个人参考，不构成录用承诺；合成案例中的人物与数据均为虚构。
