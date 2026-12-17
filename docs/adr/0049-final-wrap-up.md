# 0049. 最终收尾 T01–T06：业务闭环、门槛契约与诚实边界

- 状态：Accepted（代码与可本机验证门槛完成；真实浏览器/匿名部署/真实评测仍按环境或权限阻塞）
- 日期：2026-12-17
- 基线：`b0430a4`（与远端 main 一致）
- 关联：最终收尾整改规范 F01–F28、[ADR 0048](0048-final-gap-closure.md)

## T01 首页决策与深链接

首页只保留一个主要推荐：有关注目标且聚合成功时使用服务端 `decision.primary`；无目标/加载中/失败时才显示通用降级推荐。`workspaceRecord()` 现在解析 `savedJob/requirement/application/goal/action`，`use-workspace.ts` 按 ID 精确读取收藏、投递与分析；`career-workspace` 分别为 ScoreBreakdown 和 ApplicationPanel 提供聚焦对象，WorkspaceHome 由 `focusedGoalId` 派生当前目标。聚合 key 不再被冒充成真实 requirement ID：决策目标携带真实 `requirement_id` 与 `analysis_id`。旧 `analysis/report/proposal` URL 保持不变，新增路由契约测试已注册进 `npm test`。

## T02 行动与工时

`_merge_action_rows()` 改为深拷贝生成独立行动对象，不修改 requirement 层；可复用技能按规范能力去重，不再按 priority 拆成两次，严格等级、最高优先级、每岗位 priority 与全部来源对均保留。学习决策读取 `LearningProgress` 的已核对/暂停/待提交作品状态：已核对不再重复排课，暂停不自动恢复，证据不足转为核实成果；有效排期 30h 优先于原始 18h，未保存 override 只标 `pending_override_hours`，`actual_hours` 不当作预计工时。要求层与预算 stage 的字段均向后兼容。

## T03 候选核实

`record_decision()` 在用户级事务锁内验证 `user → JobAnalysis → requirement → candidate → live Evidence`，伪造 requirement 或跨要求证据返回 422，过期分析返回 409；更新必须带 `expected_revision`，缺失 422、旧版本 409，撤回后重新核实使用当前 revision。核实 UI 显示具体选择、版本与撤回入口，无关和反证是不同动作，"可能支持"只引导用户到现有画像核对入口，不自动写 `ProfileItem`。引文标签显式区分 quote / normalized_match / reference_only；0 预算、关闭、未检查、局部覆盖与全局超时均显示诊断，不把未检查说成无候选。删除 Evidence 时清空草稿 note，已撤回记录不重复递增 revision，关联分析红删时同分析其他决定也失效。

## T04 快照生命周期与幂等

GoalPlan 前端类型改为联合视图：正常、旧版缺字段、红删分别渲染；红删只显示最小审计元数据，不虚构 stages 或来源按钮。新增统一 `snapshot_analysis_ids()` 覆盖 stages / unestimated / needs_attention / 顶层来源；未知形状按保守策略清理。`archive_plan()` 拒绝 redacted 终态，归档同版本幂等。旧请求无 fingerprint 明确 409，归档 key 不再重放，红删不可通过旧 key 恢复内容。保存/归档响应按 workspace/user/goal 资源身份判定，迟到写入不污染当前目标。

## T05 可用性、历史与缓存

`POST /jobs/analyze` 现在和详情/列表共用 `analysis_availability()`；前端区分保存的分析、当前可用分析与表单草稿，historical 记录仍显示原分数与失效原因，但不能驱动当前报告/目标。先分析后收藏会刷新当前分析与来源；已属于其他岗位的分析不会被新收藏夺走。Evidence 删除后立即清空本地敏感派生视图，再按 generation 更新刷新结果；EvidenceReference 的证据身份变化重置缓存。新增投递精确读取端点供深链接使用。

## T06 交付与阻塞

修正版本文档标题与正文矛盾：rc.2 仅在授权 CI 完成 digest 拉取、启动、迁移与 health 验证，匿名 403、持久化升级/回退、Windows 真机、真实模型与独立试学保持 blocked/未验证；当前镜像早于本轮主线，不冒充最终交付。T06 的浏览器三视口、全新 Compose、双 Worker/Qdrant、匿名镜像与真实用户路径没有在本环境取得实测证据，按规范不记为通过。

本轮没有开启 `requirement_review_enabled` 或 `goal_plan_storage_enabled`，没有新增 Agent 框架、B3b 目标级执行系统或生产面试复盘，也没有把合成评测当真实准确率。所有默认路径的 P0/C 与可复现 R 项均有反例或现有保障证明；外部阻塞单列，不影响默认功能继续可用。
