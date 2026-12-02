# C18 · Windows 桌面、Tauri 与 daemon：源码版怎么跑起来

**只用浏览器。** 阅读约 14–18 分钟。学完你能说清 Web 版和 Windows 桌面版的关系、为什么多了一个 daemon 进程、以及"源码版启动"和"安装包发布"的区别——尤其是本项目**不发布真实安装产品**这条边界。

## 网页版已经能用，为什么还要桌面版

前面所有概念都可以在浏览器里体验：打开工作台，导入材料，看报告，问问题。那 Windows 桌面版多做了什么？

答案不是"功能更多"，而是**多了对本机资源的合法管理**：

| 能力 | Web 版 | Windows 桌面版 |
| --- | --- | --- |
| 界面 | 浏览器 | Tauri 窗口（同一个 Next.js 工作台） |
| 业务 API | Docker 里的 FastAPI | 本机的 FastAPI |
| 本机文件读写 | 受浏览器沙箱限制 | 通过受控文件 broker |
| 进程监督 | Docker Compose 管 | daemon 管本机 API/Worker/scheduler |
| 托盘、开机自启、系统通知 | 无 | 有 |

关键一句：**Web 和桌面共用同一个工作台、同一套业务 API**。桌面版不是另一套产品，而是把同一套东西搬到本机运行，再加一层进程监督。这也是为什么教程的概念部分只需要一套。

## 为什么需要 daemon

Windows 版有一个常驻的后台进程，叫 **daemon**。它不生成回答，只做四件事：

1. 迁移本机 SQLite 数据库；
2. 监督 API、Worker、scheduler 三个进程；
3. 提供托盘、开机自启、系统通知；
4. 对外暴露一个受控的控制接口。

控制接口有明确的契约（`contracts/daemon-control-v1.json`），命令只有五个：`hello`、`ping`、`status`、`restart`、`stop`。

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":24,"rankSpacing":30,"curve":"basis"}}}%%
flowchart TB
    T["Tauri 窗口<br/>工作台界面"] --> D["daemon<br/>本机进程监督"]
    D --> API["FastAPI<br/>业务事实"]
    D --> W["Worker"]
    D --> S["scheduler"]
    S --> CLI["Python Agent CLI<br/>每会话一个"]
    API --> DB[("SQLite<br/>本机数据")]
    style D fill:#eaf6f1,stroke:#60a28d,color:#143f36
```

读图抓一条边界：**daemon 管进程，FastAPI 管业务事实，CLI 只管生成回答**。三者不越界——这是整个 V4 架构的一条硬规则。daemon 不写业务数据，CLI 不直连数据库。

## 源码版启动，不是安装包发布

这一点要说清楚，因为它决定了你能在教程里练到什么：

- 桌面版采用**源码启动**：`desktop/scripts/start.ps1` 会构建前端静态产物、编译 Tauri 宿主、准备 Python 环境，然后拉起整套服务。
- 本项目是**开源学习与使用项目**，源码全部公开；**不做代码签名、自动更新、真实安装产品发布**。
- 因此教程里你能学到"源码版怎样跑起来"，但不会有"下载安装包一键安装"那一套。

这不是缺功能，而是项目定位决定的边界。主线 [54 里程碑 M7 与 daemon 托盘](54-里程碑M7与daemon托盘.md) 会带你走一遍源码启动的完整流程，并看证据文件里 AppContainer 的隔离测试结果。

## 统一地址：127.0.0.1:8123

一个容易踩的坑：Windows 源码版现在统一使用本机地址 `127.0.0.1:8123` 同时提供页面和 API。桌面宿主通过 daemon 迁移 SQLite 并监督各进程，静态前端、CSP 与 API 跨域设置同步。

如果你在旧文档里看到别的端口（比如 8030），那是更早的练习副本约定。教程主线以当前实际配置为准——这也是"按当前源码同步"的意义。

## 先预测，再核对

**预测**：桌面版的 daemon 说"我已经 ping 通了"，这能不能说明 Agent 的答复已经生成？

- A. 能，daemon 通了就都正常
- B. 不能，daemon 只管进程监督，不管业务事实
- C. 要看 FastAPI 的 Run 状态

**核对**：B 和 C。daemon 的 `ping` 只证明"监督进程活着"，和一次具体回答是否生成没有直接关系。要判断回答状态，得看 FastAPI 里的 Run（见 C14/C15）——这又是"谁掌控事实谁说了算"那条原则的应用。

## 能证明什么 / 不能证明什么

| 层次 | 判断 |
| --- | --- |
| **机器验证** | daemon 契约有 `hello/ping/status/restart/stop` 五个命令；`start.ps1` 构建前端与 Tauri 宿主；桌面与 Web 共用工作台——可在源码与文档核对。 |
| **源码推算** | "daemon 不管业务事实"由进程边界设计推出；"源码启动"由 `start.ps1` 的行为推出。 |
| **未验证** | 真实 Windows 安装体验、代码签名、自动更新不在项目范围；真实 OS 睡眠/唤醒触发的恢复也不做验收。 |

## 本篇产物 → 被谁用

你带走了**进程边界**和**桌面版定位**：

- 主线 [54 里程碑 M7 与 daemon 托盘](54-里程碑M7与daemon托盘.md) 让你走一遍源码启动；
- 主线 [53 AppContainer 与攻击矩阵](53-AppContainer沙箱与攻击矩阵.md) 讲桌面上的外部 MCP 工具怎样在隔离环境执行；
- 主线 [48 把全部接进工作台](48-把全部接进工作台.md) 把桌面和 Web 共用的工作台讲透。

## 下一步

概念篇到此结束。你已经有了完整的地基：Agent 六部件、证据边界、检索与存储、工作流与工具、长任务与可靠性、桌面边界。

接下来进入 [主线第 01 课](01-一张图看懂CareerLens.md)，开始从空目录造出你自己的 `my-careerlens`。概念篇的每一课都在主线对应课里回链，卡住了随时回来翻。
