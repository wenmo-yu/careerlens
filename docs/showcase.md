# CareerLens 界面导览

第一次打开可以从「案例体验」开始。林澈的案例带你核对项目原文、看懂岗位要求、调整学习时间、下载材料，最后记下一条投递跟进。也可以直接进工作台自由探索。 [公开案例](https://wenmo-yu.github.io/careerlens/demo-case/demo/) · [本地启动](../README.md#快速开始)

![林澈案例的职业工作台，显示下一项学习任务、当前目标、投递跟进和已整理的材料](assets/workbench-overview-ui.jpg)

## 工作台分区

| 分区 | 可以做什么 |
| --- | --- |
| [职业工作台](http://localhost:3000/workspace) | 选择想关注的目标，查看建议的下一步、投递跟进与已整理材料。没有画像时，可以任选导入资料、分析岗位或学习开发。 |
| [个人档案](http://localhost:3000/workspace/profile) | 导入文本或文件，打开原文核对技能来源，确认变更后更新画像。可从标签进入自我探索。 |
| [求职与岗位](http://localhost:3000/workspace/jobs) | 对照岗位原文和要求组，区分待核实与已确认缺口。保存感兴趣的岗位，并对比有当前分析的收藏。 |
| [投递跟进](http://localhost:3000/workspace/jobs?tab=applications) | 记录公司、岗位、投递日期和下次跟进时间。可以关联收藏、已有分析和保存的简历版本，阶段历史随记录保留。 |
| [学习与成长](http://localhost:3000/workspace/growth) | 编辑目标与关联岗位，预览每周时间调整后的安排，在学习看板记录工时、进度和可回查成果。保存后切换到同一岗位分析的新排期版本，可回看历史安排。 |
| [简历与面试](http://localhost:3000/workspace/materials) | 编辑已确认的档案、简历和面试故事，或从「职业报告」查看八章报告。案例简历可下载 Word 兼容文件，普通工作区简历支持 DOCX。 |
| [职业助手](http://localhost:3000/workspace/assistant) | 「问答与引用」用于核对结论。需要保留会话、等待后台任务或处理审批时，进入「任务与审批」。 |
| [设置与管理](http://localhost:3000/workspace/manage) | 查看后台任务、数据控制和有权访问的评测。模型和开机自启设置适用于桌面宿主。 |

历史入口 `/workspace#matching`、`/workspace#report`、`/agent` 和 `/settings` 仍可使用，后台任务结果也可以直接打开。

## 体验模式

公开案例使用虚构资料。练习只保存在当前窗口。引导小结分别显示已体验、已跳过、未体验。可以核对案例原文、添加虚构成果、选择预设问题、调整排期和下载文件。用侧栏的「重置案例」清理进度。自己的资料在本地或自建工作区中维护。 [三种体验方式](version-and-access.md)

网页和 Windows 源码版共用工作区。Windows 宿主用 Tauri 与 WebView2 渲染界面，由本机 daemon 管理 API、Worker 和 Agent scheduler。 [桌面与持久 Agent](desktop-and-agent.md)

## 把操作拆成课程与作品

想理解这些界面的实现，可以从对应课程看证据、匹配、后台运行与审批。已有基础的读者可以直接从项目主线或个人作品任务开始。 [开发学习中心](https://wenmo-yu.github.io/careerlens/demo-case/learn/) · [课程目录](../tutorials/README.md) · [个人作品路线](../tutorials/个人作品/README.md)
