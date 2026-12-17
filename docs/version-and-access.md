# 版本对应与体验路径

> 对应方案 T09（P1）。本文只记录**当前真实存在**的版本与入口；CI 绿灯不等于所有用户设备实测通过。 [变更记录](../CHANGELOG.md) · [线路图](../ROADMAP.md)

## 当前版本对应（核查基线 `675acb2`，2026-12-16；之后以远端 main ref 为准）

| 交付物 | 标签 / 提交 | 包含什么 | 不包含什么 |
| --- | --- | --- | --- |
| 正式源码 | [`v0.5.0`](https://github.com/wenmo-yu/careerlens/releases/tag/v0.5.0)（源码标签指向 `4d1a44c`） | Web 工作台、岗位收藏与对比、求职材料、持久 Agent、18+58 课教程 | 预构建镜像、自动更新、代码签名 |
| 当前主线 | `main`，核查时为 `675acb2` | 在 v0.5.0 之上完成岗位归属、分析可用性、删除传播、目标预算、首页决策、候选核实、引用诚实边界、资源身份与 Demo 标注 | 未在发行标签中冻结；以提交 SHA 为准 |
| Windows 安装预览 | [`desktop-v0.4.1-rc.1`](https://github.com/wenmo-yu/careerlens/releases/tag/desktop-v0.4.1-rc.1) | Tauri 宿主、本机 API / Worker / scheduler / SQLite、迁移备份 | 未签名预览；与源码 `v0.5.0` 不是同一标签；不能假定含主线最新界面 |
| 在线课程 | [Docsify 教程站](https://wenmo-yu.github.io/careerlens/) | 18+58 课、个人作品路线、技术文档 | 不是可操作的职业工作台 |
| 公开免安装案例 | [静态 Demo](https://wenmo-yu.github.io/careerlens/demo-case/)（`Docsify Pages` 工作流随 `main` 发布） | 纯前端虚构案例：画像、岗位分析、报告、学习排期 | 不收集真实材料、不调用后端或收费模型；案例内容随 `main` 更新，不冻结 |
| 桌面课程快照 | `docs-tutorials-v1.0`（指向 `4a50e25`） | 当时的课程快照 | 不随 `main` 更新 |

**规则**：源码标签与桌面预览标签各自独立是刻意安排——源码版本以 `vMAJOR.MINOR.PATCH` 发布，Windows 候选安装包以 `desktop-vMAJOR.MINOR.PATCH-rc.N` 发布。引用功能时写明"它在哪个标签/提交里"，不要假设 `main` 的最新改动已进入旧安装包。

## 三种体验路径

| 你想做什么 | 路径 | 前置 |
| --- | --- | --- |
| **免安装先看案例** | [公开静态 Demo](https://wenmo-yu.github.io/careerlens/demo-case/) → 「用虚构资料走一遍」 | 浏览器即可：无需 Git、Docker、账号或密钥；虚构数据只在本地会话，刷新/返回/重置正确。由 Pages 随 `main` 发布 |
| **本地完整工作台** | 本地启动后点工作台右上角「案例实操」；或读[界面展示](showcase.md)的真实截图与步骤 | 需要 Git + Docker；可用虚构案例，也可切换真实数据与兼容 API |
| **用自己的材料** | [快速开始](../README.md#本地部署) → Docker Compose → 工作台导入与岗位分析 | Docker；不需要模型密钥即可用规则示例 |
| **Windows 桌面** | [安装预览与源码启动](../desktop/README.md) → 核对 SHA256 → 首启检查 | Windows 10/11 x64 + WebView2；预览未签名，按发行页说明核对校验值，不要关闭系统安全保护 |

安装、升级、旧数据迁移、卸载再安装、恢复与首启失败提示的验收范围见 [Desktop Host 工作流](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml)；**工作流通过不等于所有 Windows 设备实测通过**。

## 预构建 Docker 镜像：授权环境已运行验收，匿名拉取未开放

源码构建路径仍是默认的 `docker-compose.yml`。**v0.5.1-rc.2 已在授权 CI 环境按 manifest digest 拉取、Compose 启动、迁移并执行 `/health/ready` 验证**；匿名访问、持久化升级/回退和最终主线镜像仍未验证，因此不把它当作可推荐的正式运行时资产：

- 当前候选源提交 `9f140ceea24ed4f034ac859a2aa952862afc0b23`；版本 `v0.5.1-rc.2`（不动已有 `v0.5.0` 与 `v0.5.1-rc.1` 标签）。
- `ghcr.io/wenmo-yu/careerlens-backend:v0.5.1-rc.2` 与 `...:sha-9f140ce…`，manifest digest `sha256:4ae35b14b00d31550e1231cf227f2323cb912cbc04ff53b75a9a96bbffcb258d`。
- `ghcr.io/wenmo-yu/careerlens-web:v0.5.1-rc.2` 与 `...:sha-9f140ce…`，manifest digest `sha256:dd325a6be36d79e077a7b972716683dfaf5c0a27a39c92d405a9611786a196bb`。
- 发布运行：[Publish images #49695018806](https://github.com/wenmo-yu/careerlens/actions/runs/49695018806)（success）；工作流仅手动派发、`packages: write`、版本+SHA 双标签、provenance/SBOM，不打 latest、不创建 Release。
- [`docker-compose.ghcr.yml`](../docker-compose.ghcr.yml) 是显式 override：后端镜像承担 migrate / api / worker / mcp 四种命令角色，web 独立；postgres / qdrant 保持上游镜像。默认开发命令不变。
- **已验证**：[Verify published images #49695411074](https://github.com/wenmo-yu/careerlens/actions/runs/49695411074)（success，对应 rc.2；rc.1 的 #49691762503 也曾 success）拉取两个候选镜像并逐一比对 manifest digest，使用显式 Compose override 启动、迁移服务完成、API `/health/ready` 响应，随后清理卷。
- **当前候选与本轮主线的差距**：rc.2 的源提交是 `9f140ce…`，早于本次收尾核查基线 `b0430a4` 及后续提交；镜像**不包含**这些后续改动。没有移动 `v0.5.0` / rc.1 / rc.2 标签，也没有把它们伪装成当前 main 的镜像；本轮不再另发新 RC，后续发布需另取 SHA 与 digest。

- **尚未验证**：匿名 manifest 请求返回 403（包未对匿名用户开放）；持久化数据、Qdrant 索引兼容、双 Worker 与升级/回退仍未实测。README 不提供预构建镜像命令，避免把候选当正式资产。

发布候选被拉取并通过上述检查后，才在 README 写明固定 tag/digest 命令；在此之前不提供可直接复制的镜像启动命令。

## 版本与文档同步约定

1. 新功能先进 `main`，再由 Release 固定版本；文档引用优先指向标签对应版本。
2. 发版前把 `CHANGELOG.md` 的 `Unreleased` 归入新版本小节，并同步 `backend/pyproject.toml`、`backend/uv.lock`、`frontend/package.json` 的版本号。
3. 桌面预览另用 `desktop-v*` 标签，正文写清 SHA256、签名状态、第三方清单与已知限制。
4. 没有实测的项（真实 Windows 设备、真实模型供应商、公网部署、真人独立试学）写"未验证"，不写成已验收。
