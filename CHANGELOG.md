# Changelog

All notable changes to CareerLens are documented here.

## Unreleased

- Agent 并发与资源公平：新增 `AGENT_MAX_RUNNING_PER_USER`（默认 2）限制单用户同时执行的 Agent Run，领取时优先选择当前运行数更少的用户、再按 `created_at,id` 先进先出，避免单一用户的多专家团队占满全部全局槽位；当关联父任务仍在等待专家时，协调者 Run（`interrupted / awaiting_experts`）不占用每用户 `AGENT_PENDING_PER_USER` 名额，其排队子任务仍各自计数；团队结束后协调者恢复计入 pending；`/api/v1/runtime/capabilities` 返回 `max_running_per_user` 与 `pending_per_user`；同步运行时/多 Agent 契约、ADR 0011、Agent 与配置文档及部署环境示例；新增并发公平、名额释放与配置读取测试。
- 主/子 Agent 编排增强：`delegate_experts` 与团队创建 API 支持专家项可选 `depends_on`（同批角色、必须无环），有依赖的子任务以 `waiting` 创建并暂不可被领取；前置全部成功后释放为 `queued`，把前置专家的有界可回查结果摘要附到其首轮输入前；前置失败/取消时后续专家标为 `failed`/`error=dependency_failed` 并取消其排队 Run，父任务仍能收敛。调度器领取查询同时排除等待中的父子任务；重试父任务保留依赖图，重试单个叶子任务丢弃依赖。`delegation_playbook` 技能升至 v2，补同批依赖与两轮委派说明；工作台专家任务列表显示前置专家与等待状态；更新 multi-agent 契约与文档。新增测试覆盖依赖校验（未知/自依赖/环）、领取门控、结果交接与失败阻塞。
- 新增任务技能（Skill）层：`backend/app/skills/` 提供只读、文件化的 JSON 技能注册表（校验字段、唯一 id、意图归属）与 8 个内置技能（证据核查、画像问答与经历改写、缺口与下一步、方向评估、岗位匹配解读、引用审查、综合、主 Agent 委派手册）；Copilot 按意图把技能注入回答系统提示；Agent 主循环获得技能索引与 `delegation_playbook` 并通过只读 `load_skill` 工具按需加载；专家子任务与持久角色按其角色注入对应技能全文；`/api/v1/runtime/capabilities` 增加 `skills` 目录。技能不能扩大工具白名单、授予写权限或绕过审批。新增 `tests/test_skills.py` 覆盖映射、角色注入、工具调用与非法技能校验。
- 意图识别补范围外分支：Copilot 新增 `off_topic` 意图与 `scope_guard` 节点，问候、天气、写代码等无关问题不再检索证据或硬套画像作答；规则先命中明显范围外线索，结构化分类器新增只读 `off_topic` 输出，追问沿用上一轮的范围外判定；Agent 系统指令要求无关请求直接说明范围、不调用工具。新增回归测试覆盖天气、问候、写代码与正常职业问答及结构化分类。
- 无障碍语义修正：四关互动实验卡片标题由 h3 调整为 h2；学习中心右侧提示区的 `aside` 改为普通容器；工作台画像/岗位/成长/Agent 分区补齐中间标题层级，任务概览与质量评测概览标题改为 h2，后台任务与质量评测页保留单一 h1；`path-card`、`telemetry-card` 与 Agent 会话/任务侧栏由 `aside` 改为 `section`。axe-core 扫描全部 16 条公开路由 0 违规；静态 E2E 14/14、完整 E2E 18 passed / 1 skipped。

## 0.6.0 - 2026-12-23

### 验收收口（2026-12-23）

- 版本收口为 `0.6.0`：同步 `backend/pyproject.toml`、`backend/uv.lock`、`frontend/package.json`、`desktop/src-tauri/{tauri.conf.json,tauri.bundle.conf.json,Cargo.toml,Cargo.lock}`；Windows 桌面预览包版本为 `0.6.0-rc.1`。
- 合入低风险依赖补丁：Python patch 组、`@types/react`、`@playwright/test` 与 `upload-artifact` / `download-artifact` / `upload-pages-artifact` 工作流动作；其余大版本升级（TypeScript 6、FastAPI 0.165、PyMuPDF 2.2、Pillow 13、@types/node 26、Tauri 2.13、Qdrant 1.20、Next 16.5）待验收后统一评估。
- 为 Next.js 应用与 Docsify 教程首页补充 Open Graph / Twitter 分享元信息，复用已上线的 `docs/assets/social-preview.png`；新增静态导出元信息回归断言。
- 文档基线同步至 `v0.6.0`：README、ROADMAP、`docs/version-and-access.md`、`AI_CONTEXT.md` 更新版本、升级入口与桌面预览说明。

### 前端 UI 重构：Warm Obsidian 全深色体系（2026-12-23）

- 设计系统与工程地基（P0）：引入 Tailwind CSS v4（`@theme inline` + `@layer theme, base, components, legacy, utilities` 级联层）、Radix 原语、Motion、Lucide、Sonner、cmdk 与本地打包 Geist Sans/Mono，无远程字体或 CDN；`tokens.css` 统一暖墨黑（`#0B0A08`）、暖纸白文字、Ember 橙 `#FF6A3D` 与青柠证据色 `#C9F27A`；新增 `components/ui/*`（Button/Badge/Card/Input/Dialog/Tabs/Tooltip/Switch/Progress/Skeleton/Toaster 等）、`components/motion/*`（Reveal/Stagger/BlurText/CountUp/SpotlightCard/Marquee/BentoGrid）与 `components/THIRD_PARTY.md`（仅 MIT 组件源码入库）；`desktop/scripts/build-frontend.mjs` 同步复制 `postcss.config.mjs`。
- 营销站重构（P1）：重做营销壳层（悬浮玻璃胶囊导航、新页脚、暖橙径向光/细网格/纸纹背景）、首页（词级标题揭示、CountUp 78.8% 证据卡、技术栈跑马灯、Bento 价值区、四步流程）及 `/demo`、`/demo/guide`、`/demo/experiments`、`/learn`、`/start`、`/architecture`；保留全部 E2E 文案与锚点，并修复 `buttonVariants` 未合并导致主按钮被 `bg-transparent` 覆盖的缺陷。
- 工作台壳层与核心 pane（P2–P3）：移除旧浅蓝作用域，侧栏改为分组图标导航 + Ember 激活条 + 动画 Tabs（`layoutId` 滑动指示条）；新增顶部上下文栏与 `⌘K`/`Ctrl+K` 命令面板（工作区跳转、站点页面、案例重置/复制链接/导航收起/减少动效）；新增 `StatusPill`/`ScoreRing`/`EvidenceCard`/`EmptyState`/`ErrorState`/`InfoBanner` 并接入工作区。`shell.css`/`workspace.css` 清除全部旧浅色硬编码，新增 9 档深色图表序列色与 P3 暖墨精修（纸标签编号、衬线报告引文卡、Ember 玻璃分数卡、卡片 hover 抬升与表格行指示）；修复命令面板 `dialog-in` 关键帧与居中位移叠加导致的面板偏移。
- Agent、设置与桌面外观（P4）：`SectionTabs` 修复分区 Tab 原先无样式、退化为实心按钮的问题；`/agent` 与 `/settings` 改为深色玻璃卡片、消息气泡/引用卡/快捷入口/状态列表/命令块布局，保留原表单、开关与文案；`site-chrome.tsx` 精简为紧凑页脚；`desktop/src-tauri/tauri.conf.json` 新增窗口 `backgroundColor: "#0b0a08"` 并将最小窗口调整为 `1024×640`。
- 打磨与清理（P5）：提高对比度 token（`--muted: #a79e8e`、`--faint: #948b7c`，`--faint` 由约 3.5:1 提升至全部表面 ≥ 4.6:1）；删除已无引用的 `experiments.css`，`landing.css` 仅保留共享 `site-kicker`/`site-button*` 等样式（804 → 107 行），移除 `shell.css` 旧站点头/页脚/移动菜单/移动端媒体查询与大段死样式（1062 → 612 行），清理 `experience.css` 旧营销样式并移除全部 `max-width` 移动断点（`workspace.css` 2001 → 1935 行），`base.css` 残留硬编码颜色改用语义 token；新增根级 `MotionRoot` 让手动「减弱动效」偏好跨所有路由生效；修复 `BlurText` 与 `Stagger/StaggerItem` 在系统/手动减少动效下因 SSR 初始隐藏态未解除而导致标题和卡片不可见的真实缺陷；刷新 README/界面导览中的工作台截图。
- UI 审计问题修复（P6）：移除 `shell.css` 中重复的 `body { padding-left: var(--rail) }` 与过渡，侧栏偏移只由 `.product-content` 承担，修复工作台内容多左移 264px、1024px 顶栏重叠与营销页整体右移；`site-sidebar` 收起按钮补 `p-0`/`shrink-0`，图标不再被旧全局 button padding 压成 0 宽；`base.css` 为直接包含 checkbox/radio 的 `label` 强制横向排列，修复收藏岗位、档案/材料选项与 `.tracking-references` 竖排；`profile-enhancements` 三个故事输入补 `aria-label`；各主 pane 标题改为 `<h1>`（沿用 `.section-heading :is(h1, h2)` 视觉尺寸）；新增按 pane 实时更新 `document.title` 的平台无关标题映射与各导出页独立 `metadata`；命令面板快捷键提示按平台显示 `⌘K`/`Ctrl K`；删除未使用 `components/ui/{card,input,skeleton,progress,tabs,switch,tooltip}.tsx` 与 `TooltipProvider`，清理无引用旧选择器与 legacy CSS 硬编码颜色（改用 token/`color-mix`）；中文小字 10/11px 统一提升至 12px；新增 `e2e/layout.spec.ts` 与静态导出标题/几何断言。验证：`tsc`、`lint`、单测 36、`next build`、静态导出、桌面构建通过；静态 E2E 13/13、完整浏览器 E2E 18 passed / 1 skipped（含 1024/1280/1440 无横向溢出、顶栏不重叠、reduced-motion 标题可见）。
- 文档与视觉同步：把 `frontend/scripts/capture-docs.mjs` 改为基于公开静态案例确定性重拍，按最新深色界面更新 18 张 `docs/assets/*.jpg`（新增首页、案例首页/六步引导/四关实验、学习中心、工作台各分区、Agent 与三张 1440×1000 桌面视口图），删除 18 张过期浅色旧图与未使用的 `frontend/public/images/workspace-preview.jpg`；品牌 SVG（`readme-banner`、`social-preview`、`logo`、`learning-roadmap`、`architecture-overview`）与 `frontend/app/icon.svg` 统一为 Warm Obsidian 配色并重渲染 PNG，测试数改为 39；README 更新技术栈标签与指标、补充前端设计系统与案例首页截图；`docs/showcase.md` 扩为含 18 张最新截图、Warm Obsidian 设计系统/前端组件栈/无障碍与验证说明的完整画廊；`docs/version-and-access.md` 更新核查基线与本地案例入口，`tutorials/旧版/上手/10` 改用新岗位匹配截图，`AI_CONTEXT.md` 同步视觉现状与资源清单。验证：docs-site 单测 3 项、站点构建 0 坏链/0 禁用文件（285 文件，25 张 docs 素材）。
- 验证：`pnpm lint` 0 错误、`tsc --noEmit` 通过、前端单测 36 passed；`next build`、`DEMO_STATIC=1` 静态导出、桌面静态构建全部成功；静态 E2E 13/13；本地 SQLite demo 后端完整浏览器 E2E 18 passed / 1 skipped；Playwright 走查 1440/1280 全部公开路由与工作区无横向溢出、无控制台错误；键盘焦点/跳转链接/命令面板 Esc/OS 与手动减少动效均实测通过。

### 最小 Agent 教学衔接修复（2026-12-22）

- 课程产物接入：`mini_agent/retrieval.py` 兼容第 06 课 `evidence.json` 单条证据对象与第 08 课 `blocks.json` 预览块；第 07 课 `evidence_dedup.json` 识别为去重元数据自动跳过并提示。显式传 `--state-dir` 但目录不存在、为空或只有去重元数据时，明确打印「证据加载失败」并以退出码 2 结束，不再静默退回内置示例；启动行显示证据条数与来源（文件名/课次）。
- 中文混合检索：英文/数字按词切分并小写，中文按二元词切分并过滤「一下 / 哪些 / 证据」等提问虚词，附小型技术别名表；`查一下Python证据`、`查一下状态管理`、`我做过哪些Docker项目` 可正确命中，`查一下 Rust 证据` 返回空。CLI、Bridge 与 MCP 共用同一实现。
- Mock 回答更诚实：`EchoModel` 每轮先请求 `search_evidence`，命中时逐条引用 `[evidence_id]` 与原文，0 条命中明确说材料里没有相关证据、无法判断，工具报错明确说检索失败；`turns` 改为模型调用轮数（检索 + 回答 = 2）。
- 测试与实验：`mini_agent` 20 → 39 项（课程产物加载/跳过/报错、中英混合查询、Mock 三种结果、CLI 集成）；`bridge` 33 → 35 项；查询改写案例按新分词重新产出结果（基线 0.8000 / 改写 0.8000，q4 修好而 q5 回退，聚合持平并保留失败例）。

### 跨环境补验与文档整理（2026-12-22）

- 用本机 Ollama `qwen2.5:3b` 实测真实模型链路：`mini_agent --no-mock` 完成工具调用与结果回灌；后端 `POST /api/v1/chat` 在 `AI_PROVIDER=local` 下返回 `model.provider=local`、`fallback=false` 且答案通过引用校验；持久 Agent 的 `stream_provider(provider="local")` 流式返回 `tool_call` 与带 usage 的 `done`。接入命令写入 `docs/api-and-configuration.md` 与 `mini_agent/README.md`。见 [ADR 0052](docs/adr/0052-cross-environment-verification.md)。
- `desktop/scripts/test-install.ps1`、`scripts/docker-smoke.ps1` 补 UTF-8 BOM，修复 Windows PowerShell 5.1 无法解析中文字面量的问题；本机 Windows 11 核对 CI 构建的 NSIS 安装包 SHA256 与目录结构。
- 文档整理：README、ROADMAP、版本文档、评测文档、源码精读指南与个人作品路线改用面向读者的表述，聚焦可复现用法与验证范围。
- 仓库清洁：移除仓库级 `AGENTS.md`（工作区 AI 规则保留在仓库外）；清理 AI_CONTEXT、ADR、旧版课程、工具脚本与沙盒证据中的本机路径引用；补充 Ollama `qwen2.5:3b` 的磁盘占用（约 1.9GB）与 `ollama rm` 清理说明。
- 稳定性：需求审查的全局预算改用高分辨率计时；命中全局截止时间的超时不会因事件循环时钟粒度在同一时钟滴答内再发起一次检索（修复 `test_global_deadline_stops_later_requirements` 偶发失败）。
- 桌面文档补充安装校验脚本用法（含交互式 WebView 界面验证）；ADR 0052 改写为面向维护流程的验证说明。

### 教学体验与教程可信度收口（2026-12-21）

- 新增免安装「四关互动实验」页（`demo/experiments/`）：证据判断题、按当前公式实算的动态计分实验、开发者视角映射、Agent 执行事件回放（明确标注模拟执行）。只读公开案例数据，不调用模型、不产生费用；配套 3 项计分契约测试。
- 第 23 课贯通示范可运行：`step23_match.py` 真实算出四档结果与分数写入 `state/match.json`，`step24_plan.py` 读它生成 `state/plan.json`；改证据后分数与计划联动（实测补 Docker 证据 55%→66.7%、Docker 退出计划）。
- 新增 `lesson-23-matching/` 渐进式教学工程样板（starter / solution / tests / fixtures）；参考实现 4 项测试通过、起点实现 4 项失败，验证测试能区分完成度。
- 教程入口统一：首页与教程站「想先体验产品」优先指向免安装案例、本地 Docker 降为进阶；教程行号声明与源码逐条核对无过时；第 23/24 课产物段由规则笔记改为真实计算产物。
- README 顶部新增醒目的在线教程站入口。
- 新手入口修正：统一环境声明（01–03 写 `state/` 需要 Python，06 起启动本机 Demo），把「第 09 课环境说明」的歧义引用改为指向 `旧版/上手/09-第一次跑起来.md`，README 与「从这里开始」补下载仓库/安装 Python 说明并加入学习路线选择入口。
- 新增 [ADR 0051](docs/adr/0051-goal-level-execution-deferred.md)：B3b 目标级执行系统设计冻结，保持 deferred（不实现、不变更默认开关）。
- 入口与索引补齐：四关互动实验入口接入 README 顶部快链、「从这里开始」与教程站侧边栏；`examples/tutorials/README.md` 补入 `lesson-23-matching` 四目录样板的索引与可跑命令；开发者视角表的源码列改为可点击的真实 GitHub 链接，移除无用的 `href` 死代码。

### W06 G2 启用链路补齐

- 前端首页目标卡片在存储功能可用时提供确认保存与版本列表；同 digest 不重复保存，Demo 模式不请求新 API。TypeScript / ESLint / 单测 / 构建通过。
- SQLite 副本完成 Alembic 全链升级与 `f2b3c4d5e6f7` 降级/恢复演练；PostgreSQL 演练仍需数据库权限。功能仍默认关闭。

### 残余验收（D3 / F25 / E2）

- 真实 Chromium 三视口（1440×900、1280×720、390×844）走通静态 Demo 关键路径、键盘与无横向溢出，3/3 通过；截图留在仓库外 `tools/d3-screenshots/`。
- 20 目标 × 20 岗位、1000 Evidence、1000 分析规模下，单次目标聚合 6–9 条 SELECT，p50 8.68ms / p95 11.14ms，payload 8KB；暂不优化，记录回归阈值。
- 干净目录 mini_agent 20/20、bridge 33 项通过（独立目录条件跳过生产 eval 对比 1 项）。ADR 0050。

### 最终收尾 T01–T06

- 首页只保留一套服务端主要推荐，深链接真实定位 saved job / requirement / application / goal / action；URL 参数进入 workspaceRecord 与精确读取。
- 行动按能力去重且不污染要求层，决策读取已有学习进度；有效排期优先，未保存 override 与 actual hours 区分。
- 候选核实绑定真实 requirement/candidate 三元组与 revision，预算耗尽/超时诚实诊断；引文标签与撤回 UI 修复。
- 预算快照联合类型、红删终态、全来源依赖、旧版兼容与异步资源身份收口；分析可用性统一到 POST，删除后立即失效敏感视图。ADR 0049。

### 终审缺口收口（B3a / R05 / C2）

- 先分析后收藏时通过可选 `analysis_id` 建立精确 `saved_job_id` 关联；仅同用户、未脱敏且 JD digest 一致才写入，旧关联不覆盖。
- 目标预算快照列表按需计算 `source_status/can_reconfirm`，UI 展示版本历史、来源岗位、归档与重新预览；B3a 生命周期收口，仍默认关闭，B3b 保持可选未实施。
- 单条 Evidence 删除同步撤销引用它的候选核实记录，并通过隐私导出核验。ADR 0048。

### E1–E3 收口（发布、教学、评测边界）

- 发布文档标题与主线 SHA 修正为 `675acb2`；明确 rc.2 来自更早的 `9f140ce`、仅在授权 CI 环境完成 digest 拉取/启动/健康验收，匿名 403 与真实设备仍未验证，旧标签未移动。
- 教学入口补「成功运行 / 独立重建 / 独立改造并对照评测」三种成果边界；不新增同质课程，教学不访问真实 Evidence。
- 复用现有 v3 合成数据集复跑回归：20 case / 40 query / 70 claim，`status=passed`、`failures=[]`；`compare_runs.py` 与历史结果 delta 为 0。该结果不代表真实模型/用户准确率。ADR 0047。

### D1/D2 资源身份与 Demo 边界（D3 待验收）

- 首页目标聚合与计划列表按 workspace/user/caseMode/goal 资源身份门控，迟到响应不覆盖新目标；API 错误统一翻译为稳定中文提示，不暴露内部异常。
- Demo 聚合标注 `static_case`，不伪造候选检索、正式预算或 Agent；静态 E2E 准备脚本检查必要导出文件，缺失时明确要求重建，避免把陈旧导出误判为业务 404。
- 当前沙箱批量删除保护阻止 Next/Playwright 重建，D3 的真实浏览器与三种 viewport 验收未完成，保持待验收。ADR 0046。

### C1–C5 全链路一致性收敛

- C1：首页确定性下一步决策与浏览焦点分离，待办先定位具体 saved job / requirement / application，支持只含 ID 的详情 URL；旧 URL 保持可读。
- C2：候选检索必需/未知优先、全局请求与时长预算、诚实诊断与 0 预算状态；归一化空白不再伪装逐字引文。新增用户核实草稿记录（独立表、API、CAS 撤销、隐私登记、证据删除拦截），不直接写画像或发模型请求。
- C3：Claim 区分事实/建议/自述/计划；原文引用存在不等于语义支持，`semantic_review` 保持 `not_reviewed`，没有模型不 fail-open。
- C4：按规范标 V/待实施，教学面试案例保留，不冒充生产功能。C5：Agent 恢复/审批/预算定向 48 项回归通过，未合并执行内核。ADR 0045。

### B1/B3a 行动分层、有效排期工时与快照命名（全链路一致性整改）

- 目标行动区分技能学习、要求核实、资格核对、任选判断；同技能按更严格等级合并并保留全部来源。预算优先取最新有效排期的工时，跨岗位取更大估算；资格/任选/待核实项不排入学习周数，单独提示。
- 目标计划投影明确 `kind=goal_budget_snapshot`、`executable=false`，前端改为「预算快照」措辞，不冒充可执行排期。新增 2 项聚合测试；前端 31 单测通过。

### B2 目标计划确认幂等与资源隔离（全链路一致性整改）

- 预览摘要覆盖目标 ID/revision、关联岗位、来源分析与预算明细；请求体支持 `expected_goal_revision`。同一 request key 同内容返回原版本，不同内容或目标已变化返回 409。
- 前端稳定请求键并按工作区/用户/目标资源身份门控计划列表与反馈；新增 1 项幂等测试，相关 16 项与前端 31 单测通过。功能仍默认关闭。

### A3 目标计划快照删除传播（全链路一致性整改）

- `privacy.py::_redact_derived_data()` 在单 Evidence 删除时同步红删 `CareerGoalPlan`：来源 analysis ID 或快照内容命中即清整份快照、标记 `redacted`、清空 digest；无关计划不受影响。
- 新增反例测试；既有隐私与计划存储测试通过。ADR 0044。这是派生数据生命周期清理，不声称此前发生原文泄露。

### A2 统一分析可用性投影（全链路一致性整改）

- `analysis_availability()` 复用既有规则分逻辑，统一列表/详情/比较与 `JobAnalysisRead.availability`；输出 freshness、原因、来源状态与三个能力位。旧 `freshness: stale` 保留兼容。
- 前端将表单草稿变化与服务端可用性分开：历史分析仍可查看，但不能驱动当前报告/岗位建议；资格-only 与历史报告语义不变。新增 2 项接口反例测试，相关 23 项与前端 31 单测通过。ADR 0043。

### A1 统一岗位归属（全链路一致性整改）

- 新增共享 `services/job_links.py`：精确 `saved_job_id` 决定岗位分析；旧无归属分析只在唯一且未脱敏时作为候选，不自动认领。目标聚合与普通对比共用，不再按 JD 文本把 A 的分析显示给 B。
- `JobAnalysisRead`、比较结果与 Agent 投影输出可选 `saved_job_id`；前端历史恢复保留真实来源而非清空。新增反例测试先失败后通过，相关 28 项测试与前端 31 单测通过。ADR 0042。

### GHCR 候选镜像验证工作流

- 新增 `.github/workflows/verify-images.yml`：手动派发、按 digest 拉取候选镜像、用显式 Compose override 启动、等待迁移与 `/health/ready`、始终清理卷；`packages: read` 最小权限，不改动默认源码启动路径。首轮验证因 `ps`/`down` 步骤未传 `CARERELENS_IMAGE_TAG` 失败（启动与健康检查本身通过），已补齐环境变量后重跑。

### W06 G2 正式目标计划存储（默认关闭）

- 新增独立表 `career_goal_plans`（迁移 `f2b3c4d5e6f7`）：`user_id + goal_id + request_key` 去重、`user_id + goal_id + version` 唯一、goal 级联删除；保存确认时的预算快照、来源 digest、目标 revision 与状态。
- 新服务/API：确认前必须匹配 G2 只读预览 `expected_digest` 与目标预算；重复请求幂等、新请求递增版本；归档使用版本 CAS。不改 `LearningProgress.plan_id`（仍指 JobAnalysis）、分析计划、进度或历史报告。隐私导出/删除已登记新表。
- `GOAL_PLAN_STORAGE_ENABLED=false` 默认关闭：关闭时 API 404、无前端保存入口；启用需用户价值证据、迁移演练与审批。新增 [ADR 0041](docs/adr/0041-goal-plan-storage-off-by-default.md)、`.env.example` 与文档口径同步。
- 验证：新增 5 项存储测试（默认拒绝、零进度写入、幂等/版本、摘要冲突、跨用户与归档 CAS），目标聚合 10 项与隐私测试通过。

### W11/W12 发布与真实评测准备（外部阻塞保留）

- 新增 `docker-compose.ghcr.yml` 显式 override（后端镜像承担 migrate/api/worker/mcp，web 独立；不臆造 Compose 中不存在的服务）与 `.github/workflows/publish-images.yml`：仅手动派发、校验版本、最小 packages 权限、版本+SHA 双标签、provenance/SBOM，不打 latest、不自动建 Release。
- `docs/version-and-access.md` 明确「预构建镜像未发布」及拉取/迁移/健康/持久卷/回退等待验证项；README 不提供不存在的镜像命令。新增 [ADR 0040](docs/adr/0040-release-and-evaluation-boundary.md)。
- `docs/evaluation-and-operations.md`、`docs/community-projects.md` 增反馈模板与当前外部阻塞：无授权 JD/标注、无真实模型密钥、无自愿试学者、无 Traffic 权限、本机无 Docker 与 GHCR 发布许可；不编造真实准确率或试学数据。
- W12 本机实际运行冻结合成集 `dev_benchmark_v3`：四项核心指标均 1.0（passed），数据集 SHA256 `a2dddb525be9…`，运行提交 `21a15a5`，原始输出存 `eval/results/w12-synthetic.json`；**仅为合成回归，不是真实准确率**。
- 实际发布：工作流 `Publish images #49510409734`（源提交 `a5d999a…`）手动派发 success，推送 `v0.5.1-rc.1` + `sha-a5d999a…` 双标签；backend digest `sha256:b03a1b0bbe42…`，web digest `sha256:0df6c4fcc69e…`。未移动 `v0.5.0`、未打 latest。
- 运行验收：`Verify published images #49691762503` success——按 digest 拉取、显式 Compose 启动、迁移完成、API `/health/ready` 响应；匿名 manifest 仍 403，持久卷/Qdrant/升级回退未实测，README 仍不提供镜像命令。
- 收尾一致性：审计发现 rc.1 来自旧提交 `a5d999a…`，故从当前 `main`（`9f140ce…`）另发 `v0.5.1-rc.2`（`Publish images #49695018806` success；backend `sha256:4ae35b14b00d…`、web `sha256:dd325a6be36d…`），并由 `Verify published images #49695411074` 再次通过 digest 拉取与启动验证；旧标签未移动。
- 验证：YAML 解析、docs-site 链接与教程门禁通过。

### W06 G2 默认范围：统一预算只读预览

- `GoalOverview` 新增 `budget_preview`：从 G1 `actions` 的来源分析读取已有 `learning_path.estimated_hours`，同一技能跨岗位只计一次；复用 `schedule_stages`（sequential-weeks-v1）按目标的**单一**每周预算排周，输出阶段、总工时/周数、来源/要求 ID 与稳定 digest；缺估算的能力进 `unestimated`，不猜工时。
- 首页「目标岗位聚合」卡片显示统一预算与预览阶段；静态案例同契约。没有「保存目标计划」入口，不新建表、不改 `LearningProgress` / `LearningScheduleVersion` / 原分析报告。
- 文档：新增 [ADR 0039](docs/adr/0039-shared-budget-preview-only.md)，`job-matching-and-planning.md`、`business-growth-design.md` 口径同步。
- 验证：新增 1 项聚合测试（同技能只计一次、共同预算排周、digest 稳定、零写入）；该测试文件 10 项通过。
- 正式目标计划存储仍条件阻塞：需要 G1 用户价值证据 + W12 效果验证，并另立实体、迁移、导出/删除与审批；未做。

### W10 源码职责收敛：第一步（局部）

- 先举证再动手：`scheduler.py` 的普通与沙箱 CLI 环境构造重复 10 个键（4 个通用键 + 6 个 W09 预算键），生产调用面仅 2 处；文件收敛前后同为 1001 行，不为减行拆文件。
- 新增纯函数 `_agent_env(settings)` 收敛共享启动环境；`_cli_env()` 与 `_sandbox_cli_env()` 保留 facade 与原有键集合、cwd、白名单和沙箱隔离，不碰领取/租约/取消/恢复/事务。
- 新增 1 项回归测试（helper 确定性、无密钥、两条启动路径逐键一致）；定向 28 项、后端全量 639 passed / 8 skipped 与 Ruff 通过；W06 G2 路由新增后再次举证并消除 3 处重复开关门禁与 2 处重复写授权，行为不变。ADR 0038 增列大热点规模/耦合评估：Store 无直接 commit、网关无重复授权入口，未发现可安全抽离的事务逻辑，按边界不拆。 CI 首轮发现新增测试误设「普通 CLI 环境一定含 PYTHONPATH」（本机有、CI 无），已改为只断言沙箱路径始终存在；无 PYTHONPATH 环境重跑 639 passed / 8 skipped。
- 文档：新增 [ADR 0038](docs/adr/0038-evidence-driven-source-convergence.md)，`source-reading-guide.md` S06 同步；未拆 Store / 隐私 / 网关 / 前端热点。

### Agent 上下文预算与会话级记忆边界（W09）

- `runtime/agent/context.py` 新增 `input_budget()`：默认 48,000 字节输入上限（硬上限仍 60,000），显式预留 system / tools / citations / output / serialization，默认消息预算约 32,000 字节；token 只按字节近似估算，不宣称精确 tokenizer。六项 `AGENT_CONTEXT_*_BYTES` 可配置并由调度器传给普通与沙箱 CLI。
- `compact_turn()` 按完整工具调用/结果对淘汰历史，并把审批与未完成状态作为「状态（非指令）」写入摘要；`pack()` 保留 system 消息并计入预算，孤立工具结果不单独成组。
- `update_memory()` 支持用户撤回与「改为…」更正，约束/决策/撤回都带 `source=user` 与 `message_seq`；助手输出只进 `suggestions(confirmed=false)`，不晋升为已确认决策，不写长期画像。
- 裁剪后的结果只在确实有 `result_ref` 时给出有界 `read_tool_result_hint`（含授权与会话边界），不伪造 `has_more`；未新增历史搜索工具，不改 Runtime JSONL v1 或契约。
- 文档：新增 [ADR 0037](docs/adr/0037-agent-context-budget.md)，`desktop-and-agent.md`、`source-reading-guide.md`、`.env.example` 同步真实机制与配置项。
- 验证：新增 8 项上下文测试；既有 Agent CLI / 审计 / 模型一致性 / 网关回归通过。真实 provider 上下文窗口与精确 tokenizer 未验证。

### 作者示范案例包装与 RAG 单变量对照（W08）

- 新增 `examples/tutorials/course/bridge/cases/interview_review/`：为 W07 闭环补 Mermaid 数据流、固定基线 `91dac89`、真实 CLI 输出 `sample-demo.json`、失败例表、「上游已有 / 作者新增 / 读者实现」边界与五道面试讲解；明确不是学习者投稿、未进入生产功能。
- 新增 `examples/tutorials/course/bridge/cases/rag_query_rewrite/`：固定合成集 `bridge-rewrite-v1`（LF 归一化 SHA256 `a3be521f…`）、确定性查询改写脚本、阈值与真实 baseline/improved 输出；用现有 `eval/compare_runs.py` 校验受控变量。实测 Recall@1 **0.60 → 0.80**，并保留 q5「基线对、改造错」的回退例，不写成理想提升。
- 教学测试 29→33（新增 4 项 RAG 案例：指纹固定、结果可复现、唯一变量与失败例、对照脚本返回 0）；Ruff、教程门禁与 docs-site 通过。
- README 首页新增一条可运行命令、示范结果与学习路线；`tutorials/个人作品/README.md` 与 `改造任务库.md` A4/A5 增加作者示范入口；`docs/community-projects.md` 增作者示范专区并注明不是社区投稿。
- 未做：第三个「可靠 Agent Runtime」案例、真实模型/真实标注/真人试学；两个可复跑案例已达规范「至少两个示范」要求。

### 面试复盘最小闭环：教学案例（W07）

- 在 `examples/tutorials/course/bridge/` 新增 `review.py`、`review_cli.py` 与 `tests/test_review.py`，教学库只增加一张 `review_cases`（`(owner_id, request_key)` 唯一 + revision CAS）；复用 mini_agent/bridge 的词法检索与 SQLite，**不 import 生产后端、不写生产库与生产画像**。
- 闭环：抽取带原文引文的面试主题（问题/自述分别标记来源）→ 检索教学证据 → 待确认任务草稿 → 用户确认/编辑/拒绝/删除 → 成果引用已有 Evidence 且人工确认 → 画像更新提案 `pending/applied=false`。无证据或未知主题不生成任务，不把问题、自述或练习成果写成已证实能力。
- 稳定 `request_key` 去重、同技能跨案例只给关联建议不覆盖、跨用户隔离、revision 冲突检测均通过；重复确认/重复提交幂等。
- 文档：新增 [ADR 0036](docs/adr/0036-interview-review-case-boundary.md)；`bridge/README.md` 给出 `review_cli.py demo` 命令与边界；`tutorials/个人作品/改造任务库.md` A5 区分「作者示范新增」与「读者需自己实现」。
- 验证：新增 10 项教学单测（桥接测试 19→29）；未做真实模型抽取评测、生产写入路径、真人试学与 W08 案例包装。

### 目标级只读聚合与岗位—分析精确关联（W06 G1）

- 新增 `services/goal_overview.py` 与 `GET /api/v1/career-goals/{goal_id}/overview`：按目标 `saved_job_ids` 精确读取全部关联收藏（不再依赖第一页 50 条），汇总当前/过期/待分析/已删除岗位，按「类型 + 必需/加分 + 规范名 + 最低等级」归并要求（任选组与资格各自独立，`unknown` 不算满足），给出逐岗位状态、来源 `analysis_id`/`requirement_ids` 与候选行动；只读、不调模型/检索、不修改画像/计划/进度、不平均多岗分数。
- `job_analyses` 新增可空 `saved_job_id`（迁移 `f1b2c3d4e5f6`，无回填）：从收藏岗位发起分析且 JD 未改动时记录来源，`prepare_job_analysis` 校验归属与内容摘要；手动 JD 输入与既有运行输入哈希不变；来源信息写入 `report.input_snapshot.saved_job`，不作为新鲜度键。收藏 JD 被编辑后旧分析在聚合中标为过期，不自动改写。
- 缺来源的旧分析只在无歧义时显示为 `candidate`（`requires_confirmation: true`），不计入聚合；两家同文本岗位、重复未关联分析都会使其退回未分析。
- 前端：`workspace-home.tsx` 移除 `listSavedJobs(..., 0, 50)` 窗口与 JD 文本比较，新增「目标岗位聚合」卡片与按目标 ID 键控的请求（切换目标不串数据、失败可重试）；`career-tracking.tsx` 目标项显示聚合计数，预算按钮改为精确分析归属判断；`use-workspace.ts` 仅在从收藏打开且未改 JD 时携带 `saved_job_id`；静态案例提供同契约虚构数据。
- 文档：新增 [ADR 0035](docs/adr/0035-goal-level-aggregation.md)；`docs/job-matching-and-planning.md` 增加聚合口径与状态表；`docs/business-growth-design.md` 更新目标联动状态（G2 正式目标计划仍未做）。
- 验证：后端全量 630 项通过（8 项 skip；新增 `tests/test_goal_overview.py` 9 项）；前端 `tsc --noEmit`、ESLint 与既有 31 项单测通过。
- 未做：W06 G2 目标级正式计划持久化与统一预算（需另立迁移与设计）；旧分析确认归属写入接口；真实用户试学。

### 运行组合、配置自检与检索消融（W05）

- 新增 `deploy/profiles/`：demo / learning / full 三份组合示例，只组合现有环境变量，默认 Compose 行为不变；写明配置优先级与「换 Embedding 必须换集合并重建」。
- 新增 `services/runtime_profile.py`：区分配置、实际启用与本次降级。返回 `profile`、`semantic_embeddings`（Hash 明确为词法近似，不叫语义）、索引指纹、`key_present` 布尔与配置警告；`/api/v1/runtime/status` 增加 `runtime_profile`，桌面设置页显示运行组合与警告。不含密钥、Prompt 或模型响应。
- `retrieval/hybrid.py` 增加受控 `strategies` 参数（默认行为不变）；新增 `app/evaluation/retrieval_ablation.py`，对同一合成开发集跑 dense / sparse / exact / hybrid 的 Recall@K 与 MRR，输出固定标注「Hash/词法、非语义、非 CrossEncoder」与数据集指纹。
- 文档：`api-and-configuration` 增加三档组合；`agent-and-retrieval` 增加「已配置 ≠ 实际启用」；`evaluation-experiments` 增加可直接运行的消融命令；README 部署段指向 `deploy/profiles`。
- 未执行：真实 Qwen Embedding / Reranker 与 Qdrant 规模下的检索对照（本机无权重与 Key），文档已标注未验证。
- 验证：后端全部测试通过（新增 13 项：运行组合、警告、密钥不外泄、指纹、消融范围与非法策略）；前端 tsc/ESLint；docs-site 链接检查。

### 引用的确定性回查（W04a）

- `services/citations.py` 的引用记录改为可版本化结构：保留 `support` 兼容键，新增 `claim_id`、`evidence_refs[{evidence_id, quote, start, end}]`、`reference_check`、`semantic_review`、`review_method`、`confirmation`、`policy_version`。
- 偏移由原文逐字查找得出：只有逐字匹配才有 `start/end`；空白归一匹配保留 `exact_quote` 结论但不编造位置；超过 500 字的引文截断后不带偏移。
- `semantic_review` 固定 `not_reviewed`、`confirmation` 固定 `unconfirmed`——**不把「引文存在」写成「语义支持」**；Agent 消息展示「引文可在原文逐字回查 / 尚未语义审查」。
- 旧消息只有 `support` 时按原样显示；缺失字段一律视为未审查。
- 未实现：W04b 的模型语义审查、否定/反证处理与用户确认接口；报告仍只记录 `referenced_evidence_ids`（模型未给出逐条引文，无法伪造偏移）。
- 验证：新增 8 项引用测试；后端全量、前端 `tsc`/ESLint 通过。

### 要求级补证与引用生命周期底座（W03a，默认关闭）

- 新增 `services/requirement_review.py`：只对「待核实 / 部分支持」的技能要求做有界检索（默认最多 5 条要求、每条 3 个候选、总 12 条、单次 6 秒），产出候选与诊断。候选固定 `semantic_review: not_reviewed`、`confirmation: unconfirmed`，**不改变 `matches`、`score` 与学习计划**；检索失败记为 `degraded`，不把「没查到」当缺口。
- 新增 `services/evidence_dependencies.py`：统一提取产物的证据依赖，隐私清理改为调用它；未知或畸形结构按依赖处理，避免新字段绕过脱敏。
- `JobAnalysis.report` 增加 `analysis_schema_version: 2`、`input_snapshot`（JD 摘要、证据/画像修订号、删除代次、检索配置指纹、审查策略版本、自评摘要）、`referenced_evidence_ids`、`requirement_reviews`、`review_diagnostics`；评分方法仍为 `weighted_requirements_v4`，v4 历史记录保持可读。
- 「当前 / 历史」判定改为本地确定性比较：JD、画像修订、被引用证据是否仍有效、自评变化会使旧分析变为历史；换 embedding 配置只影响候选可比性。岗位列表、报告、学习对比、Copilot 与 Agent 工具都传入用户的有效证据集合。
- 新增 `REQUIREMENT_REVIEW_ENABLED`（默认 `false`）等预算配置；关闭时行为与之前一致。前端岗位分析新增「原文里可能提到、但画像尚未支持的要求」区块，直接打开候选原文并注明不参与评分。
- 设计约定见 [ADR 0034](docs/adr/0034-requirement-evidence-review.md)；未实现：W04 的语义审查与用户确认闭环、W03b 的新计分。
- 验证：后端 598 项测试通过（新增 10 项覆盖候选、降级、快照、新鲜度、隐私依赖与 REST 端到端）；前端 `tsc --noEmit` 与 ESLint 通过。

### 教学工程桥接 B1–B6（W02）

- 新增 `examples/tutorials/course/bridge/`：复用 mini_agent 的 Agent Loop、工具注册与合成证据，依次提供 FastAPI 问答与校验、SQLite 会话恢复、词法默认/可选 embedding 检索、SSE 事件、只读 MCP 客户端与服务端、Dockerfile 与容器说明。
- 独立依赖组 `requirements.txt`（固定 fastapi / uvicorn / httpx）与独立教学库 `bridge/.data/`（已忽略）；默认无密钥离线，FastAPI 缺失时 HTTP 测试自动跳过，其余测试仍可运行。
- 新增 19 项桥接测试与 `Bridge B1-B6` CI 任务；`check_tutorial_quality.py` 增加桥接契约检查（文件齐全、阶段表、非生产声明、Docker 未验证状态、不得引用生产后端）。
- 文档接入 README、课程总览、学习路线（10–30 分钟 / 7 天 / 21–30 天建议节奏）、个人作品路线与源码精读索引；不修改 `state/` 契约，不复制第二套 Agent Loop。
- 未验证：Docker 镜像构建（本机无 Docker）、真实 embedding 质量与真人试学；文档与门禁保留这些边界，不写成已完成。

### 文档与教学纠偏（W01）

- 架构说明新增「执行路径与责任」表：Copilot、Worker、Scheduler + Agent CLI、mini_agent、TypeScript M0 原型分别给出真实入口、职责与「不是什么」；README、桌面/检索文档、源码精读索引和 `agent-runtime/README.md` 统一指向该表，避免把协议原型当生产运行时。
- 按源码修正上下文窗口描述：`compose_answer` 实际取最近 6 条消息、每条 700 字（原文档写 12 条）。`docs/agent-and-retrieval.md` 与 C03/C06、旧版 02/05/19/20、面试问答同步。
- `mini_agent` 的参数语义改为明确互斥：默认离线（等价 `--mock`），`--no-mock` 才用真实模型；同时传入直接报错并以 2 退出，不再静默采用 `--no-mock`。新增 `tests/test_cli.py` 5 项，单测 15→20；README、品牌首图、社交预览与首页统计同步为 20。
- 纠正过期状态：`ROADMAP.md` 改用新锚点、公开 Demo 记为已发布、投递日期/跟进/备注/关联编辑记为已实现并补主线提交；`docs/business-growth-design.md` 与 `docs/version-and-access.md` 同步复核结论和基线 `00b1256`。
- 验证：`mini_agent` 20 项单测、教程门禁 159 文件 0 问题、docs-site 280 文件 575 链接 0 坏链。未改后端业务逻辑、数据库与 `contracts/`。

### 开源展示与 README 重构

- 新增品牌首图 `docs/assets/readme-banner.svg` 与方形 Logo `docs/assets/logo.svg`；README 首屏改为「品牌图 + 一句话定位 + 六个入口 + 五项指标」。
- 新增 `learning-roadmap.svg`（概念预备 → 项目主线 → 源码精读 → 独立改造）与 `architecture-overview.svg`（同步问答 / 结构化后台任务 / 持久 Agent 三条执行路径共用业务库）。
- 重做 `social-preview.svg` 并导出 1280×640 PNG，新增 `readme-banner.png` 供站外分享；移除重复的总览宣传图。
- README 按求职者视角重组：价值主张与「适合谁」、六个学习亮点、可离线跑通的最小 Agent、真实工作台界面、学习路线、核心架构、58 课里程碑、个人作品方向与作品结构、源码精读与面试、功能一览（导入/画像、岗位与排期、简历与报告、Copilot 与持久 Agent、数据边界）、仓库结构、四种部署方式、版本与验证、常见问题、社区入口与致谢。
- 未提供真实录屏/GIF 与真人试学数据；文档继续标注这些为待验证项，不以图片或截图代替验收。

### 职业工作区重设计

- 官网、工作区和开发学习使用各自的入口。职业首页根据真实资料与当前分析给出下一步，旧分区锚点及报告、分析与提案结果链接可继续打开。
- 目标支持编辑、关联收藏岗位、归档及恢复。投递可以编辑日期、备注和引用，选用实际简历版本，并保留阶段变更记录和并发保护。
- 学习页对同一岗位分析生成独立、可追溯的排期版本。查看预览或取消不会更改已生效安排。新排期保留原岗位分数、历史报告和学习进度。
- 林澈案例以实际操作记录六步引导进度，可跳过、重置或自由探索。问答展示预设问题和答复，导入提供可回查的虚构成果。
- 岗位分析和职业报告深链接按记录加载。目标和投递遇到并发变更时按字段合并，双方都修改的字段由用户选择。

### 工作台与文档（未发行）

- **公开免安装 Demo 已落地**：`Docsify Pages` 工作流在教程站下构建并发布纯前端静态案例到 `/careerlens/demo-case/`，无需 Git/Docker/账号/密钥；构建配置双模式（默认 standalone、静态 DEMO_STATIC=1），路径适配脚本处理子路径链接且不影响 API 拦截。链接在改动合并 `main` 后生效。
- **长期职业目标**（基础版本）：新增 `career_goals` 表与 API，工作台「成长与投递」分区可添加、归档/恢复、删除目标；目标只作计划输入，不自动生成能力事实。**目标编辑、关联岗位后驱动分析与学习为后续优化**。
- **求职投递跟踪**（基础版本）：新增 `job_applications` 表与 API，阶段按 `待评估→准备投递→已投递→笔试/面试→Offer→已结束` 流转并保留变更历史；来源删除显示「来源已删除」；不自动投递、不外发邮件。**投递日期/跟进日期/备注/关联资料的编辑入口与到期提醒为后续优化**。
- **任务工时覆盖**：学习看板可逐条调整预计工时，留空回退系统估算并标注「已调整」；调整不改变能力状态。
- **多维评分 UI**：评分区新增四状态占比条（充分支持/部分支持/待核实/确认缺口）与「至少部分有证据」覆盖率，分母为可计分组数，不展示录用概率。
- 两张新表已接入数据导出与账号删除；后端全量 583 项测试通过。
- 岗位匹配页新增「与你的目标岗位相关的项目实践」：按缺口名称映射到现行课程与改造任务，附成果回流指引；这是教学导航，不参与评分，不声称学完即满足岗位要求。
- 新增品牌首图、学习路线图、架构总览图与社交预览图（见上节「开源展示与 README 重构」）；README 首屏使用品牌图，示意图均标注为结构说明而非界面截图。

### 文档与学习路线

- 首页明确「职业规划 / 从零学习 / 打造个人作品」三层价值与四类用户入口，课程目录后新增个人作品改造方向。
- 新增[面试问答参考](tutorials/附/面试问答参考.md)：54 题的回答框架、源码依据与诚实边界，按 A/B/C 档映射现行课程，供把项目写进简历后准备面试追问。
- 新增[个性化学习排期改造示范](tutorials/个人作品/示范-个性化学习排期.md)：从需求、基线、设计、验证到作品与简历表达的完整过程；明确示例不是可抄的成品。
- 修复文档与功能不一致：成果回流链接指向第 07 课、Git 初始化步骤按路线 A/B 分开、教程编号与面试问答的旧编号映射到现行 C01–C18 / 01–58。课程 06/07 职责去重（06 讲简历表达、07 讲系统操作）。（任务工时覆盖与多维评分的口径后来已随实现更新，见本节开头。）
- 新增结课后的[打造属于你的项目](tutorials/个人作品/README.md)路线：两条改造路径、七步指南、A1–A8 改造任务库、项目设计与验收模板、个人贡献与简历表达；第 55/58 课、结课模板、贯穿练习说明与站点侧栏同步衔接。
- 课程复现与完整应用的边界写得更加明确；实践成果可沿现有证据与档案流程回到职业画像。静态公开 Demo 已实施，见本节开头。

### 职业工作台与界面

- 网页与 Windows 源码版共用可收起侧栏。画像、岗位、档案、报告、问答、测评和后台任务各有分区，可从任务结果回到对应页面。
- 林澈案例可修改每周学习时间、生成新报告版本、下载含中文排版的 Word 兼容文档（`.doc`）。退出时清理本窗口的练习数据并恢复原工作区。
- 报告预览展开八章，自我探索经确认后会当页显示写入的兴趣维度和来源。工作台支持系统及应用内的减弱动效设置。

## 0.5.0 - 2026-12-02

CareerLens 正式源码发行。Web 和 Windows 客户端源码都包含在本版本中。请在发行页选择 **Source code (zip)** 或 **Source code (tar.gz)**，也可以用 Git 切换到标签 `v0.5.0`。Windows x64 预览安装包采用独立的标签和下载入口。 [Windows 预览](https://github.com/wenmo-yu/careerlens/releases/tag/desktop-v0.4.1-rc.1)

### 从哪开始

- Web 用户按[快速开始](https://github.com/wenmo-yu/careerlens/blob/v0.5.0/README.md#快速开始)用 Docker Compose 启动。用合成经历可以试跑从导入、画像到岗位分析和报告的完整路径。
- Windows 源码版按[桌面启动说明](https://github.com/wenmo-yu/careerlens/blob/v0.5.0/desktop/README.md#从源码启动)运行 `desktop/scripts/start.ps1`。桌面宿主管理本机 API、Worker、scheduler 和 SQLite。
- 学习者可先读 18 篇概念预备课，再跟着 58 课主线逐步搭建自己的项目。 [固定版本的课程目录](https://github.com/wenmo-yu/careerlens/blob/v0.5.0/tutorials/README.md) · [在线教程](https://wenmo-yu.github.io/careerlens/)

### 本版本新增

- **岗位与学习**。收藏、编辑和对比多个岗位，按证据查看资格、技能覆盖、待核实条件及确认缺口。学习看板记录实际投入、练习产出和对应证据。
- **个人档案与求职材料**。合并选中的档案字段，整理 STAR 面试故事、个人简介、自我介绍和简历。草稿可编辑并保存版本，简历支持导出可编辑 DOCX。
- **导入与职业画像**。GitHub 项目可先预览，再选择导入。画像显示能力证据和引用覆盖，职业方向、课程以及可选自陈测评有各自的浏览和使用入口。
- **持久 Agent 与桌面**。会话保留记录，断线后可续看任务。专家子任务按预算执行，写入操作先审批，桌面可配置 Demo、兼容 API 或 Ollama。 [完整版本差异](https://github.com/wenmo-yu/careerlens/compare/v0.4.0...v0.5.0)

### 从 v0.4.0 升级与回退

1. 记下旧代码版本和启动时使用的 Compose 文件、项目名及配置。暂停 API、Worker、MCP 和桌面客户端的写入。备份并校验 PostgreSQL 或 SQLite、应用配置及凭据、用户资料目录和需要保留的 Qdrant 集合。Compose 用户请保留原数据卷，并沿用原项目名。
2. 在干净的副本切换到 `v0.5.0`，对照新版本的 `.env.example` 或生产模板补齐配置。Web 运行原部署对应的 `docker compose up -d --build`，由 `migrate` 服务先升级数据库。Windows 源码版使用同一配置启动，检查本机迁移和健康状态。
3. 检查 `/health/ready`、一条资料的证据回查和一次后台任务。使用自管鉴权的部署还要检查现有令牌及 MCP 受众配置。自管向量索引若遇到指纹不兼容，按配置参考用新集合重建。
4. 需要回退时先停新版本的写入，再切回 `v0.4.0`，恢复升级前相互匹配的数据库、索引和配置，最后启动旧服务。恢复点之后的写入需先单独保存，再按业务需要补录。 [迁移、备份、重建索引与认证](https://github.com/wenmo-yu/careerlens/blob/v0.5.0/docs/api-and-configuration.md) · [自动化检查](https://github.com/wenmo-yu/careerlens/actions/workflows/quality.yml)

### 详细变更

- 更新 GitHub 首页和技术文档导航。首页加入项目经历到求职材料的使用示例，补齐岗位收藏、GitHub 预览、个人档案、产出和学习进度的说明。
- 岗位收藏支持搜索分页、编辑和移除，并保留独立的分析历史。个人档案支持逐字段合并资料。文档草稿可选择获取模型措辞建议，用户核对后再采用。
- Windows 客户端的 Agent 外链由系统浏览器打开。安装回归覆盖编辑并重开 DOCX、重装后读取已保存简历。
- 工作台支持结构化个人档案、简介、自我介绍及可编辑 DOCX 简历。产物可预览、编辑与保存具体版本。可选取已确认经历，起草并保存带证据的 STAR 面试故事。
- 已保存 JD 可选择对比，显示当前技能组覆盖、资格、待核实项、确认缺口和预计学习投入。
- 岗位分析区分资格、技能分、待核实条件和证据冲突。资料有变化时提示更新画像。学习进度保留实际工时、成果证据和备注。
- GitHub 项目可先预览，再确认选中资料。导入分别返回项目数、证据数与失败诊断。

### 职业工作台与 Agent 稳定性

- 关闭 CLI 后再记录进程槽终态。账号注销、SQLite 并发和数据库记录失败分别验证进程回收。
- 会话先加载最近消息，可向前翻页并接收增量消息。Agent 支持文档导入、安全排版及已保存结果入口。
- 个人工作台从空白资料开始。岗位历史恢复原始输入。更改岗位、时间或自陈后，需要重新分析才可生成新报告。
- 明确区分待核实、部分支持与本人确认的缺口。分析保留岗位原文和招聘资格，学习路线考虑先修能力和可复用实践。
- Agent 可在审批后保存岗位分析与对应学习计划、记录学习进度或保存待审核画像建议。模型预算为最终回复保留空间并汇总网关测得的用量。

### Agent 协作与职业工作台

- 注销账号时同步删除 Agent 会话、审批、笔记、专家任务、邮件、角色和计划。删除 Evidence 时保留历史游标，清除旧代际正文并取消相关运行。升级时补清已有删除标记对应的记录。
- 职业工具使用当前 Run 配置的模型。JD 提取、报告及画像建议纳入模型额度，正式报告保存审批预览中的草稿。
- 失败的写入和委派消耗调用额度。嵌套专家共享根任务树的工具额度，并累计各次执行耗时。长结果按 UTF-8 序列化体积分页，资源列表支持搜索和续页。
- 可识别的每周学习时长和截止约束按最新用户输入更新。会话记忆记录用户确认与助手建议的来源。
- AppContainer 的模型转发与 CLI 事件读取并行，增量在模型生成期间保存。运行结束或取消时回收读取与转发任务。
- 研究专家可在父预算与工具权限下再委派一层。团队任务树展示委派来源，取消向下传播。队列名额不足时，工具返回允许的专家人数。
- 会话记忆保存用户历史约束与决策摘录。职业工具返回核验过的证据 ID，较大结果按章节分页读取。正式报告需核对草稿并审批后保存。
- 调度器独立报告进程心跳与准入进度。待核对文件写入可在工作台对照版本和实际内容后确认或放弃。

### Windows desktop preview

- 安装版 Agent 使用 AppContainer 和宿主管道。桌面身份迁移为当前用户 DPAPI 文件，旧 SQLite 升级出错时从校验过的快照恢复。
- 调度器延后超过限额的计划，暂停授权失效的计划。审批请求须携带对应 ID。结算前重新校验原令牌、租约、会话代际和资料删除代际。
- 同一 Run 支持多批专家委派及与审批交替恢复。角色会话使用冻结的模型、预算和结构化输出配置，长任务将较早工具结果压缩为持久检查点。职业工具覆盖证据、Wiki、岗位、学习路线和报告草稿。

- 安装构建随附 Python、API、Worker、scheduler、SQLite 迁移及静态工作台。安装包以独立的 desktop 预览标签发布，带 SHA256 和 Python 依赖清单。安装档改用 pypdf 解析文本 PDF。
- 安装后默认建立本机身份和实例密钥。在设置页可连接使用 HTTPS 和账号令牌的 CareerLens 服务，也可在本机配置 Demo、兼容 API 或 Ollama。Windows 使用 DPAPI 保存本机模型密钥。
- Agent 工作台按会话、对话与任务进度组织。可重开原任务、查看操作全文和证据原文，以及从进度自动打开专家任务。发送结果不确定时用同一请求键重试。
- 生产 Agent 增加有界上下文、安全断点、主动取消和按 Run 累计的模型、输入及工具预算。专家独立会话使用父预算分配并通过团队邮箱汇报。
- 文件 broker 逐用户和工作区授权，覆盖前核对来源版本。写入意图先持久化，恢复时核验磁盘结果。实例级进程统计使用独立运维权限。

### Desktop and Agent usability

- 生产 Python CLI 按模型网关的 SSE 事件实时输出，并把工具调用和结果转换成兼容 API 所需格式。审批保存整轮剩余工具、已完成调用和累计用量。达到轮数上限、模型截断或流未结束时记录失败原因。
- 排队输入随 Run 持久化，在调度领取后才追加进会话。运行和待审批的轮次都独占同一会话，模型读取截至本轮输入的最新历史。预热 CLI 未就绪时回收进程。
- Windows 源码启动从同一个回环地址 `127.0.0.1:8123` 提供页面和 API。桌面宿主通过 daemon 迁移 SQLite 并监督 API、Worker 和 scheduler。
- 持久 Agent 根据 scheduler 心跳接收新任务。不可用时返回 503，已有请求仍可按原 key 重放。实时面板从持久 Run 取状态，SSE 中断后从上次序号续订。待审批通知打开对应 Run。
- Agent CLI 的管道输出显式使用 UTF-8 JSONL，Windows 的本地编码设置不会再使中文 Run 因解码失败重试。
- 外部 MCP 连接器注册后立即持久化。普通会话可调用同工作区显式启用的只读工具，调用重查准入和配置指纹。握手、调用共享一次超时预算。
- 修复公开文档里的岗位对比 HTTP 方法、面试故事写入方法、Qdrant 降级口径和 API 文档的站内启动锚点。

### Documentation and delivery

- GitHub 首页、技术文档和界面展示增加 Windows 源码启动、持久 Agent 和外部 MCP，补齐 Web 与桌面进程图及 Run 时序。
- Desktop Host 在相关源码改动的 PR 和主分支运行，保留开发构建与校验值。新增标准源码 Release 时显式设置 Latest。

### Security and reliability

- 工具网关自行计算参数摘要，并核对审批绑定的工具和会话。Capability 同时核对有效租约、当前代际、fencing token、调用者权限和删除代际，数据库写入期间持有用户 scope 与 Run 锁。文件读取按字节上限读入。

- MCP 工具可在 AppContainer 内真实执行：connector 的启动命令与工作目录纳入配置指纹，stdio JSON-RPC 客户端完成握手、单次调用与进程收尾；失败返回可判定错误码，非文本结果不进入模型上下文。fixture server 已在容器内跑通，证据见 `docs/evidence/mcp-sandbox-e2e.json`。见 ADR 0033。
- 分离租户、MCP 与实例运维权限。生产默认关闭注册和指标抓取，数据服务解除宿主机端口映射。新增令牌有效期、受众绑定、轮换窗口与可信运维签发。
- 跨存储清理任务在关系库事务中持久化。账号删除撤销访问，回执显示实际清理进度；删除证据后受影响的报告与会话内容被清理。
- 调整 Run 租约恢复、取消响应和并发约束。工作台以服务器会话身份隔离数据，支持有界 SSE 续看和提交结果未知时的幂等重试。
- Qdrant 候选先由 SQL 核对租户与现存记录，再重排。新索引校验模型指纹，换代提供维护窗口重建与 ID 对账。本地检索改用词法 RRF，报告真实重排诊断。
- 区分 Demo、模型失败和显式降级。岗位提取可保留逐字引文、资格与备选组，画像模型候选保留有效引文位置。
- 账号删除回执在没有外部向量集合时正确显示已完成，不再停在 unknown；被隐私清除标记的 Wiki 页不再进入检索结果。
- 首次对话允许调用方自带 thread_id：新线程在首轮创建，不再是 404；只有属于其他用户的线程才拒绝。
- Quality Gate 增加生产 Compose 合并配置校验：数据服务不映射宿主机端口、入口回环绑定、鉴权开启、注册与指标默认关闭。

画像与推荐增强（已进入主分支，待正式 Release）：

### Added

- V4 M5 模型网关：`stream_provider()` 接入 OpenAI-compatible / DeepSeek 流式 SSE，逐字 delta、完整工具调用装配、白名单、429/5xx/超时有限重试、usage 与成本计量；demo/scripted 事件形状保持兼容。见 `docs/adr/0012-m5-model-gateway-provider.md`。真实供应商账号端到端仍未验证。
- V4 M5 写工具与审批闭环：新增 `agent_tool_ledger` / `agent_artifacts` 与 `save_career_note`；写工具必须经批准且 digest 匹配，同 invocation 只写一次；`pending_turn/pending_tool` 持久化到 Run payload，CLI/daemon 重启后只恢复原 invocation。见 `docs/adr/0013-m5-tool-ledger-and-approval.md`。这不是完整 OS 沙箱。
- V4 M5 工作区文件 broker：`AGENT_WORKSPACE_ROOT` 配合 `AGENT_WORKSPACE_GRANTS` 启用。写文件要求审批、内容版本和幂等账本，采用原子替换。策略与实际进程隔离见 ADR 0017 和 ADR 0029。
- V4 M6 Agent 工作台：`/agent` 最小界面可创建/选择会话、提交一轮、查看持久消息与待审批、批准/拒绝并展示 runtime/status/capabilities；轮询刷新，不另建前端事实源。见 `docs/adr/0019-agent-workbench-ui.md`。构建字体改为本地 CSS 栈，移除 `next/font/google` 网络依赖，离线/受限网络构建可复现。
- V4 M6 多任务树：团队父任务与最多三个独立子任务、角色工具范围、结果投影与引用核验、团队邮箱 `(team_id, message_key)` 去重、父取消级联；新增 `agent_tasks` / `agent_team_messages` / `agent_task_budget_use`。见 `docs/adr/0015-m6-multi-agent-task-tree.md`。
- V4 M8 持久计划：`agent_schedules` / `agent_schedule_occurrences`，`(schedule_id,due_at)` 幂等、`skip/run_once` 错过策略、禁用/撤销令牌拒绝触发，并接入调度器 tick 内部触发。见 `docs/adr/0016-m8-durable-schedules.md`。
- V4 M8 持久角色：`agent_roles` 保存角色版本与配置快照，长会话绑定；工具只能收窄不能提权（网关对工具报价与调用双向取交集），撤销令牌自动暂停角色。见 `docs/adr/0020-m8-role-lifecycle.md`。
- V4 M8 角色与计划联动：计划可绑定角色，触发时在角色持久会话中运行、使用角色 prompt，并把角色版本快照写入 `run.payload.role`，occurrence 记录 `role_version`；角色失效时拒绝触发。见 `docs/adr/0023-m8-role-schedule-linkage.md`。
- V4 M8 应用内通知与搜索：通知从待审批、失败 Run、失败任务与跳过计划派生，不建第二事实源也不外发；已读回执幂等；搜索只读、按用户隔离、每类有界。见 `docs/adr/0021-m8-inbox-and-search.md`。
- V4 M8 MCP 受控接入：connector 注册表默认禁用，启用是独立显式动作；`admit()` 校验命名空间、工具白名单、所需 scope 与配置 SHA256 指纹，撤销即永久禁用。网关把带命名空间的工具交给准入而不是内置工具表，且即便准入也在当时返回 `execution_unavailable`（fail closed）；执行器后由 ADR 0033 补齐。见 `docs/adr/0022-m8-mcp-connector-admission.md`。
- V4 M8 唤醒对账：scheduler 启动时以上一次心跳为 `last_seen` 对 `[last_seen, now]` 窗口对账，错过的 due 交给普通 trigger 复用 `skip/run_once` 与幂等；每次对账写 `agent_wake_reports` 作为可解释诊断证据。对账失败只记日志，不阻止调度器启动。见 `docs/adr/0024-m8-wake-reconciliation.md`。真实 OS 唤醒定时器与开机自启未做。
- V4 M2 开机自启与唤醒：默认关闭，`/settings` 可切换当前用户启动项（`HKCU\...\Run`，`--autostart` 启动时只驻留托盘）；唤醒只提供 `WakeToRun` 任务定义与显式注册入口，本机未注册。见 `docs/adr/0025-desktop-autostart-and-wake.md`。
- V4 M5 模型一致性服务器：本地 OpenAI 兼容服务器用真实 HTTP/SSE 覆盖增量、usage 缺失、工具分片、429 重试、5xx 与读超时，替代只靠 MockTransport 的验证；厂商端到端仍未验证。见 `docs/adr/0026-model-provider-conformance.md`。
- V4 M2 本地运维：`logs.configure()` 按进程滚动日志（幂等、可回退 stdout）；`python -m app.runtime.backup` 用 `VACUUM INTO` 生成一致 SQLite 快照并 `verify` 完整性/迁移版本，PostgreSQL 明确拒绝。见 `docs/adr/0027-local-logs-and-backup.md`。
- V4 M6 Agent 工作台完整化：提交后订阅 `/runs/{id}/stream` 显示实时事件与终态，新增计划、通知（可全部已读）与只读检索面板；轮询保留为断线兜底。见 `docs/adr/0028-agent-workbench-live-events.md`。
- V4 M9 执行隔离：`AppContainer` 沙箱模块与 T14/T16 攻击矩阵。裸容器下读宿主秘密、写外部路径、外网、注册表、UNC 全部被 OS 拒绝，工作区写入与 loopback（需管理员豁免）放行；证据存 `docs/evidence/appcontainer-attack-matrix.json`。与 scheduler 的管道接线未做。见 `docs/adr/0029-appcontainer-sandbox.md`。
- V4 M8 通知投递：Windows toast（WinRT，AUMID `com.careerlens.desktop`），XML 在 Rust 侧转义、文本限长、按 `fact_key` 去重，失败不影响应用内列表。见 `docs/adr/0030-desktop-notification-delivery.md`。
- V4 M6 工作台补全：任务树（父子任务与预算/错误）、窄窗口断点、Ctrl/Cmd+Enter 提交、SSE 事件面板。
- V4 M9 沙箱执行接线：`sandbox.popen()` 用 `CreatePipe` + `STARTUPINFOEX` 起容器内 CLI，线程泵喂 `StreamReader`（Proactor 不接受同步管道，`HANDLE_LIST` 被拒）；`AGENT_SANDBOX=appcontainer` + `AGENT_SANDBOX_RUNTIME` 启用，缺失即报错不回退。**已验收**：暂存运行时（解释器本体 + site-packages，非 venv）在容器内 import 成功、真实 CLI 发出 `runtime.ready`、完整一轮 Run `succeeded` 并落库消息（`docs/evidence/sandbox-run-e2e.json`）。见 `docs/adr/0031-sandboxed-cli-execution.md`。
- 任务重跑：`POST /api/v1/agent/tasks/{id}/retry` 以原角色/输入新建团队，旧记录不变；`TaskRead` 增加 `input`。见 `docs/adr/0032-task-retry-semantics.md`。
- 工作台：通知中心（只看未读、免打扰、单条已读、点击加载对应 Run）、任务树取消/重跑按钮。
- Daemon 控制面：单帧超过 64 KiB 返回 `frame_too_large` 并断开该连接，不再静默丢弃；契约同步错误码。
- Tauri 2 桌面宿主骨架：`desktop/` 提供 daemon 自动启动、命名管道 v1 控制、托盘、关窗后台与 NSIS 打包；`frontend/next.desktop.config.ts` 独立静态导出，主 `next.config.ts` 不变。见 `docs/adr/0014-tauri-host-and-daemon-control.md`。签名、自动更新与真实安装验收未做。
- Worker/Scheduler 心跳：`runtime_heartbeats` 由 worker 与 scheduler 每 5 秒写入，`runtime/status` 返回 `ok/stale/not_started`，不再把进程存在当成健康；`/health/ready` 的数据库/检索语义保持不变。见 `docs/adr/0018-runtime-heartbeat-health.md`。
- T27 依赖门禁：`scripts/verify_agent_runtime_dependencies.py` 在 CI 检查 Pi / OpenAI Agents SDK 依赖与 vendored 目录；Quality Gate 的 `agent-runtime-windows` 增加 M6/M8 测试；Dependabot 增加 `desktop/src-tauri` 的 Cargo 月度更新，Tauri major 不自动合并。
- 公开 Agent API：`GET /agent/artifacts`、`GET /agent/artifacts/{id}`、团队任务/邮箱、计划任务、持久角色、通知/搜索、MCP connector 与唤醒对账端点；OpenAPI 快照更新为 112 路径、127 操作、111 schema。

- V4 M3 持久 Agent 运行契约：`agent_sessions`/`agent_session_messages`/`agent_runtime_slots`/`agent_approvals` 与 `agent_runs.executor_kind, session_id`；ACK、settled、committed 三阶段分离，事件 seq 与 fencing token 同事务；每会话一个 CLI 进程，capability 限定到 user/session/run/attempt/generation；只读工具 `search_evidence`、`get_profile` 与流式模型网关。新增 39 项测试（含真实 CLI 子进程 + 桩网关），后端 344 passed，覆盖率 79.52%。见 `docs/adr/0010-m3-agent-runtime-contract.md`。
- V4 M4 Runtime Manager：预热池状态机（reserve 原子、绑定壳不回池、总进程上限）、两路并发准入、租约/fencing、旧代拒绝、崩溃退避补充与 `runtime/status`、`runtime/capabilities` 诊断；两个并发会话、6 个排队任务、崩溃重试、长任务超时均有测试。调度器入口要求 `AGENT_RUNTIME_ENABLED=true`，默认不启动。见 `docs/adr/0011-m4-runtime-manager.md`。
- V4 M2 第一步：daemon 从原型迁入 `backend/app/runtime/daemon/`（`contract` / `supervisor` / `control_ipc` / `lifecycle`），入口 `python -m app.runtime.daemon --api-exe <path>`；契约文件缺失时回退内置副本，新增 45 项 daemon 测试（41 项跨平台 + 4 项 Windows 专属）覆盖退避、熔断、握手、错误码与管道往返，后端覆盖率 78.65%；Quality Gate 增加 `daemon-windows` job。见 `docs/adr/0009-daemon-implementation-step-one.md`。
- V4 Daemon 协议：新增 `contracts/daemon-control-v1.json`，冻结本机管道控制面的握手、5 条命令与 6 个错误码，并在 daemon 原型上按契约实现；14 项端到端检查通过。见 `docs/adr/0008-daemon-control-protocol-v1.md`。
- V4 M1 原型：用户级 daemon 原型验证单实例锁、`KILL_ON_JOB_CLOSE` 进程组回收、API/Worker 监督与退避重启、按 SID 限定 DACL 的命名管道控制面；10 项端到端检查通过（含强杀 daemon 后无孤儿）。原型在仓库外，结论与未做项见 `docs/adr/0007-m1-daemon-supervision-prototype.md`。
- V4 打包事实：PyInstaller 冻结后 `sys.executable -m app.runtime.parse_input` 会退化成“重跑主程序”，PDF/DOCX 上传必然报 `Unable to parse this file`；需在入口分发解析子进程，并补 `--collect-all pymupdf`、`--collect-data docx`、`--add-data pyproject.toml`。补齐后 PDF/DOCX 解析与 `app.version=0.4.0` 在打包产物中验证通过，详见 ADR 0005。
- V4 M0 原型证据更新：打包产物上跑通完整业务链路（注册→证据→画像→chat→Run SSE，16 条事件，Run `succeeded`）与业务级审批两条路径；AppContainer 受限进程可启动，并观察到「宿主可写路径在容器内被拒、系统文件仍可读」的差异。单 exe 只跑 API 会让 Run 永远 `queued`，桌面启动器必须同时拉起 API 与 worker。见 `docs/adr/0005-m0-static-export-packaging-and-job-object.md`。
- V4 Runtime 契约：新增 `contracts/runtime-jsonl-v1.methods.json`，冻结 v1 五个方法与 11 个错误码（含可重试位、校验顺序、重复 id 上限），并在 `agent-runtime` 实现与测试，含旧代 `runtime_generation` 拒绝与事件种类/payload 必填校验；本机 23 项测试通过。见 `docs/adr/0006-runtime-jsonl-v1-method-registry.md`。
- V4 M0 原型：新增 `agent-runtime/` 自研 Agent Core 与 Runtime JSONL v1 双向 RPC 原型，用 ScriptedModel 验证模型→工具→回灌、审批屏障、取消和安全断点恢复；14 项本机测试通过，不接入真实模型、业务库或 OS 沙箱。结论见 `docs/adr/0004-m0-scripted-runner-prototype.md`，Quality Gate 增加对应 job。
- V4 M0 原型证据：Next.js 静态导出成功生成 7 个静态路由且资源引用齐全；最小 Tauri 2 宿主编译启动成功，WebView origin 为 `http://tauri.localhost`、16 个静态资源 200，跨源 API 需显式把该 origin 加入 CORS；PyInstaller onefile 后端入口能启动 uvicorn、返回 `/health/live` 200 并完成文本/文件基础解析；Windows Job Object 原型观察到进程数限制与关闭 job 终止子进程，AppContainer profile 可创建并删除。边界与未验证项见 `docs/adr/0005-m0-static-export-packaging-and-job-object.md`。
- 补充轮：三份带许可说明的本地量表（四维工作偏好 32 题、RIASEC 48 题、大五 20 题），题库为项目自写或仅参照公有领域构念，JSON 内记录未采用的 MBTI®/OEJTS/O*NET 等来源；确定性计分（80% 作答门槛、双极接近中点提示、RIASEC 代码一致性与分化度、大五反向题与分档），结果页给出方法说明与免责声明。
- 补充轮：`GET /assessments/instruments`、`GET /assessments/instruments/{id}`、`POST /assessments/instruments/{id}/submit`；画像概览新增 `assessments` 回显最近一次自陈结果，仍不进入事实画像与匹配分。
- 补充轮：GitHub 自备只读令牌导入（`POST /connectors/github/import`）：读仓库元数据与 README，令牌只在本次请求使用、不落库；注册表新增「自备只读令牌」等级并附最小权限创建教程。
- 补充轮：本地 HTML 另存为与用户导出 ZIP 解析（标准库实现，跳过 script/style、拒绝 ZIP 路径穿越）；连接器注册表按「用户导出 / 当前页采集 / 自备令牌 / 需授权」真实标注能力，OAuth 明确标为未实现；粘贴公开链接生成待确认证据卡，只保存用户所填文字、不访问链接。
- 补充轮：五种画像模式与模块开关（只改展示与软排序，不改事实/匹配分）、能力证据卡、证据锚定的面试故事库；浏览器当前页采集扩展到掘金/CSDN/知乎/小红书/GitHub，`authored/merged` 按用户自报处理、互动仍为兴趣线索；Run 事件渲染为带序号/耗时/代次/失败状态的步骤时间线。

- 前端工程补齐：`app/error.tsx`、`app/loading.tsx`、`app/not-found.tsx` 与站点图标；接口不可用时不再是白屏，404 有明确出口。
- 首页产品截图改为新版工作台真实渲染，不再是旧配色截图。
- `GET /metrics`：Prometheus 文本格式的请求计数、延迟直方图与并发数，标签用路由模板而不是原始 URL（避免每个用户 ID 生成一条序列）；`METRICS_ENABLED=false` 可关闭。
- Playwright 端到端测试：导入证据 → 画像 → 岗位匹配（走真实确认与 worker）→ 职业报告 → 下载入口，外加首页跳转与 404 页。
- 界面展示补齐 13 张真实局部截图（导入结果、证据回查、能力证据卡、画像模式、分数卡、学习看板、课程目录、职业方向、报告证据目录、Copilot 引用、测评、质量观测、数据控制）；截图脚本现在可复现全部 23 张文档图片。
- 依赖安全：`Dependency Audit` 工作流（pip-audit + pnpm audit），与质量门禁分开，新披露的 CVE 不会阻塞无关 PR；Dependabot 改为 pip/npm/actions 三生态并分组补丁升级。
- 后端测试覆盖率门槛：`pytest --cov --cov-fail-under=78`，当前 82%。
- Import Hub 结果卡：文件上传与媒体解析后显示可读条数、待 OCR 页数、重复跳过数、失败原因和可点击的证据定位；旧 `.doc` 返回转换提示；扫描页明确标注「任务成功不等于读出文字」。
- 粘贴文本与浏览器互动采用同一证据类型判断：只描述收藏/点赞/关注的语句标为 `preference_signal`，不会被抽取为技能事实。
- `GET /profiles/{id}/overview` 与 `GET /profiles/{id}/agent-manifest`：只读画像统计、证据覆盖度和机器可读的 Agent 能力清单；Agent 只能提案，不能静默写长期画像。
- 工作台画像可视化：五类分布、技能矩阵、证据时间线、覆盖度、报告八章全览和匹配分数拆解，全部提供文字表格降级，不引入图表库。
- 本地职业目录 `roles.json` 与课程目录 `courses.json`，配套只读 API 与确定性推荐；课程优先链接项目自己的教程，不使用外部付费数据源。
- 保存与对比 2–3 份 JD（`saved_jobs`）、学习看板与进度记录（`learning_progress`）；进度只能关联已存在的 Evidence，不产生新能力事实。
- 自陈测评：工作方式偏好、可选活动兴趣、自填人格标签；另有约束条件与自定义画像维度。结果单独存储、可跳过/重做/删除，不写入事实画像、不改变匹配分。
- 运行时新增 `profile_cartographer`、`role_scout`、`curriculum_planner` 三个只读 specialist；`Coordinator` 预算参数化，新增 `delegate_many` 用于无依赖角色的有限并行。

### Changed

- 前端视觉：先收敛为单一令牌层并修掉重复 `:root`，随后整体改为「暖纸 + 墨 + 赤陶」的印刷编辑风，替换掉默认靛蓝 SaaS 观感。`app/styles/tokens.css` 仍是唯一令牌源，新增 `--serif`（Noto Serif SC）只用于标题，正文与数字保持无衬线。中文标题字距 0、字号上限 60px、容器 1200px、圆角收到 4–13px。
- 标题层级改用衬线后，`h1–h4` 统一 `letter-spacing:0`；`h5` 与表单控件保持无衬线，避免数字和输入框失去节奏。
- 技能展示不再用「可信度百分比长度条」：改为 5 格等级刻度 + 可信度高/中/低分档 + 证据条数。原来所有条目都是 70%，条长完全一样，等于没有信息。
- 空状态从「＋ 加一句话」改为带下一步动作：无画像时跳到导入框、无报告时跳到岗位匹配、Copilot 空态可一键填入示例问题。
- 运行记录里的单个操作按钮不再被 `.report-actions button { flex:1 }` 拉成满宽横条。
- CSS 拆为 `tokens / base / shell / landing / workspace` 五层，`globals.css` 只做 `@import`；不再存在"后一段覆盖前一段"的双设计系统。
- 工作台从营销式 hero 改为工具头 + 五步流程条；section 间距从 100px 降到 40–56px；空状态合并为一块说明，不再堆四个占位框。
- 画像分布改为 SVG 雷达图，类别少于三类时自动降级为条形；技能与覆盖度增加状态色与百分比，`pill` 状态标签中文化；新增/修正 `confirmed / supported / weak / pending` 四个状态样式。
- 工作台状态与副作用抽到 `lib/use-workspace.ts`（32 个 state、26 个 handler），`app/workspace/page.tsx` 由 830 行降到 336 行，只保留渲染。
- Run 事件序号改为数据库层 `UPDATE ... RETURNING` 原子自增，避免并行进度写入重复 seq；`delegate()` 失败时补发 `step.failed` 终态事件，并记录 `duration_ms`。
- 所有本轮新表都纳入隐私导出与账号删除清单；测评与画像变更会把已有报告标为 stale。
- 本地职业目录新增 `riasec` 字段，用于兴趣结果的方向线索匹配；线索只说明兴趣重合，不代表能力或市场结论。
- 测评代码按领域拆分：`api/routes/assessment.py` 只保留测评结果（快测 + 三份量表 + 历史），约束/维度/画像模式/面试故事移到 `profile_extensions.py`；请求模型移到 `schemas/assessment.py`；旧快测与量表统一走 `services/assessment.py` 的 `record_assessment`，不再各写一套落库与 stale 逻辑。前端 `assessment-card.tsx` 拆为编排 + 快测 + 答题器 + 结果视图 + 约束维度五个文件。

### Fixed

- 后台上传完成后可在任务中心打开导入结果，查看可读证据、待 OCR 页数与原文。浏览器回归覆盖 HTML 上传。
- 面试故事使用独立编号，同一账号可保存多条同名故事。新增回归覆盖相同长标题。
- 公开链接证据卡与 GitHub 导入的确认复选框被 `.link-card-form input { min-width:170px }` 拉成 170px 宽，与说明文字分离；改为 `min-width:0` 的 15px 复选框。
- 刷新工作台时不恢复已保存画像，用户会误以为数据丢失；挂载时重新拉取 profile、overview 与 evidence。
- 同一用户在 1 秒内连续提交同一量表会撞 `(user_id, instrument, version, taken_at)` 唯一键并返回 500：`taken_at` 改为 Python 侧微秒时间戳，SQLite 的秒级 `CURRENT_TIMESTAMP` 不再造成碰撞；补回归用例。
- 镜像启动即崩：Dockerfile 用 `uv sync --frozen` 读 `backend/uv.lock`，而 `pyproject.toml` 新增了 `prometheus-client` 却未重新 lock，容器报 `ModuleNotFoundError`。已重新生成锁文件（仅新增 coverage / prometheus-client / pytest-cov）。
- `pip-audit` 同时使用 `--strict` 与 `--skip-editable` 会把这个项目自己当成错误并以退出码 1 结束，扫描根本没开始；去掉 `--strict`。
- pytest 8.4.2 命中 PYSEC-2026-1845（UNIX 上 `/tmp/pytest-of-{user}` 全局可写，本地 DoS 与可能的提权）；dev 依赖升到 `pytest>=9.0.3,<10` 与 `pytest-asyncio>=1.0,<2`。生产镜像用 `--no-dev`，运行时不引入 pytest。
- Dependabot 的 Python 生态指错：仓库有 `backend/uv.lock` 且镜像由 uv 构建，应使用 `uv` 而不是 `pip`。
- GitHub 仓库地址带 `?tab=readme` 或 `#install` 时被误判为非法 `owner/name`：规范化时先剥离 query 与 fragment。

## 0.4.0 - 2026-11-19

Runtime release: long-running work moves off the request thread into a durable,
resumable background worker with a live task center in the workbench.

### Added

- Durable background runs for document/media import, Wiki compilation, job analysis, and career reports. The workbench supports progress replay, approval, cancellation, and opening saved results.
- A PostgreSQL-backed Worker with per-user serialization, idempotency, lease recovery, revision fencing, and structured specialist workflows; no Redis is required.
- A transactional evidence index outbox retries Qdrant writes and deletes without blocking successful database ingestion.
- Open-source maintenance setup: ROADMAP, Code of Conduct, Issue/PR templates, dependabot, and a Docker double-worker smoke job in the quality gate.

### Fixed

- Production build: SSE progress decoding now uses a manual `TextDecoder` instead of `TextDecoderStream`, which no longer type-checks under TypeScript's stricter `Uint8Array<ArrayBufferLike>` generic. `pnpm build` succeeds again.
- Job matching and learning-plan computation: priority labels stay local to each JD clause, `weekly_hours` is validated, and required work is scheduled before optional gaps.

## 0.3.0 - 2026-11-18

Knowledge organization release: compiled, versioned Wiki pages with query-time
mode switching and configurable model roles.

### Added

- Versioned Wiki pages compiled from evidence (`POST /api/v1/wiki/compile`). Content and citation changes bump the version; link bookkeeping does not. Rollback restores content and citations as a new version, and machine revisions are pruned before human ones.
- Short-handle citation mapping: the compiler presents `c000`-style handles to the model and resolves them back to stable evidence ids before persisting; unknown handles are dropped and inline markers stripped from page Markdown.
- Table row-identity guard: rewrites that silently drop source table rows are rejected at the single page-write path, instead of being persisted unnoticed.
- Query-time mode switching: `ChatRequest.mode = rag | wiki | hybrid` — build once (RAG index / Wiki page / both), then switch without rebuilding. Hybrid interleaves ranked RAG and Wiki hits without comparing incompatible scores. The workbench can compile selected evidence, switch modes, and open cited Wiki pages.
- Role-bound LLM providers via `MODEL_ROLE_BINDINGS` (answer/wiki/analysis/profile) and a two-stage cascading reranker (`RERANK_STAGES_ENABLED`, coarse top-15 → fine top-5) with lexical degradation on stage failure. Both are CareerLens's own designs, not copied from WorkBuddy or WeKnora.

### Fixed

- Answer composition now handles Wiki hits (which carry `page_id`/`slug`) as well as RAG hits (`evidence_id`); previously a Wiki citation could raise a key error in the fallback answer and the model citation allow-set.
- Wiki writes reject concurrent changes and unavailable evidence. Deleting a source removes affected Wiki pages or revisions and linked parsed blocks. Qdrant hits are checked against live database evidence.
- Uploads now persist source locations and stable evidence references. User-scoped deduplication also holds for concurrent inserts; profile approvals index only after committing.
- The cascade selects the fine top-k across the entire coarse shortlist. Both model-role and reranker settings are passed through Compose.
- Updated Next.js and its ESLint config to 16.4.5 for security fixes.
- Job scoring keeps priority labels local to each JD clause, makes missing required skills explicit, and schedules required work before optional gaps. Reports and Copilot no longer reuse outdated job analyses.

## 0.2.0 - 2026-11-18

A foundation release: robustness fixes plus a structure-aware ingestion layer,
source-level deduplication, and durable multi-turn context.

### Added

- Multi-turn conversations: `ConversationMessage` persistence with an Alembic migration, prior-turn context assembly into the generation input, and full history returned in the chat response and rendered by the frontend workbench.
- `manage`-scoped authorization for instance-wide evaluation and observability endpoints in `required` auth mode (open in `disabled`/`optional` for local demos).
- Structure-aware parsing contract (`ParsedDocument` / `ParsedBlock`) with durable `SourceDocument` records; PDF pages parsed with numbering and text/scanned classification (image-area heuristic), DOCX tables, CSV/TSV, and a widened upload whitelist. OCR keeps per-line boxes; ASR keeps segment timestamps.
- Source-level deduplication keyed on `user_id + content_hash`: re-uploading identical text reuses the evidence row and appends the new origin to `source_metadata["sources"]`, so duplicate uploads no longer inflate profile confidence.
- Remove suppression: a user-removed profile item is tombstoned and will not reappear on rebuild. Profile rebuild and confirmed corrections mark affected reports `is_stale`.
- Frontend document upload card (PDF / DOCX / TXT / MD / CSV) wired to the existing upload endpoint.

### Changed

- Backend Dockerfile now uses a two-stage uv build with `uv sync --frozen` against `uv.lock`, making dependency versions reproducible and allowing the `observability` extra (plus existing `ml`/`multimodal`) to be installed via build args.
- Report version allocation is now atomic: a `(user_id, version)` unique constraint plus bounded retry eliminates the `max(version)+1` race (migration renumbers any pre-existing duplicates).

### Fixed

- Restored the `backend/app/models/` ORM package, which a bare `models/` rule in `.gitignore` had silently excluded from the repository. Fresh clones can now import `app.models` and run the test suite (was: collection error).
- Fixed `hybrid_search` pairing each returned `content` with a loop-leftover record instead of its own `evidence_id`, which silently corrupted local retrieval and evaluation results.
- Approval of a profile update now commits the correction evidence, profile changes, and proposal status in a single transaction; a mid-approval failure can no longer leave orphan evidence behind.
- `/health/ready` now returns HTTP 503 with `status: degraded` when a dependency is unavailable, so orchestrators can stop routing traffic to unhealthy instances.

## 0.1.0 - 2026-10-16

### Added

- Evidence ingestion for text, documents, authorized Bilibili/Weibo exports, images, audio, and video.
- Evidence-grounded structured profiles, user-approved long-term memory updates, JD matching, skill gaps, learning paths, career reports, and LangGraph chat.
- PostgreSQL persistence, Alembic migrations, Qdrant hybrid retrieval, model and retrieval provider abstractions, and PostgreSQL checkpoints.
- DeepSeek/OpenAI-compatible and local Qwen routes with deterministic fallbacks.
- Authenticated MCP stdio/Streamable HTTP server, scoped access tokens, audit records, privacy export, and account deletion.
- Evaluation datasets, regression gates, model observability, OpenTelemetry integration, and GitHub Actions quality checks.
- Next.js workbench, Docker Compose deployment, production configuration template, service health checks, and disposable full-stack smoke tests.
