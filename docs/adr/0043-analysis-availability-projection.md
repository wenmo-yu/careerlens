# 0043. 分析可用性由服务端统一投影，不靠表单比较猜测

- 状态：Accepted（A2 已实现）
- 日期：2026-12-16
- 关联：用户体验与全链路一致性整改规范 A2（F03）、[ADR 0042](0042-saved-job-link-authority.md)

## 背景

列表接口会调用 `job_analysis_is_current()`，详情接口只做 `model_validate`，普通比较得到的是另一套 `freshness` 字符串；前端 `analysisChanged` 只比较当前表单与已打开分析。于是用户修改画像、删除候选 Evidence 或直接打开历史 URL 时，页面可能把历史分析当当前依据；同时历史结果又有合法查看需求，不能用一个 stale 标记粗暴禁掉所有读取。

## 决策

1. `services/jobs.py::analysis_availability()` 复用 `job_analysis_is_current()` 与 `snapshot_disagreements()`，输出 `freshness(current|historical)`、`freshness_reasons`、`source_status`、`capabilities(view_history/generate_current_report/use_as_current_job)` 与 `analysis_schema_version`。这是读取投影，不另算规则分，也不因候选检索配置变化修改分数。
2. `services/job_links.py::source_status()` 给出 `linked_current / linked_edited / linked_deleted / unlinked`；JD 编辑只改变来源状态，不删除或修改历史分析。旧 `freshness: stale` 字段在比较接口保留兼容，另加 `availability` 投影。
3. 分析列表、详情、岗位比较与新增的 `JobAnalysisRead.availability` 共用该投影；Agent `_analysis_result()` 沿用 A1 的来源字段。批量读取只查一次 profile / build status / live evidence IDs，不逐条全库扫描。
4. 前端把「表单草稿是否变化」和「服务端分析是否当前」分开：`analysisChanged` 仅描述未保存输入；`analysis.availability.freshness === "historical"` 时保留历史查看，但不再把该分析用于当前报告/岗位建议，并给出重新分析提示。没有在前端复制判断算法。
5. 资格-only 分析仍按自身输入与来源判断，不因没有画像被误标为无效；历史报告、进度与投递引用原 analysis ID，不自动重写。

## 验证

- 新增 `tests/test_analysis_availability.py`：详情/列表在同一投影下从 current 变为 historical，能力位随之变化；收藏 JD 编辑后 `source_status=linked_edited` 且历史仍可查看。
- 既有岗位比较测试改为检查 `availability` 投影，排期版本测试对比时剥离新增的可选字段。相关 23 项通过；前端 TypeScript / ESLint / 31 单测通过。

## 边界

网络校验失败时前端不能把旧数据伪装成 current；本轮只统一服务端投影与当前显示状态，未重写 409 的草稿恢复流程（C1/D1 后续处理）。真实模型、真人试学仍为外部阻塞。
