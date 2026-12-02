<div align="center">

# CareerLens

**带证据的职业规划工作台。把简历、项目和招聘要求放在一起，比较岗位、安排学习、准备投递。**

[快速开始](#快速开始) · [功能一览](#功能一览) · [教程目录](#教程目录) · [Windows 桌面](desktop/README.md) · [技术文档](docs/README.md)

[![Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml)
[![GitHub Releases](https://img.shields.io/github/v/release/wenmo-yu/careerlens)](https://github.com/wenmo-yu/careerlens/releases)
[![MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

准备投递时，一段项目经历可以用在不同地方。先核对它支持哪些岗位要求，再为缺口安排练习，也可以把其中一段职责写进简历或面试回答。CareerLens 在同一个工作台保留原始资料、分析过程和已保存的材料版本，方便回到当时的依据。

Web 和 Windows 共用工作台，可用内置虚构案例在 Demo 模式下试跑，进阶可接兼容 API 或本机 Ollama。如果想学它如何实现，可以沿 58 课搭建自己的 `my-careerlens`。 [在线教程](https://wenmo-yu.github.io/careerlens/)

启动后点击工作台右上角的「案例实操」。林澈的画像和样例岗位已经准备好，可以修改每周学习时间、查看新版八章报告，再到「档案与产出」下载示例简历。退出后会回到自己的工作区。 [新版工作台导览](docs/showcase.md)

## 用一份项目经历走一遍

林澈做过一项销售数据质量检查，用 Python 检查缺失值和重复项，再用 SQL 核对三类销售记录。他把项目经历存入档案，重建画像，然后比较数据分析实习和数据工程实习。

第一份岗位把「Python 或 SQL」列为一组选项，第二份还有 Docker 要求。没有相应资料时，Docker 会先列为待核实。林澈确认自己尚未掌握后，分析才把它列为确认缺口。两份岗位的学历要求分别核对。这个虚构案例中，工作台给出的已排期练习分别是 9 小时和 27 小时。

![同一份合成资料对比两个岗位，分别列出技能组、待核实项、确认缺口与预计学习时间](docs/assets/saved-job-comparison.jpg)

有了这个对照，林澈可以先用已有的核对经历准备数据分析岗位的简历，再为数据工程岗位安排一次容器打包练习。做完后记录实际工时和成果，后续可以重新分析，回看差距有没有变化。 [更多界面与操作示例](docs/showcase.md)

## 功能一览

### 资料、档案与画像

- **导入后能找到原文。** 支持文本自述、PDF、DOCX、XLSX、TXT、Markdown、CSV、TSV、另存 HTML 和支持的导出 ZIP。工作台列出可读块和来源位置，也会提示扫描件待 OCR。图片 OCR 和音视频 ASR 可单独配置。
- **开源项目和平台记录也能整理。** 用只读 GitHub 令牌预览仓库并勾选项目，查看 README 摘录、重复项和导入诊断。也支持 B 站和微博导出、手动浏览器采集和公开链接证据卡。 [GitHub 导入指南](docs/github-token-import.md)
- **自己维护档案，再从证据重建画像。** 教育、工作、项目、奖项等经历可以手填，也可以把资料中的名称、职责或成果逐字段合并。画像提供技能矩阵、经历时间线和可展开的证据。导入新材料后会提示是否需要更新画像。

### 比较岗位并跟踪学习

- 收藏、搜索、编辑或移除岗位描述，按原文打开历史分析。选择两到三份有当前分析的岗位并排核对技能组、招聘资格、待核实项与已确认缺口。只核对资格的分析不显示技能分。
- 用每周可投入时间安排练习。查看本地职业方向与课程建议，在学习看板记录实际工时、备注、状态和可回查的成果。刷新后可以继续更新同一份计划。 [岗位评分与学习路线](docs/job-matching-and-planning.md)

### 准备面试、简历和报告

- 从已确认经历起草个人简介、自我介绍、STAR 故事和简历。可以调整经历顺序、重写段落、隐藏区块并保存具体版本。简介和自我介绍支持复制或下载 Markdown，简历另外支持可编辑 DOCX。需要时可请求模型建议措辞，再逐条核对是否采用。
- 职业报告把岗位分析、证据来源和下一步行动集中起来，行动建议和备注可以另存版本。工作风格、RIASEC 和大五量表用于自我探索，可自行选择是否附进报告。 [产出与下载](docs/product-capabilities.md#保存与下载)

### 带出处的问答与可恢复 Agent

- **Copilot 与 Wiki。** 可以问「这段经历能证明我做过什么？」并打开答复里的原文。也能把已确认资料整理成可引用的 Wiki 页。
- **持久 Agent。** 继续查看会话和后台任务结果，查已保存的岗位分析、安排专家任务，或让助手起草报告和求职材料。需要写入时先看审批预览。工作台还提供数据导出、删除与审计入口。 [桌面与持久 Agent](docs/desktop-and-agent.md) · [产品能力清单](docs/product-capabilities.md)

## 快速开始

### Web 工作台

准备 Git 和 Docker Desktop，也可使用 Docker Engine 与 Compose v2。第一次下载项目后，在仓库根目录启动。

```powershell
git clone https://github.com/wenmo-yu/careerlens.git
cd careerlens
docker compose up -d --build
```

1. 打开 [本机首页](http://localhost:3000/) 并进入虚构案例，先看一份合成材料如何变成画像和岗位判断。
2. 打开 [职业工作台](http://localhost:3000/workspace)。个人表单初始为空，可以粘贴一段经历、上传文档，或直接填档案试做简历。
3. 用 [Swagger](http://localhost:8000/docs) 查请求与响应。需要零容器、启用持久 Agent 或改模型时，按 API 指南选择对应启动路径。 [API 与配置](docs/api-and-configuration.md#本地启动)

### Windows 桌面

可以下载 Windows x64 安装预览，或使用 `main` 源码构建。安装预览随包携带本机服务、Python 和 SQLite，下载后可核对 SHA256。桌面设置可切换本机模型或连接已有的 CareerLens HTTPS 服务。安装包的功能以对应发行标签为准。 [安装与源码指南](desktop/README.md) · [GitHub Releases](https://github.com/wenmo-yu/careerlens/releases)

## 教程目录

从一道三分钟的证据判断题开始。58 课按九个里程碑搭建自己的 `my-careerlens`，每一编都能留下可复用的代码、数据或验收产物。初次学习按表格顺序阅读，查技术点可以直接跳到对应一编。 [从这里开始](tutorials/从这里开始.md) · [完整学习路线](tutorials/README.md) · [在线教程](https://wenmo-yu.github.io/careerlens/)

| 课程 | 这一编会学什么 | 读完能交出什么 |
| --- | --- | --- |
| [01–03 · 系统全景](tutorials/01-一张图看懂CareerLens.md) | 跟一条请求走过页面、后台和数据库，从浏览器做第一批练习 | 请求链讲解和项目骨架 |
| [04–09 · 证据地基](tutorials/04-为什么收藏教程不能证明部署过.md) | 区分线索与能力证据，解析文件、分块、去重并保留来源 | 可按 ID 查原文的证据库 |
| [10–17 · 检索与知识](tutorials/10-相似不等于支持.md) | 从相似度和混合检索走到引用核对、Wiki 编译与版本 | 带引用的检索结果和 Wiki 页 |
| [18–25 · 画像与匹配](tutorials/18-从证据重建画像.md) | 聚合画像、拆分岗位要求、区分缺口与待核实，并安排实践 | 一份岗位分析和有交付物的学习计划 |
| [26–33 · Agent 核心](tutorials/26-从空目录写一个证据助手.md) | 从空目录编写证据助手，接上工具调用、会话、引用和子 Agent | 能查资料并继续多轮对话的助手 |
| [34–41 · 可靠运行时](tutorials/34-为什么需要Run长任务不可靠.md) | 用 Run、幂等、SSE 和审批把长任务接进可恢复的运行时 | 能续看进度并核对审批的任务链 |
| [42–49 · 完整产品](tutorials/42-模型网关与流式SSE.md) | 接入模型网关、团队任务与工作台，把分析结果接回界面 | 可演示的完整产品流程 |
| [50–54 · 受控执行](tutorials/50-MCP服务与ACP对照.md) | 区分 MCP 与 ACP，核对 MCP 准入、Windows 沙箱与 daemon | 一套受控工具调用的验收记录 |
| [55–58 · 作品与结课](tutorials/55-做一个别人能复跑的练习.md) | 整理合成材料、复跑步骤、讲解稿和边界说明 | 别人能照着运行的结课作品 |

<details>
<summary>按主题查阅原分章教程与配套资料</summary>

- **概念与上手** [八篇概念课入口](tutorials/旧版/入门/01-什么是Agent与证据.md) · [第一次运行](tutorials/旧版/上手/09-第一次跑起来.md) · [环境与编号](tutorials/旧版/上手/11-环境与编号.md) · [准备 Python](tutorials/旧版/上手/12-Python准备.md)
- **源码专题** [Agent 基础](tutorials/旧版/Agent基础/README.md) · [证据助手练习](tutorials/旧版/Agent基础/13-从空目录写证据助手.md) · [数据与知识库](tutorials/旧版/数据与知识库/README.md) · [Agent 运行时](tutorials/旧版/Agent运行时/README.md)
- **任务与接入** [后台 Run 与幂等](tutorials/旧版/运行时/35-后台任务Run与幂等.md) · [MCP 服务](tutorials/旧版/接入与边界/38-MCP服务与ACP对照.md) · [受控执行](tutorials/旧版/受控执行/README.md)
- **操作练习** [配置真实模型](tutorials/旧版/接入与边界/39-真实模型与一致性服务器.md) · [自陈测评](tutorials/旧版/画像与成长/53-自陈测评与约束.md) · [可回查画像](tutorials/旧版/画像与成长/54-导入与可回查画像.md) · [岗位对比与学习计划](tutorials/旧版/画像与成长/55-岗位对比与学习计划.md)
- **随手查阅** [术语表](tutorials/附/术语表.md) · [常见问题](tutorials/附/常见问题.md) · [教程更新记录](tutorials/附/更新记录.md) · [旧编号跳转表](tutorials/附/旧编号跳转表.md) · [贯穿项目与练习](examples/tutorials/course/README.md)

</details>

## 技术栈

| 想读什么 | 从哪里开始 |
| --- | --- |
| 证据怎么支持画像、岗位和学习计划 | [证据生命周期](docs/data-and-evidence.md) · [岗位评分与排期](docs/job-matching-and-planning.md) |
| Copilot、Agent 与工具权限怎么配合 | [Agent 与检索](docs/agent-and-retrieval.md) · [桌面与持久 Agent](docs/desktop-and-agent.md) |
| 如何接入客户端、跑测试或排障 | [技术文档导航](docs/README.md) · [接入与安全](docs/integrations-and-security.md) · [评测与运维](docs/evaluation-and-operations.md) |

| 技术 | 在项目里的用途 |
| --- | --- |
| Next.js 16 · React · Tauri 2 | Web 与 Windows 共用工作台，桌面增加托盘、自启与系统通知。 |
| FastAPI · SQLAlchemy · Alembic | 业务 API、鉴权、事务与迁移。完整部署使用 PostgreSQL，桌面本机可用 SQLite。 |
| LangGraph · Qdrant · RRF | Copilot 意图路由、混合检索、Wiki 和引用回查，支持本地检索降级。 |
| Python Agent CLI · Runtime JSONL · SSE | 保留会话、事件、审批与工具结果，支持断线续看。TypeScript Agent Core 提供协议原型与测试。 |
| MCP · Windows AppContainer | 客户端工具接入与桌面受控执行，按权限启用外部只读工具。 |
| GitHub Actions · Docsify · Prometheus | 自动验证、在线课程与运行指标。 |

[架构说明与源码入口](docs/architecture.md)

## 版本与验证

- `main` 提供当前 Web、Windows 源码和技术文档。Windows 安装预览使用独立的 `desktop-v*` 标签。 [变更记录](CHANGELOG.md) · [发行列表](https://github.com/wenmo-yu/careerlens/releases)
- [v0.5.0 源码发行](https://github.com/wenmo-yu/careerlens/releases/tag/v0.5.0)包含岗位收藏与对比、求职材料、持久 Agent 和完整课程主线。已有数据的用户请先阅读[升级与回退说明](CHANGELOG.md#从-v040-升级与回退)。 [技术文档](docs/README.md)
- CI 覆盖 API、前端、Agent 运行时、浏览器测试和 Docker 全栈。桌面工作流另验 NSIS 安装、简历导出、重装与本机数据恢复。在线课程使用单独的部署工作流。 [Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) · [Desktop Host](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml) · [Docsify Pages](https://github.com/wenmo-yu/careerlens/actions/workflows/docs-pages.yml) · [评测口径](docs/evaluation-and-operations.md)
- 本地启动后，可在 PowerShell 运行 `./scripts/docker-smoke.ps1`，用一次性合成数据检查 API、后台 Worker 和 MCP。 [本地验证步骤](docs/api-and-configuration.md#验证)

## 参与贡献

欢迎提供可复跑的错例、教程断链或更好的练习。提 Issue 时请附版本、操作步骤、期望结果和脱敏样本。 [贡献指南](CONTRIBUTING.md) · [Issues](https://github.com/wenmo-yu/careerlens/issues) · [安全问题报告](SECURITY.md)

## 许可

[MIT](LICENSE)。岗位建议供个人参考。
