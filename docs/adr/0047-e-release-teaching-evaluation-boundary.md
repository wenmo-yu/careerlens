# 0047. E 批收口：版本状态、教学成果与合成评测边界

- 状态：Accepted（文档与合成回归完成；匿名发布、真实设备、真实模型与独立试学仍阻塞/未执行）
- 日期：2026-12-16
- 关联：用户体验与全链路一致性整改规范 E1–E3、[ADR 0046](0046-resource-identity-and-browser-boundary.md)

## E1：版本与入口准确区分

- `docs/version-and-access.md` 标题改为「授权环境已运行验收，匿名拉取未开放」，核查基线更新为 `675acb2`；`ROADMAP.md` 当前主线同步。
- 当前已发布候选仍是 `v0.5.1-rc.2`，源提交 `9f140ce…`、backend `sha256:4ae35b14b00d…`、web `sha256:dd325a6be36d…`；`Verify published images #49695411074` 只证明**授权 CI 环境**按 digest 拉取、Compose 启动、迁移与 `/health/ready` 成功。匿名 manifest 403，未做匿名拉取、持久卷/Qdrant、双 Worker、升级回退与 Windows 安装包人工验收。
- rc.2 早于本轮 A/B/C/D1/D2 整改，镜像不包含这些改动。没有移动历史标签、没有打 latest、没有把旧镜像冒充当前 main；后续正式发布必须重新固定 SHA/tag/digest。默认源码构建路径保留。

## E2：教学路径与成果边界

`examples/tutorials/course/mini_agent` 与 `bridge` 保持独立可运行；教学案例不访问真实 Evidence、不作为生产评测样本。`tutorials/学习路线选择.md` 增列三种成果：成功运行、独立重建、独立改造并对照评测，分别限定允许/不允许的表述，并统一指向课程说明、源码精读 S01–S10、个人作品路线与改造任务库。没有新增同质课程或把教学实现提升为生产事实源；`check_tutorial_quality.py` 172 文件 0 问题。

## E3：复用既有合成回归

- 复跑 `app.evaluation.cli --dataset app/evaluation/dev_benchmark_v3.json --baseline eval/baselines/careerlens-dev-benchmark-v3.json`，结果 `status=passed`、`failures=[]`，20 case / 40 query / 70 claim，四项 minimum 均为 1.0；输出到仓库外 `tools/e3-eval.json`。
- `eval/compare_runs.py` 对照 `eval/results/w12-synthetic.json` 与本次输出成功生成报告，dataset SHA 与参数一致，各指标 delta 为 0。没有新建第二套评测基础设施。
- 这只是指定合成集上的确定性回归，不代表真实用户材料、语义审查准确率、召回质量或用户满意度。真实模型、标注集、独立试学者、真人设备与外部反馈仍未取得，按规范标记为阻塞/未执行，不用白名单正确率或固定分数替代真实评测。

## 发布边界

当前 main 上的新整改尚未进入任何已发布镜像或 Windows 预览；`requirement_review_enabled` 与 `GOAL_PLAN_STORAGE_ENABLED` 保持默认关闭；C4 生产面试复盘与 D3 真实浏览器验收仍待实施/待验收。
