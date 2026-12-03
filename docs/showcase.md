# CareerLens 界面导览

从工作台右上角选「案例实操」，便可在同一个窗口用林澈的虚构资料体验画像、岗位分析、学习路线和求职材料。侧栏可以收起，底部的上一页、下一页也能在工作台分区之间切换。 [Web 启动](../README.md#快速开始) · [Windows 源码启动](../desktop/README.md#从源码启动)

![CareerLens 首页的工作台与案例入口](assets/desktop-home.jpg)

## 用林澈的资料走一遍

| 分区 | 可以试什么 |
| --- | --- |
| [导入与画像](http://localhost:3000/workspace#profile) | 在职业画像概览中切换技能，看技能等级、引用条数和补证提示。向下查看资料来源分布与证据原文。 |
| [岗位匹配](http://localhost:3000/workspace#matching) | 把每周学习时间改为 12 小时，点击「更新学习排期」。到「后台任务」打开结果，对照新的周数、逐项岗位要求和证据。 |
| [职业报告](http://localhost:3000/workspace#report) | 基于新版岗位分析生成报告。逐章查看职业方向、缺口、行动建议、学习路线与面试陈述，核对后下载 Markdown。 |
| [档案与产出](http://localhost:3000/workspace#dossier) | 预览简历和面试自我介绍，再查看已保存的版本。案例简历可下载 Word 兼容文档（`.doc`），自己的工作区可生成与下载 DOCX。 |
| [自我探索](http://localhost:3000/workspace#assessment) | 完成两道案例兴趣题，选一份记录生成画像更新草案。确认后原地查看写入维度、测评来源与日期。自陈兴趣不计入技能分。 |

案例数据保存在当前窗口的会话存储中。修改、下载和报告生成在本地用合成数据演示。点击「退出案例实操」会清掉练习数据并还原进入前的工作区。首页、Agent 和设置也使用同一套侧栏。

![林澈案例的岗位要求、匹配分与证据提示](assets/desktop-workspace.jpg)

## 用自己的资料开始

打开普通工作台后，粘贴一段项目经历，或导入 PDF、DOCX、XLSX、HTML 与其他支持的格式。导入结果会显示可读数、重复数、待 OCR 数量和可回查原文。选择资料中的字段可起草个人档案，确认后再用经历编辑简历或面试故事。 [支持的格式和保存规则](product-capabilities.md)

在「岗位匹配」可收藏、搜索及对比多个岗位。待核实表示现有材料不足，已确认缺口表示你明确确认了该项尚未掌握。比较结果帮助决定先补证还是安排练习。学习看板可以保存实际工时和成果。 [岗位评分与学习路线](job-matching-and-planning.md)

![两份已分析岗位的技能组、待核实项和预计学习时间](assets/saved-job-comparison.jpg)

## 网页与 Windows 客户端

网页与 Windows 源码版共用工作台界面和业务 API。下面的截图使用网页中的虚构会话。Windows 应用由 Tauri 2 与 WebView2 渲染界面，桌面 daemon 管理本机 API、Worker 和 Agent scheduler。可以从「持久 Agent」打开会话、跟踪任务和处理审批，从「桌面设置」切换外观、检查运行状态。连接服务器、配置本机模型及开机自启在桌面宿主内使用。 [桌面与持久 Agent 指南](desktop-and-agent.md)

![持久 Agent 的会话、通知、任务审批和证据入口](assets/desktop-agent.jpg)

![浏览器设置中的侧栏与减弱动效控制](assets/desktop-settings.jpg)

调试或学习时，可以从「质量评测」查看合成基准和模型观测，通过「数据控制」导出资料、处理删除和查看审计。 [评测与运维](evaluation-and-operations.md) · [接入与数据安全](integrations-and-security.md)
