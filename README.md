<div align="center">
  <img src="docs/assets/readme-banner.svg" alt="CareerLens：从零构建你的 AI Agent 项目" width="100%">
</div>

<div align="center">

**本地优先、可追溯证据的个人职业决策与持久 Agent 工作台**

从证据库、混合检索与画像，到岗位匹配、求职材料和可靠 Agent 运行时；也可按 18+58 节项目课从零搭建自己的版本。

[免安装体验案例](https://wenmo-yu.github.io/careerlens/demo-case/) · [在线教程站](https://wenmo-yu.github.io/careerlens/) · [技术文档](docs/README.md) · [真实模型验证报告](docs/validation-report.md)

`Python` · `FastAPI` · `LangGraph` · `SQLAlchemy` · `Qdrant` · `Next.js` · `React` · `Tailwind CSS` · `Tauri` · `MIT`

[![Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml/badge.svg?branch=main)](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) [![Releases](https://img.shields.io/github/v/release/wenmo-yu/careerlens)](https://github.com/wenmo-yu/careerlens/releases) [![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

## 这是什么

CareerLens 以“林澈求职”的虚构案例贯穿全部功能：先把简历、项目、自述变成**能回查原文的 Evidence**，再形成画像、岗位匹配、学习排期与报告；把高风险写入放在人工审批之后，用 Run / Step / Event、租约、幂等与事件流支撑可恢复的后台 Agent。

- **主线产品**：证据库 → 检索与引用校验 → 画像 → 岗位匹配与学习排期 → Copilot 与持久 Agent → Web/Windows 工作台。
- **教学路线**：18 节概念课 + 58 节贯穿项目课，以及一个 5 文件、离线可跑的 `mini_agent`。
- **实验扩展**：多 Agent 委派 / Skill、外部 MCP 连接器、AppContainer 沙箱、计划与持久角色、浏览器采集器。默认关闭或单独配置，不计入主线承诺。
- **不是**：通用聊天机器人、自主多 Agent 平台、一键改简历或保证面试通过的工具。案例人物、岗位和数据均为合成样例；模型与检索的默认配置是确定性演示模式。

## 三条使用路径

| 你想做什么 | 从哪开始 | 需要什么 |
| --- | --- | --- |
| 先看产品能做什么 | [免安装公开案例](https://wenmo-yu.github.io/careerlens/demo-case/) · [四关互动实验](https://wenmo-yu.github.io/careerlens/demo-case/demo/experiments/) | 浏览器 |
| 先跑通一个最小 Agent | [mini_agent](examples/tutorials/course/mini_agent/README.md)：`python3 examples/tutorials/course/mini_agent/main.py --question "查一下 Python 证据" --mock` | Python 3.11+ |
| 按项目课动手 / 读源码 | [从这里开始](tutorials/从这里开始.md) · [课程总览](tutorials/README.md) · [源码精读 S01–S10](docs/source-reading-guide.md) | 按线路选择 |

## 真实效果与验证（演示 ≠ 效果）

仓库把“确定性回归”“真实模型观察”“部署配置检查”分开记录，不把合成分数或最长模型输出当作真实能力：

| 验证 | 怎么跑 | 记录 |
| --- | --- | --- |
| 合成回归门禁 | 后端 `python -m app.evaluation.cli --dataset app/evaluation/dev_benchmark_v3.json --baseline ../eval/baselines/careerlens-dev-benchmark-v3.json` | [评测与运维](docs/evaluation-and-operations.md) · [eval/README](eval/README.md) |
| Copilot 真实模型小样本 | `backend/.venv/Scripts/python.exe eval/real_model_eval.py --provider local --base-url http://127.0.0.1:11434/v1 --model qwen2.5:3b --api-key ollama` | [真实模型验证报告](docs/validation-report.md) · [固定用例](eval/cases/career_copilot_golden_v1.json) |
| 部署前预检 | `cd backend && python -m app.core.preflight`（输出错误/提示，不打印密钥） | [部署前预检](docs/api-and-configuration.md#部署前预检) |
| CI | Quality Gate、Docsify Pages、Desktop Host 分别验证后端/前端、文档站与 Windows 桌面构建 | [Actions](https://github.com/wenmo-yu/careerlens/actions) |

说明：CI 使用 `AI_PROVIDER=demo` / `RETRIEVAL_PROVIDER=hash`，保证离线稳定；真实模型报告是固定合成案例上的 L2/L3 观察，不是用户准确率或线上 SLO。当前报告公开了失败样例与延迟，重跑命令随报告保存。

## 核心技术架构

![CareerLens 核心工程架构：Web 与桌面共享业务 API，三条执行路径共用业务库](docs/assets/architecture-overview.svg)

同一业务库上有三条执行路径：同步 Copilot 问答、结构化后台任务（Run/Step/Event + Worker）、持久 Agent（Scheduler + 每会话 CLI）。生产持久 Agent 在 `backend/app/runtime/agent/`；`agent-runtime/` 只是 M0 协议原型，`mini_agent` 是教学最小回路。

核心设计：证据与引用可回查（引用 ID 合法 ≠ 语义支持）；两存储分工（业务事实在 PostgreSQL/SQLite，向量检索在 Qdrant 且可回退本地）；写工具 **审批 + 幂等账本 + 失败核对**；持久 Agent 用租约、fencing、runtime generation 与事件游标恢复；每用户并发上限与公平领取避免单一团队占满全局槽位。详见[系统架构](docs/architecture.md) 与[桌面与持久 Agent](docs/desktop-and-agent.md)。

## 界面与主线

![CareerLens 职业工作台：目标、建议、投递与已整理材料](docs/assets/workbench-overview-ui.jpg)

界面使用 Warm Obsidian 全深色体系（Tailwind CSS v4、Radix 原语、Motion、Geist 字体），桌面优先。完整截图见[界面展示](docs/showcase.md)。

| 主线 | 内容 | 入口 |
| --- | --- | --- |
| 概念与学习 | 18 节概念课 + 58 节项目课 + 8 类改造方向 | [教程站](https://wenmo-yu.github.io/careerlens/) · [从这里开始](tutorials/从这里开始.md) |
| 源码与面试 | 10 个源码专题 + 54 道面试问答 | [源码精读](docs/source-reading-guide.md) · [面试问答参考](tutorials/附/面试问答参考.md) |
| 产品说明 | 能力、数据格式、评分口径、导出与边界 | [文档首页](docs/README.md) · [产品能力](docs/product-capabilities.md) |

## 本地部署

先看[三种体验路径](docs/version-and-access.md)：免安装案例、Docker Compose、Windows 安装预览或源码构建。多数本地体验不需要 API Key。

```bash
git clone https://github.com/wenmo-yu/careerlens.git
cd careerlens
docker compose up -d --build
```

打开 <http://localhost:3000/>（工作台）或 <http://localhost:8000/docs>（API）。部署组合见 [deploy/profiles](deploy/profiles/README.md)；本地零容器启动、Ollama 真实模型接法与配置项见 [API 与配置](docs/api-and-configuration.md#本地启动)。

**部署到生产前**：先复制 `.env.production.example` 为 `.env`，填入真实密钥并运行：

```bash
cd backend
python -m app.core.preflight
```

预检会检查 `APP_ENV=production`、鉴权与强口令、`AUTO_CREATE_SCHEMA`、`MCP_AUTH_MODE`、HTTPS CORS、模型/Qdrant 密钥、Agent 运行时与沙箱组合；错误返回非零退出码。开发模式下的演示配置也会在预检、启动日志和设置页明确提示，不会被伪装成生产就绪。

## 仓库结构

```text
backend/          FastAPI 业务 API、领域服务、检索、持久 Agent、MCP
frontend/         Next.js 工作台（Web 与 Windows 桌面共用）
desktop/          Tauri 2 宿主、托盘、daemon 监督与安装包
agent-runtime/    Agent Core M0 原型（拓扑/协议参考，非生产）
contracts/        OpenAPI、运行时/多 Agent/角色等机器可读契约
eval/             确定性与真实模型评测脚本、固定用例、基线与结果
docs/             技术文档、ADR、验证报告与源码精读
tutorials/        概念预备篇、项目主线与归档旧教程
examples/         最小 Agent、教学桥接与课程练习
scripts/          质量门禁、教程检查与部署辅助
deploy/           Docker profile 示例
```

旧版分章教程冻结归档在 [`tutorials/旧版/`](tutorials/旧版/README.md)，不再出现在默认站点导航与构建产物中；从[技术文档](docs/README.md)和[课程总览](tutorials/README.md)进入现行资料。

## 常见问题

| 问题 | 回答 |
| --- | --- |
| 需要 API Key 吗？ | 不需要。默认 Demo/离线路径可跑通；真实模型是可选验证，见[真实模型验证报告](docs/validation-report.md)。 |
| 课程复现等于独立开发吗？ | 不等于。课程教机制，[个人作品路线](tutorials/个人作品/README.md)要求固定基线、真实增量与可复跑证据。 |
| 旧教程还能看吗？ | 能作为历史参考，见[旧版归档说明](tutorials/旧版/README.md)；内容冻结，不再与当前源码同步。 |
| 在哪里反馈？ | [Discussions](https://github.com/wenmo-yu/careerlens/discussions) 讨论学习卡点；[Issues](https://github.com/wenmo-yu/careerlens/issues) 报告可复现缺陷。 |

## 参与贡献与许可

不需要写代码也能帮忙：跑一遍教程指出卡点、报告断链或提供可复跑错例。提交问题请附版本、操作步骤、期望与实际结果；贡献流程见 [CONTRIBUTING](CONTRIBUTING.md)，安全问题见 [SECURITY](SECURITY.md)。详细变更见 [CHANGELOG](CHANGELOG.md)（历史版本在 [归档](docs/changelog/archive.md)）。

[MIT](LICENSE)。岗位建议与学习排期供个人参考，不构成录用承诺；案例人物、岗位与数据均为虚构。
