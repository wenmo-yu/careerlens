# 0052. 跨环境补验：本地真实模型链路与 Windows 桌面脚本兼容

- 状态：Accepted
- 日期：2026-12-22
- 关联：[ADR 0050](0050-residual-acceptance.md)、[ADR 0049](0049-final-wrap-up.md)、[ADR 0040](0040-release-and-evaluation-boundary.md)

## 背景

ADR 0050 记录了真实浏览器三视口、规模基线与干净目录教学复核。之后收尾事项集中在真实模型链路与 Windows 桌面环境。本轮用本机可用的真实模型与 Windows 11 环境补做了可复现验证，并整理了面向读者的验证范围表述。

## 本地真实模型链路（Ollama，OpenAI 兼容接口）

环境：Windows 11 x64；教学脚本使用 Python 3.13.14，后端使用虚拟环境 Python 3.12.7；模型为 Ollama `qwen2.5:3b`（`http://127.0.0.1:11434/v1`，Q4_K_M，约 1.9GB）；同一台机器还保留 `qwen2.5:0.5b`（约 397MB）用于对照。不再需要该模型时可执行 `ollama rm qwen2.5:3b` 释放磁盘。

| 路径 | 验证方式 | 结果 |
| --- | --- | --- |
| 最小 Agent | `mini_agent --no-mock --question "查一下 Python 证据"` | 模型自行产生 `search_evidence` 工具调用，工具结果回灌后输出带 `evidence_id` 的答复 |
| 后端 Copilot | `POST /api/v1/chat`，`AI_PROVIDER=local`、`AI_MODEL=qwen2.5:3b` | `intent=evidence_explanation`；`model={"provider":"local","model":"qwen2.5:3b","fallback":false}`；答案经引用校验并附 `[Evidence: …]` |
| 持久 Agent 网关 | `stream_provider(provider="local")` | 流式返回 `tool_call: search_evidence {"query":"Python"}`，`done` 事件 `usage_known=true` 并携带 input/output tokens |

补充观察：换用更小的 `qwen2.5:0.5b` 时，模型未按格式给出可校验的引用，后端触发安全降级并返回确定性答复（`fallback=true`）；这是预期内的降级路径。模型大小会影响引用格式遵循程度，回答质量需按[评测与运维](../../docs/evaluation-and-operations.md)的方法单独记录。

接入步骤写入 `docs/api-and-configuration.md` 的「对话模型：API 与本地双路线」与 `examples/tutorials/course/mini_agent/README.md`，无需云端密钥即可复跑。云端供应商（DeepSeek 等）由使用者在自己的账号和密钥下调用，仓库自动化不包含付费外部调用。

## Windows 桌面脚本与安装包

- `desktop/scripts/test-install.ps1` 与 `scripts/docker-smoke.ps1` 含中文字面量且原文件无 BOM；Windows PowerShell 5.1 会按 ANSI 解析并报语法错误。已为两者补 UTF-8 BOM，PowerShell 5.1 与 PowerShell 7 均可正常解析。
- 从 `Desktop Host` 工作流 `main` 的 `b4bc03c` 构建产物取到 NSIS 安装包，核对 `SHA256SUMS.txt`（`47d002ec…`）与文件一致，并检查安装目录包含随包的 Python、后端与契约文件。CI 的 `Verify installer and bundled runtime` 在 `windows-latest` 上覆盖安装、私有会话、Agent AppContainer、报告与简历导出、重装与卸载保留数据。
- 交互式 WebView 冒烟（`test-install.ps1 -Installer <安装包> -VerifyWebView`）用于在普通 Windows 桌面确认安装后的界面能加载设置页并新建 Agent 会话；CI 的无界面运行器不暴露 WebView2 调试端口，该项由维护者在交互式 Windows 桌面上复跑。

## 文档与交付范围整理

- `README.md`、`ROADMAP.md`、`docs/version-and-access.md`、`docs/evaluation-and-operations.md`、`docs/evaluation-experiments.md`、`docs/source-reading-guide.md`、`docs/community-projects.md` 与相关课程段落改用面向读者的说明，聚焦可复现用法与验证范围。
- 预构建镜像相关配置（`docker-compose.ghcr.yml`、发布与验证工作流）保留为维护者工具，不作为读者部署路径。
- 过程性试学模拟记录不随仓库发布；`tutorials/附/试学走查指南.md` 保留为社区反馈工具。
- ADR 0040/0049/0050 保持原有决策记录；需要了解当前状态时以本 ADR 为准。

## 后果

- 真实模型路径可在无云端密钥的机器上复现；后续升级模型配置时，用同一套 Ollama 命令做冒烟，并在后端响应中检查 `provider` 与 `fallback`。
- 公开文档只描述可复现的用法与验证范围；过程性记录不随仓库发布，决策历史保留在 ADR 中。
