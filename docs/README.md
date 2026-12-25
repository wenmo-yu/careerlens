# CareerLens 技术文档

Web 工作台与 Windows 客户端共享业务 API。想先熟悉界面，可以用「案例实操」查看林澈的画像、调整学习排期和导出报告。想验证实际导入、后台任务和 DOCX 生成，可以在普通工作区上传自己的测试材料。 [启动 Web](api-and-configuration.md#本地启动) · [Windows 安装与源码](../desktop/README.md) · [界面展示](showcase.md)

## 按任务查文档

| 你正在做什么 | 从哪里开始 |
| --- | --- |
| 核对能导入哪些格式、产物如何保存和下载 | [产品能力与数据格式](product-capabilities.md) |
| 调试导入、画像更新或证据删除 | [数据与证据生命周期](data-and-evidence.md) · [GitHub 令牌导入](github-token-import.md) |
| 核对评分、岗位收藏、历史分析或学习进度 | [岗位评分与学习路线](job-matching-and-planning.md) · [画像、推荐与自陈探索](profile-and-recommendations.md) |
| 配置模型、集成 API 或部署服务 | [API 与配置](api-and-configuration.md) · [机器可读契约](../contracts/README.md) |
| 查看 Agent 会话、写入审批、任务树或运行时错误 | [桌面与持久 Agent](desktop-and-agent.md) · [后台任务与恢复](phase-3-runtime.md) |
| 调整检索、引用或 Wiki | [Agent、检索与模型](agent-and-retrieval.md) · [Wiki 与检索说明](phase-1-2-validation.md) |
| 接入 MCP、核对权限或查询审计 | [接入、MCP 与安全](integrations-and-security.md) · [评测与运维](evaluation-and-operations.md) |
| 理解容器、桌面进程与服务的职责 | [系统架构](architecture.md) · [架构决策记录](adr/README.md) |
| 核对测评题目、计分和许可 | [测评题库与许可](assessments.md) |
| 核对版本、标签与三种体验路径 | [版本对应与体验路径](version-and-access.md) |
| 零安装跑起完整环境 | [环境阶梯与一键全栈](../tutorials/环境阶梯与一键全栈.md) |
| 零安装跑起完整环境 | [环境阶梯与一键全栈](../tutorials/环境阶梯与一键全栈.md) |
| 查看长期目标、投递、排期与成果回流 | [新版工作区导览](showcase.md) · [职业成长业务设计](business-growth-design.md) |
| 查看或提交自愿公开的改造作品 | [社区作品展示](community-projects.md) |

## 从一条请求读源码

1. **上传简历。** API 保存导入记录与文本块，Evidence 记录可读原文和来源位置。画像重建记录本次使用的证据版本，后续导入会改变新鲜度。 [数据与证据生命周期](data-and-evidence.md)
2. **比较两份 JD。** 每份分析保留原文与本次输入。收藏可以修改，分析历史仍可按原输入打开。界面通过相同的服务端规则读取条件组、资格和缺口。 [岗位评分与学习路线](job-matching-and-planning.md)
3. **确认一段经历并导出。** 档案可逐字段采纳来源资料，再从所选经历起草简介、自我介绍或简历。草稿由用户编辑确认，Markdown 和 DOCX 从保存版本生成。 [产品能力与数据格式](product-capabilities.md#保存与下载)
4. **在 Agent 里继续。** 助手可以定位保存的结果、读取证据和准备草稿。写工具经过审批与执行账本，窗口关闭后可按事件游标恢复。 [桌面与持久 Agent](desktop-and-agent.md)

## 学习路线与验证

想从空目录开始，进入 58 课的贯穿项目。零安装入口有一道三分钟的证据判断题，课程目录按九个里程碑组织。结课后可进入[个人作品路线](../tutorials/个人作品/README.md)：两条改造路径、任务库、测试对照与简历表达，把课程成果变成可验证的真实贡献。 [从这里开始](../tutorials/从这里开始.md) · [课程目录](../tutorials/README.md)

默认 Demo 使用确定性逻辑，适合复跑和核对输入输出。后端、前端、Agent、Playwright 和 Docker 由 Quality Gate 验证，Desktop Host 单独检查 Windows 打包、安装、导出与重装。评测方法见[评测与运维](evaluation-and-operations.md)。 [Quality Gate](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml) · [Desktop Host](https://github.com/wenmo-yu/careerlens/actions/workflows/desktop-release.yml) · [评测说明](evaluation-and-operations.md)
