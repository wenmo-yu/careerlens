# Changelog

All notable changes to CareerLens are documented here.

## Unreleased

- 阶段 B 工程债与依赖治理：README 与文档站侧栏恢复详细导航（保留真实验证报告与部署预检入口）；`app/evaluation/cli.py` 移出覆盖率 omit 并补失败/数据集不匹配/无输出文件测试；新增 `scripts/check_coverage_floor.py` 守住关键包覆盖率下限并接入 Quality Gate；Quality Gate 增加 `uv lock --check`，新增版本/锁文件一致性测试 `backend/tests/test_dependency_sync.py`；Dependabot 改为月度并冻结非安全 major 升级；补充依赖升级策略与覆盖率口径文档、安全说明与变更记录。
- 阶段 A 质量收口：新增真实模型 Copilot 固定小样本（`eval/cases/career_copilot_golden_v1.json` + `eval/real_model_eval.py`）与[真实模型验证报告](docs/validation-report.md)，公开意图/引用/关键词代理/范围外/延迟与失败样例；新增部署预检 `app.core.preflight`（CLI、生产启动阻断、`/runtime/status` 与 `/runtime/capabilities` 的 `deployment` 报告、设置页警告），并补生产示例安全项；README 压缩为入口页，文档站侧栏收敛为核心路线/选读/归档，旧版教程移出默认构建，根 CHANGELOG 仅保留 Unreleased 与 0.6.0 摘要，详细历史归档到 `docs/changelog/archive.md`。
- Agent 并发与资源公平：新增 `AGENT_MAX_RUNNING_PER_USER`（默认 2）限制单用户同时执行的 Agent Run，领取时优先选择当前运行数更少的用户、再按 `created_at,id` 先进先出，避免单一用户的多专家团队占满全部全局槽位；当关联父任务仍在等待专家时，协调者 Run（`interrupted / awaiting_experts`）不占用每用户 `AGENT_PENDING_PER_USER` 名额，其排队子任务仍各自计数；团队结束后协调者恢复计入 pending；`/api/v1/runtime/capabilities` 返回 `max_running_per_user` 与 `pending_per_user`；同步运行时/多 Agent 契约、ADR 0011、Agent 与配置文档及部署环境示例；新增并发公平、名额释放与配置读取测试。
- 主/子 Agent 编排增强：`delegate_experts` 与团队创建 API 支持专家项可选 `depends_on`（同批角色、必须无环），有依赖的子任务以 `waiting` 创建并暂不可被领取；前置全部成功后释放为 `queued`，把前置专家的有界可回查结果摘要附到其首轮输入前；前置失败/取消时后续专家标为 `failed`/`error=dependency_failed` 并取消其排队 Run，父任务仍能收敛。调度器领取查询同时排除等待中的父子任务；重试父任务保留依赖图，重试单个叶子任务丢弃依赖。`delegation_playbook` 技能升至 v2，补同批依赖与两轮委派说明；工作台专家任务列表显示前置专家与等待状态；更新 multi-agent 契约与文档。新增测试覆盖依赖校验（未知/自依赖/环）、领取门控、结果交接与失败阻塞。
- 新增任务技能（Skill）层：`backend/app/skills/` 提供只读、文件化的 JSON 技能注册表（校验字段、唯一 id、意图归属）与 8 个内置技能（证据核查、画像问答与经历改写、缺口与下一步、方向评估、岗位匹配解读、引用审查、综合、主 Agent 委派手册）；Copilot 按意图把技能注入回答系统提示；Agent 主循环获得技能索引与 `delegation_playbook` 并通过只读 `load_skill` 工具按需加载；专家子任务与持久角色按其角色注入对应技能全文；`/api/v1/runtime/capabilities` 增加 `skills` 目录。技能不能扩大工具白名单、授予写权限或绕过审批。新增 `tests/test_skills.py` 覆盖映射、角色注入、工具调用与非法技能校验。
- 意图识别补范围外分支：Copilot 新增 `off_topic` 意图与 `scope_guard` 节点，问候、天气、写代码等无关问题不再检索证据或硬套画像作答；规则先命中明显范围外线索，结构化分类器新增只读 `off_topic` 输出，追问沿用上一轮的范围外判定；Agent 系统指令要求无关请求直接说明范围、不调用工具。新增回归测试覆盖天气、问候、写代码与正常职业问答及结构化分类。
- 无障碍语义修正：四关互动实验卡片标题由 h3 调整为 h2；学习中心右侧提示区的 `aside` 改为普通容器；工作台画像/岗位/成长/Agent 分区补齐中间标题层级，任务概览与质量评测概览标题改为 h2，后台任务与质量评测页保留单一 h1；`path-card`、`telemetry-card` 与 Agent 会话/任务侧栏由 `aside` 改为 `section`。axe-core 扫描全部 16 条公开路由 0 违规；静态 E2E 14/14、完整 E2E 18 passed / 1 skipped。


## 0.6.0 - 2026-12-23

- 源码版本 `0.6.0`；Windows 桌面预览标签 `desktop-v0.6.0-rc.1`。以 Warm Obsidian 全深色 UI、教程与文档同步、真实模型测试与依赖补丁为主的验收版本。
- 核心变化：Tailwind v4 + Radix + Motion 前端重构与无障碍/布局修复；`mini_agent` 与课程校准；持久 Agent / MCP / 任务树契约与实现持续收敛；发布与桌面预览构建通过。
- 详细验收记录、逐项修复与历史版本（0.5.0 及更早）见 [历史变更归档](docs/changelog/archive.md)。
