# 版本对应与体验路径

> 本文列出当前可用的版本与入口。 [变更记录](../CHANGELOG.md) · [线路图](../ROADMAP.md)

## 当前版本对应

| 交付物 | 标签 / 提交 | 包含什么 | 不包含什么 |
| --- | --- | --- | --- |
| 正式源码 | [`v0.6.0`](https://github.com/wenmo-yu/careerlens/releases/tag/v0.6.0)（2026-12-23） | Web 工作台、Warm Obsidian 全深色界面（Tailwind CSS v4 + Radix 原语 + Motion）、岗位收藏与对比、求职材料、持久 Agent、18+58 课教程与文档 | 自动更新、代码签名 |
| 当前主线 | `main`（`v0.6.0` 之后的新提交） | 在 v0.6.0 之上继续迭代；以 `main` 最新提交为准 | 未在发行标签中冻结；以提交 SHA 为准 |
| Windows 安装预览 | [`desktop-v0.6.0-rc.1`](https://github.com/wenmo-yu/careerlens/releases/tag/desktop-v0.6.0-rc.1) | Tauri 宿主、Warm Obsidian 工作台、本机 API / Worker / scheduler / SQLite、迁移备份 | 未签名预览；与源码 `v0.6.0` 是独立标签；不能假定含 `main` 后续改动 |
| 在线课程 | [Docsify 教程站](https://wenmo-yu.github.io/careerlens/) | 18+58 课、个人作品路线、技术文档 | 不是可操作的职业工作台 |
| 公开免安装案例 | [静态 Demo](https://wenmo-yu.github.io/careerlens/demo-case/)（`Docsify Pages` 工作流随 `main` 发布） | 纯前端虚构案例：画像、岗位分析、报告、学习排期 | 不收集真实材料、不调用后端或收费模型；案例内容随 `main` 更新，不冻结 |

**规则**：源码标签与桌面预览标签各自独立是刻意安排——源码版本以 `vMAJOR.MINOR.PATCH` 发布，Windows 候选安装包以 `desktop-vMAJOR.MINOR.PATCH-rc.N` 发布。引用功能时写明"它在哪个标签/提交里"，不要假设 `main` 的最新改动已进入旧安装包。

## 三种体验路径

| 你想做什么 | 路径 | 前置 |
| --- | --- | --- |
| **免安装先看案例** | [公开静态 Demo](https://wenmo-yu.github.io/careerlens/demo-case/) → 「用虚构资料走一遍」 | 浏览器即可：无需 Git、Docker、账号或密钥；虚构数据只在本地会话，刷新/返回/重置正确。由 Pages 随 `main` 发布 |
| **本地完整工作台** | 本地启动后在工作区顶部点「案例实操」；或读[界面展示](showcase.md)的最新截图与步骤 | 需要 Git + Docker；可用虚构案例，也可切换真实数据与兼容 API |
| **用自己的材料** | [快速开始](../README.md#本地部署) → Docker Compose → 工作台导入与岗位分析 | Docker；不需要模型密钥即可用规则示例 |
| **Windows 桌面** | [安装预览与源码启动](../desktop/README.md) → 核对 SHA256 → 首启检查 | Windows 10/11 x64 + WebView2；预览未签名，按发行页说明核对校验值，不要关闭系统安全保护 |

安装、升级、旧数据迁移、卸载再安装、恢复与首启失败提示由 [Desktop Host 工作流](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml) 在 Windows 上自动验证；本地可用 `desktop/scripts/test-install.ps1` 复跑安装、Agent 沙箱、导出与重装检查。

## 版本与文档同步约定

1. 新功能先进 `main`，再由 Release 固定版本；文档引用优先指向标签对应版本。
2. 发版前把 `CHANGELOG.md` 的 `Unreleased` 归入新版本小节，并同步 `backend/pyproject.toml`、`backend/uv.lock`、`frontend/package.json` 的版本号。
3. 桌面预览另用 `desktop-v*` 标签，正文写清 SHA256、签名状态、第三方清单与已知限制。
4. 文档只写仓库中确实存在的版本与入口；候选构建不写进读者文档。

## 继续深入

想动手验证或继续学习，按对应课程往下走：

- [在线教程 · 从这里开始 · 本机启动步骤](../tutorials/从这里开始.md#本机启动步骤)
- [在线教程 · 学习路线选择](../tutorials/学习路线选择.md)

**下一技术主题**：[系统架构](architecture.md) · [返回核心技术架构总览](../README.md#核心技术架构)
