# 0040. 发布与评测边界

- 状态：Accepted
- 日期：2026-12-15
- 关联：[`docs/version-and-access.md`](../version-and-access.md)、[`docs/evaluation-and-operations.md`](../evaluation-and-operations.md)、[`docs/community-projects.md`](../community-projects.md)

## 背景

发布机制需要可重复、可核对，且默认不暴露生产凭据。

## 决策

1. **显式镜像覆盖**。新增 `docker-compose.ghcr.yml` 作为显式 override：后端镜像承担 migrate / api / worker / mcp 四种命令角色，web 为独立镜像；postgres/qdrant 保持上游镜像。默认 `docker compose up` 行为不变，override 必须显式同时指定两份文件与固定 `CARERELENS_IMAGE_TAG`。
2. **发布工作流只做受限准备**：`.github/workflows/publish-images.yml` 仅 `workflow_dispatch`，要求合法 `vMAJOR.MINOR.PATCH[-rc.N]`，最小 `contents: read` + `packages: write`（provenance 用 `id-token: write`），按版本与提交 SHA 双标签，不自动打 latest、不创建 Release。加入 provenance/SBOM；不把环境密钥、用户数据或测试私有材料写进镜像。
3. **版本文档与实际交付一致**：[版本与入口](../version-and-access.md) 记录当前可用的版本、入口与升级/回退步骤；镜像命令与文档保持同步。

## 验证

- 新增 YAML 文件用 PyYAML 解析通过；Compose override 只覆盖实际存在的五个服务名，未臆造 scheduler 等 Compose 中不存在的服务。
- docs-site 链接检查与教程门禁通过（结果见对应提交的 CI 记录）。

## 风险与后续

- tag 与源码 SHA 必须在每次派发时重新核对。
