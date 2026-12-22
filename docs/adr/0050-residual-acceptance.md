# 0050. 残余验收：三视口浏览器、规模基线与干净目录教学复核

- 状态：Accepted（本机可完成项）；2026-12-22 补验与范围更新见 [ADR 0052](0052-cross-environment-verification.md)。
- 日期：2026-12-17
- 关联：[ADR 0049](0049-final-wrap-up.md)、最终收尾规范 F21/F25/F26/F28

## D3 / F26：真实浏览器三视口

使用 Playwright 驱动真实 Chromium，访问当前线上静态 Demo（`https://wenmo-yu.github.io/careerlens/demo-case/`），在 1440×900、1280×720、390×844 三种视口完成：案例落地页 → 岗位匹配 → 分值与要求表可见 → 连续 8 次 Tab 键盘移动 → Esc → 无横向溢出 → 无 pageerror。三种视口 **3/3 通过**。

截图保存在仓库外 `D:/work/career/tools/d3-screenshots/`：每个视口 landing/score 共 6 张。完整后端 E2E 由 CI Quality Gate 在真实 API + Worker + Web 上执行并通过；本轮三视口是自动化浏览器证据，不等同于真人视觉走查或 WebView2 真机验收。

本地旧 `.static-e2e` 导出与当前代码不同步时曾导致 `.hero-example-score` 缺失；改用线上当前 Pages 构建后通过，说明该失败是陈旧导出，不是业务缺陷。静态 E2E 准备脚本已有缺失导出守卫。

## F25：代表性规模基线

在干净 SQLite 上生成 20 目标 × 20 收藏岗位（共 400）、1000 Evidence、1000 历史分析；用 SQLAlchemy `before_cursor_execute` 计数并测 20 次 `build_goal_overview()`：

| 指标 | 结果 |
| --- | --- |
| SELECT 数/次 | 6–9 |
| p50 延迟 | 8.68 ms |
| p95 延迟 | 11.14 ms |
| p50 / p95 payload | 8192 / 8192 bytes |
| 机器 | Windows 11，Python 3.13.14，12 CPU |

结论：在当前规模下没有出现 N×M 爆发或超大 payload；先保留基线，不提前做批量 overview、无限缓存或分页重构。回归阈值建议：同规模 p95 < 50 ms、SELECT ≤ 12、payload p95 < 32 KB；超过再按来源 ID 批量读取/按需详情优化。原始输出在仓库外 `tools/perf_baseline.json`，脚本 `tools/perf_benchmark.py`。

## E2 / F21：干净目录教学复核

将 `examples/tutorials/course` 复制到仓库外 `tools/e2-clean/course`，完全不使用 CareerLens 仓库源码与配置：

- `mini_agent`：20 项 unittest 全通过；`main.py --question ... --mock` 正常输出工具调用与终止原因，无需密钥、后端或网络。
- `bridge`：33 项 unittest 通过；独立目录跳过 1 项「生产 `eval/compare_runs.py` 对比」测试，因为该脚本是仓库级评测工具，不属于可独立拷贝的教学工程。仓库内运行时该项仍执行并通过。测试已用 `skipUnless` 明确表达这一边界，避免把跨工程依赖误判为教程能力。

## 后续状态（2026-12-22 更新）

真实模型链路已用本机 Ollama 实测补验，Windows 桌面脚本已适配 Windows PowerShell 5.1，详见 [ADR 0052](0052-cross-environment-verification.md)。其余事项按对应 ADR 的范围决定执行：候选镜像不属于公开交付路径（ADR 0040/0052），生产面试复盘与目标级执行保持 deferred（ADR 0045/0051），独立学习者反馈通过 Discussions 与 Issue 持续收集。
