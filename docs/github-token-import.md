# GitHub 仓库导入

在工作台的「GitHub 仓库」粘贴自己创建的只读令牌。可以先预览仓库信息和 README，再勾选要保存的项目。导入的项目资料保留来源，可逐字段采纳到个人档案。

## 在 GitHub 创建最小权限令牌

1. 打开个人 **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens**。
2. 在 **Repository access** 选择 **Only select repositories** 并勾选本次需要的仓库。
3. 为 **Contents** 和 **Metadata** 配置只读权限，并设置短有效期。
4. 将令牌粘贴到工作台。导入完成后可在 GitHub 撤销令牌，已保存的资料仍可查看。

## 在工作台预览并确认

1. 可填写 `owner/name` 或仓库 URL。留空时，服务取最近推送的最多十个自有仓库。每次最多预览十个。
2. 点预览后核对项目名称、可见性和 README 摘录。失败、没有资料或限流会出现在诊断中。预览阶段只读取资料。
3. 勾选要保存的仓库并确认。服务重新读取选中仓库并比对快照。内容变化的仓库会提示重新预览，其余有效条目仍可保存。
4. 工作台分别显示新增项目、重复项、跳过项和创建的证据块。一份长 README 可拆成多个 Evidence，项目数与证据条数可能不同。

## 服务如何读取和去重

| 接口 | 用途 |
| --- | --- |
| `GET /user` | 确认令牌仍可使用，获取登录名 |
| `GET /user/repos` | 未指定仓库时取最近推送的自有仓库 |
| `GET /repos/{owner}/{name}` | 读取简介、语言、主题和可见性等元数据 |
| `GET /repos/{owner}/{name}/readme` | 有界读取 README，摘录最多 6000 字符 |

请求只访问 `api.github.com`，禁用自动重定向，请求级超时为 10 秒。令牌在请求内存中使用，不进入数据库、日志、返回正文或 Evidence 元数据。服务访问范围限于上表，仓库代码、Issue、PR 和提交记录不在导入范围。

去重使用仓库 ID 和正文快照摘要。GitHub 未返回 ID 时使用规范化仓库名。只有 Star、Fork 或推送时间变化时，原证据可复用。入口返回 `source_items_created`、`duplicate_sources`、`skipped_sources` 及分项诊断。每条资料是 `source_type=github` 的用户自报项目来源，实际职责与成果由用户核对并填写。 [实现](../backend/app/connectors/github.py) · [自动回归](../backend/tests/test_github_connector.py)

## 接入与排查

- `POST /api/v1/connectors/github/preview` 返回可选的 `choices` 和诊断。每条可选项包含 `repo` 与 `snapshot`。
- `POST /api/v1/connectors/github/import` 接收所选 `repos` 和按仓库名组织的 `reviewed_snapshots`。工作台使用这个确认流程。旧客户端可继续使用原有直接导入请求。
- 仓库级失败先查对应项目的诊断。令牌无效、限流等全局问题可能中断剩余请求。网络错误时检查服务端能否访问 GitHub API。 [API 与配置](api-and-configuration.md)

## 继续深入

想动手验证或继续学习，按对应课程往下走：

- [在线教程 · 21 GitHub 导入与可回查](../tutorials/21-GitHub导入与可回查.md)

**下一技术主题**：[数据与证据生命周期](data-and-evidence.md) · [返回核心技术架构总览](../README.md#核心技术架构)
