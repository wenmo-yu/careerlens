# CareerLens 路线图

每项以当前源码、对应工作流和发布标签为准。新功能会先进入 `main`，再由 Release 固定版本。

## 当前交付

| 模块 | 当前入口 | 能验证什么 |
| --- | --- | --- |
| Web 基础功能 | [本地部署](README.md#本地部署) | 导入、证据回查、画像、JD 逐条匹配、报告、Copilot 与 Wiki |
| 正式源码 | [v0.5.0](https://github.com/wenmo-yu/careerlens/releases/tag/v0.5.0) · [升级与回退](CHANGELOG.md#从-v040-升级与回退) | Web 与 Windows 源码、职业工作台、持久 Agent 和课程主线 |
| 当前主线 | [`675acb2`](https://github.com/wenmo-yu/careerlens/commit/675acb2198f962b107c9d8b117072c212cae0e13) | v0.5.0 之后的岗位归属、分析可用性、目标预算、候选核实与资源身份整改；尚未另发源码版本，预构建镜像仍对应更早的 rc.2 |
| 第三期后台运行时 | [v0.4.0](https://github.com/wenmo-yu/careerlens/releases/tag/v0.4.0) | 双 Worker、事件重放、审批、取消、租约恢复与索引补偿 |
| 画像与推荐增强 | [`main` 的画像与推荐说明](docs/profile-and-recommendations.md) | 导入结果卡、画像视图、本地职业和课程目录、多 JD 对比、学习看板和三份自陈量表 |
| Windows 桌面 | [安装预览与源码启动](desktop/README.md) · [Desktop Host](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml) | Tauri、托盘、本机模型、HTTPS 服务器切换、私有 SQLite、后台进程及迁移备份 |
| 持久 Agent | [桌面与持久 Agent](docs/desktop-and-agent.md) | 会话恢复、SSE 续订、审批预览、证据回查、专家子任务、角色、计划与通知 |
| 外部 MCP | [Agent 配置](docs/api-and-configuration.md#agent-调用外部-mcp) | 普通会话使用已启用的同工作区只读工具，样例验证容器内协议，调用共用超时预算 |
| 从零入门 | [在线教程](https://wenmo-yu.github.io/careerlens/) · [课程目录](tutorials/README.md) | 从证据题、运行工作台到阅读和跟做代码 |
| 结课后个人作品 | [打造属于你的项目](tutorials/个人作品/README.md) · [改造任务库](tutorials/个人作品/改造任务库.md) | 两条改造路线、固定基线与验收、作品交付和个人贡献表达；不承诺贡献真实性以外的结果 |

## 设计与验证计划（未实现 / 未验证）

| 工作 | 当前状态 | 依据 |
| --- | --- | --- |
| 长期目标联动 | 支持编辑、关联收藏和选择关注目标。切换目标后按关联 JD 核对当前分析。 | [业务设计](docs/business-growth-design.md#六实现状态2026-12-07) |
| 求职投递详情 | 已实现阶段流转、投递/跟进日期、备注与关联 JD·分析·简历版本的编辑；到期提醒复用通知能力，未默认外发 | [业务设计](docs/business-growth-design.md#六实现状态2026-12-07) |
| 评分口径与学习估算 | 支持按周预算和任务预计工时预览并保存独立排期。可人工核对跨分析的已有成果候选。多种历史任务匹配仍需扩充验收样本。 | [岗位评分与学习路线](docs/job-matching-and-planning.md#如何算分) |
| 真实评测与独立试学 | 计划已写，需标注集与自愿试学者，**未执行** | [评测与运维](docs/evaluation-and-operations.md#真实评测与独立试学计划尚未执行) |
| 版本与体验路径 | 标签/提交对应已梳理；**公开静态 Demo 已由 Pages 随 `main` 发布**，真实设备与独立试学仍未验收 | [版本对应与体验路径](docs/version-and-access.md) |
| 社区作品展示 | 展示规则与自愿提交入口已建，**暂无外部投稿** | [社区作品展示](docs/community-projects.md) |

## 按当前目标继续验证

| 工作 | 验收标准 |
| --- | --- |
| 第三方工具与模型 | 用获授权的样例验证真正使用的供应商、外部只读 MCP 工具参数和兼容情况。 |
| 检索和材料质量 | 对扫描 PDF、OCR、ASR 及多模态检索记录脱敏样本、失败类型和资源用量。 |
| 生命周期与真实任务 | 用可分享的合成或脱敏案例测试资料更新、删除后的派生内容、多个专家执行的结果质量。 |

系统睡眠后的任务按已实现的错过策略对账。历史标签不移动；`main` 上的新改动不自动进入旧安装包。Windows 的可选唤醒定义、登录启动和本机通知需看[桌面与持久 Agent](docs/desktop-and-agent.md)的实际使用范围。
