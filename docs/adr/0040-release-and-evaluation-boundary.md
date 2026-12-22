# 0040. W11/W12 发布与真实评测只做本机可验证准备

- 状态：Accepted（候选镜像已推送但未做运行验收；真人/真实模型评测仍外部阻塞）
- 日期：2026-12-15
- 关联：[`docs/version-and-access.md`](../version-and-access.md)、[`docs/evaluation-and-operations.md`](../evaluation-and-operations.md)、[`docs/community-projects.md`](../community-projects.md)
- 影响工作包：W11 发布准备（已做，未发布）、W12 反馈与阻塞登记（已做，真实评测未做）

## 背景

W11 要求先核对真实服务清单再发布版本化镜像；W12 要求真实模型/标注/自愿试学者的评测证据，并明确没有资源时记录外部阻塞，不得编造数据。当前本机没有 Docker，未取得 GHCR `packages: write` 许可，也没有授权 JD、人工标注、真实模型密钥或自愿试学者。用户已明确本项目不做真实安装产品发布。

## 决策

1. **不发布、不宣称已发布**。新增 `docker-compose.ghcr.yml` 作为显式 override：后端镜像承担 migrate / api / worker / mcp 四种命令角色，web 为独立镜像；postgres/qdrant 保持上游镜像。默认 `docker compose up` 行为不变，override 必须显式同时指定两份文件与固定 `CARERELENS_IMAGE_TAG`。
2. **发布工作流只做受限准备**：`.github/workflows/publish-images.yml` 仅 `workflow_dispatch`，要求合法 `vMAJOR.MINOR.PATCH[-rc.N]`，最小 `contents: read` + `packages: write`（provenance 用 `id-token: write`），按版本与提交 SHA 双标签，不自动打 latest、不创建 Release。加入 provenance/SBOM；不把环境密钥、用户数据或测试私有材料写进镜像。
3. **文档不说未验证的话**：`version-and-access.md` 写清「未发布」与待验证的拉取、迁移、健康检查、持久卷、Qdrant、双 Worker、升级/回退；README 不新增预构建镜像命令。发布候选真正可拉取并通过检查后才更新文档。
4. **W12 只准备反馈口径与阻塞表**：`evaluation-and-operations.md` 与 `community-projects.md` 给出学习路径/卡点/环境/最小复现/公开意愿模板；真实准确率、试学通过率、流量数据一律留空，不把合成回归或作者示范当作真实证据。

## 验证

- 新增 YAML 文件用 PyYAML 解析通过；Compose override 只覆盖实际存在的五个服务名，未臆造 scheduler 等 Compose 中不存在的服务。
- docs-site 链接检查与教程门禁通过（结果见对应提交的 CI 记录）。
- 本机 `docker --version` 不存在；未执行镜像构建/拉取；未派发发布工作流。

## 同日实际发布结果

工作流 [`Publish images #49510409734`](https://github.com/wenmo-yu/careerlens/actions/runs/49510409734) 于源提交 `a5d999a…` 推送 `v0.5.1-rc.1`；收尾审计发现它落后于 `main`，于是从 `9f140ce…` 再派发 [`Publish images #49695018806`](https://github.com/wenmo-yu/careerlens/actions/runs/49695018806) 推送当前候选 `v0.5.1-rc.2` + `sha-9f140ce…`：backend digest `sha256:4ae35b14b00d…`，web digest `sha256:dd325a6be36d…`。没有移动旧标签。没有移动既有 `v0.5.0` 标签、没有 latest、没有创建 Release。随后 [`Verify published images #49695411074`](https://github.com/wenmo-yu/careerlens/actions/runs/49695411074) 在 CI 中按 digest 拉取 rc.2 两个镜像、用显式 Compose override 启动、迁移完成且 `/health/ready` 响应，运行 success；匿名 manifest 仍为 403（包未对匿名用户开放），持久卷/Qdrant/升级回退仍未实测。文档不提供普适启动命令，状态是「候选已推送且 CI 运行验收通过」，不是「匿名用户可直接拉取的正式镜像」。

## 风险与后续

- tag 与源码 SHA 必须在每次派发时重新核对；候选镜像未拉取验证前不能当正式资产。
- 未验证平台架构、迁移兼容与回滚；发布前需在有 Docker 与 GHCR 权限的环境实测并记录 digest。
- W12 的外部资源未到位前，不填写任何真实评测数字；后续拿到授权材料/自愿试学者后，按冻结样本与反馈模板单独报告。
