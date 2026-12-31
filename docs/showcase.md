# CareerLens 界面导览

第一次打开可以从「案例体验」开始。林澈案例带你核对经历原文、判断岗位、安排学习、带走报告、检查简历、记录投递跟进。也可以直接进工作台自由探索。 [林澈案例](https://wenmo-yu.github.io/careerlens/demo-case/demo/) · [本地启动](../README.md#本地部署)

![林澈案例的职业工作台，显示下一项学习任务、当前目标、投递跟进和已整理的材料](assets/workbench-overview-ui.jpg)

以下截图均由 `frontend/scripts/capture-docs.mjs` 从公开静态案例（同一份林澈虚构资料，不连接后端）重拍，展示当前 Web 与 Windows 桌面共用的界面。

## 界面与前端技术栈

| 层面 | 当前实现与特点 |
| --- | --- |
| 设计语言 | **双主题暖色体系**：Warm Obsidian（暖墨黑辑，默认）暖墨黑画布 `#0B0A08`、卡片 `#161310`、暖纸白文字 `#F2ECDF`、Ember 橙主行动色 `#FF6A3D`、青柠证据色 `#C9F27A`；Warm Paper（暖纸白辑，浅色）画布 `#F6F2E9`、卡片 `#FFFDF8`、墨字 `#241E17`、品牌橙加深 `#C8461C`。顶栏图标、设置页与 Windows 托盘均可切换；正文与辅助文字在各表面保持 ≥4.6:1 对比度。 |
| 组件与交互 | Tailwind CSS v4（`@theme inline` + `theme/base/components/legacy/utilities` 级联层）、Radix UI 无障碍原语（Dialog / Tabs 等）、Motion（Reveal / Stagger / BlurText / CountUp / SpotlightCard / Marquee / BentoGrid）、Lucide 图标、Sonner 通知、cmdk 命令面板。 |
| 字体与资源 | 本地打包 Geist Sans / Geist Mono（`next/font/local`），中文回退系统字体；无远程字体、无 CDN，离线与 Tauri CSP 下可用。 |
| 布局与响应 | 桌面优先：固定图标侧栏 + 吸顶上下文栏 + 工作区分区 Tab；设计基准 1440，1024–1280 可用，桌面窗口最小 1024×640；不维护移动端断点或汉堡菜单。 |
| 无障碍与动效 | 每个 pane 唯一 `<h1>` 并同步 `document.title`、skip-link、键盘焦点环、平台化快捷键提示（macOS `⌘K` / Windows·Linux `Ctrl K`）、表单可见标签或 `aria-label`、系统与手动“减少动效”降级（`html[data-motion="reduced"]`）。 |
| 交付与验证 | 同一份 Next.js 源码输出 Web standalone/Docker 与 Tauri WebView2 静态导出；Playwright 除完整业务路径外，还断言 1024/1280/1440 无横向溢出、顶栏不重叠、侧栏收起与 reduced-motion 内容可见。 |

## 首页与林澈案例

![CareerLens 首页：词级标题揭示、证据卡实算 78.8% 与技术栈跑马灯](assets/overview.jpg)

![林澈案例首页：虚构岗位分析、78.8% 证据支持度与待核实要求](assets/demo.jpg)

![案例六步引导页：核对证据、判断岗位、安排学习、下载报告等步骤清单](assets/demo-guide.jpg)

![四关互动实验：证据判断、公式实算计分、开发者视角与 Agent 执行回放](assets/experiments.jpg)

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

![个人档案页：导入面板与结构化画像，右侧可核对技能与证据来源](assets/workspace.jpg)

![画像洞察：类别雷达图、技能矩阵（等级 × 可信度 × 证据）与证据时间线](assets/profile.jpg)

![岗位匹配页：评分卡、要求分组状态条与岗位描述输入](assets/job-match.jpg)

![我的产出与简历：已保存版本、可编辑草稿与下载入口](assets/materials.jpg)

![完整职业报告：八章摘要卡、版本与证据引用](assets/report.jpg)

![学习与成长：目标、每周可投入时间与版本化排期](assets/growth.jpg)

![职业助手：围绕目标岗位提问并展开引用原文](assets/copilot.jpg)

![职业 Agent：会话、任务步骤与审批发送记录](assets/agent-workbench.jpg)

## 体验模式

林澈案例演示使用虚构资料。练习只保存在当前窗口。引导小结分别显示已体验、已跳过、未体验。可以核对经历原文、添加林澈的成果、选择预设问题、安排学习和下载文件。用侧栏的「重置案例」清理进度。自己的资料在本地或自建工作区中维护。 [三种体验方式](version-and-access.md)

网页和 Windows 源码版共用工作区。Windows 宿主用 Tauri 与 WebView2 渲染界面，由本机 daemon 管理 API、Worker 和 Agent scheduler。 [桌面与持久 Agent](desktop-and-agent.md)

## 学习中心与共享界面

![开发学习中心：课程统计、学习路线与课程目录](assets/learn.jpg)

![系统设计页：证据优先、四层结构与三条执行路径](assets/architecture.jpg)

下面三张为 1440×1000 桌面视口下的共享界面；Windows 客户端与网页端使用同一套页面代码，客户端额外提供 Tauri 窗口、托盘、本机 daemon 与开机自启。

![桌面视口首页](assets/desktop-home.jpg)

![桌面视口工作台](assets/desktop-workspace.jpg)

![桌面视口职业 Agent](assets/desktop-agent.jpg)

## 把操作拆成课程与作品

想理解这些界面的实现，可以从对应课程看证据、匹配、后台运行与审批。已有基础的读者可以直接从项目主线或个人作品任务开始。 [开发学习中心](https://wenmo-yu.github.io/careerlens/demo-case/learn/) · [课程目录](../tutorials/README.md) · [个人作品路线](../tutorials/个人作品/README.md)

## 继续深入

想动手验证上面这些内容，按对应课程继续：

- [在线教程 · 48 把全部接进工作台](../tutorials/48-把全部接进工作台.md)
- [在线教程 · 49 里程碑 M6 完整产品演示](../tutorials/49-里程碑M6完整产品演示.md)

**下一技术主题**：[系统架构与全栈交付](../docs/architecture.md) · [返回核心技术架构总览](../README.md#核心技术架构)
