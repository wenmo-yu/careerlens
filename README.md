<div align="center">

# CareerLens

**把项目经历整理成可回查的证据，再用它做岗位选择、学习计划和求职材料。**

[快速开始](#快速开始) · [界面展示](#界面展示) · [Windows 桌面](desktop/README.md) · [技术文档](docs/README.md) · [58 课源码实践](https://wenmo-yu.github.io/careerlens/)

[![Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml)
[![GitHub Releases](https://img.shields.io/github/v/release/wenmo-yu/careerlens)](https://github.com/wenmo-yu/careerlens/releases)
[![MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

一份简历能证明哪些能力？两个岗位哪个更适合现在投？下周六小时该练什么？CareerLens 把资料、岗位原文和你的判断留在同一个工作台。看完结论后还能展开原文，知道它来自哪段经历、哪条招聘要求或哪项自评。

可以用它准备投递和面试，也可以从零复刻一条完整的应用链路。Web 和 Windows 复用工作台。首次运行用 Demo 模式与虚构材料即可，进阶可接兼容 API 或本机 Ollama。

## 界面展示

![CareerLens 首页与工作台预览](docs/assets/overview.jpg)

**岗位匹配与学习。** 逐项查看招聘要求的证据，区分部分支持、待核实与已确认缺口。保存两到三份岗位后，可以对照技能组覆盖、资格和学习投入。学习看板记录预计时间、实际工时与提交成果。

![数据分析与数据工程两份岗位的技能证据、待核实项和学习时间](docs/assets/saved-job-comparison.jpg)

**面试与投递材料。** 从手填档案或已确认的项目经历起草简介、自我介绍、STAR 故事和简历。可以编辑正文、调整区块顺序、隐藏不想展示的内容，并导出指定版本。简历可下载为可编辑 DOCX。

![我的产出页面，显示所选项目及已保存的简历版本与下载入口](docs/assets/resume-workbench.jpg)

**可恢复的职业 Agent。** 在对话里查证据、对比已存分析、创建报告草稿。离开再打开时，从已保存的会话和任务状态继续。写入前先核对审批预览。 [查看工作台、报告与 Agent 的完整截图](docs/showcase.md)

## 用一份项目经历走一遍

以虚构学生林澈为例。林澈用 Python 和 SQL 做过销售数据质量检查，想比较数据分析实习和数据工程实习。第一份 JD 要求 Python 或 SQL，第二份另外写了 Docker，还列出了学历条件。

| 操作 | 在工作台看到什么 |
| --- | --- |
| 上传简历或粘贴「我用 Python 和 SQL 核对三类销售记录」 | 展开证据正文和来源，再用现有资料重建画像。导入新材料后能看到画像是否需要更新。 |
| 从项目资料选取名称、职责或成果 | 逐项勾选字段，可新建档案条目，也可合并到已有经历。原来的职责与成果能保留。 |
| 收藏两份 JD，分别分析后比较 | Python 或 SQL 作为一组要求。缺少 Docker 证据时先显示待核实。学历条件单列，只有资格条件的岗位不显示技能分。 |
| 核对缺口并安排每周六小时 | 明确确认尚不会的技能后，再安排练习和预期作品。做完可记录实际小时、状态、备注和成果证据。 |
| 从已确认经历编辑输出 | 针对目标岗位调整简历顺序，将特定版本导出为 Markdown 或 DOCX，再从同一经历整理一段 STAR 面试回答。 |

需要解释岗位选择时，可保存一份包含证据目录和行动建议的职业报告。工作风格、RIASEC 和大五测评可单独做自我探索，由用户选择是否附进报告。技能匹配使用画像证据和本次明确申报的条件。

## 功能一览

| 我想做什么 | 能保存或带走什么 |
| --- | --- |
| 盘点已有资料 | PDF、DOCX、XLSX、TXT、Markdown、CSV、TSV、另存 HTML 和支持的导出 ZIP。证据卡保留原文和位置。 |
| 整理开源项目 | 提供只读 GitHub 令牌，先预览再勾选。保存仓库元数据、README 摘录和各仓库导入结果。 |
| 补充实践记录 | 支持 B 站和微博导出、手动浏览器采集及公开链接证据卡。扫描件可看到待 OCR 状态，图片 OCR 和音视频 ASR 按需配置。 |
| 管理岗位与学习 | 搜索、编辑或移除收藏，重新打开历史分析，比较当前岗位结果，恢复已保存的学习进度。 |
| 准备面试与投递 | 保存个人简介、面试自我介绍、STAR 故事和简历。简介及自我介绍支持复制、Markdown，简历另支持 DOCX。 |
| 深挖问题和证据 | Copilot、Wiki 与持久 Agent 提供带出处的答复、任务结果、审批和会话历史。 |

数据格式、操作入口和下载方式详见 [产品能力清单](docs/product-capabilities.md)。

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

## 跟着源码做一遍

课程用 58 课和 9 个里程碑搭建自己的 `my-careerlens`。先在浏览器做一道三分钟证据判断题，再按顺序完成证据库、检索与 Wiki、岗位匹配、Agent、Run 恢复、受控执行和结课作品。每个里程碑都有可以保留下来的代码或验收产物。 [零安装入口](tutorials/从这里开始.md) · [完整课程目录](tutorials/README.md) · [在线阅读](https://wenmo-yu.github.io/careerlens/)

| 想读什么 | 从哪里开始 |
| --- | --- |
| 证据怎么支持画像、岗位和学习计划 | [证据生命周期](docs/data-and-evidence.md) · [岗位评分与排期](docs/job-matching-and-planning.md) |
| Copilot、Agent 与工具权限怎么配合 | [Agent 与检索](docs/agent-and-retrieval.md) · [桌面与持久 Agent](docs/desktop-and-agent.md) |
| 如何接入客户端、跑测试或排障 | [技术文档导航](docs/README.md) · [接入与安全](docs/integrations-and-security.md) · [评测与运维](docs/evaluation-and-operations.md) |

Web 采用 Next.js，Windows 宿主采用 Tauri，业务接口由 FastAPI 提供。LangGraph 编排同步 Copilot，后台 Worker 与持久 Agent 分别处理任务和会话。完整部署使用 PostgreSQL 和 Qdrant，本机桌面工作区可使用 SQLite 和本地检索。 [架构说明与源码入口](docs/architecture.md)

## 版本与验证

- `main` 提供当前 Web、Windows 源码和技术文档。Windows 安装预览使用独立的 `desktop-v*` 标签。 [变更记录](CHANGELOG.md) · [发行列表](https://github.com/wenmo-yu/careerlens/releases)
- CI 覆盖 API、前端、Agent 运行时、浏览器测试和 Docker 全栈。桌面工作流另验 NSIS 安装、简历导出、重装与本机数据恢复。 [Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) · [Desktop Host](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml)

## 参与贡献

欢迎提供可复跑的错例、教程断链或更好的练习。提 Issue 时请附版本、操作步骤、期望结果和脱敏样本。 [贡献指南](CONTRIBUTING.md) · [Issues](https://github.com/wenmo-yu/careerlens/issues) · [安全问题报告](SECURITY.md)

许可证为 [MIT](LICENSE)。岗位建议供个人参考。
