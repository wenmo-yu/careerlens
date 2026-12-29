# 0047. 版本状态、教学成果与合成评测边界

- 状态：Accepted
- 日期：2026-12-16
- 关联：[ADR 0046](0046-resource-identity-and-browser-boundary.md)

## 版本与入口准确区分

- `docs/version-and-access.md` 区分当前版本与体验入口。
- 历史标签保持不动，不把旧镜像冒充当前 `main`；正式发布固定 SHA/tag/digest，默认源码构建路径保留。

## 教学路径与成果边界

`examples/tutorials/course/mini_agent` 与 `bridge` 保持独立可运行；教学案例不访问真实 Evidence、不作为生产评测样本。`tutorials/学习路线选择.md` 增列三种成果：成功运行、独立重建、独立改造并对照评测，分别限定允许/不允许的表述，并统一指向课程说明、源码精读 S01–S10、个人作品路线与改造任务库。没有新增同质课程或把教学实现提升为生产事实源；`check_tutorial_quality.py` 173 文件。

## 复用既有合成回归

- 回归入口为 `app.evaluation.cli --dataset app/evaluation/dev_benchmark_v3.json --baseline eval/baselines/careerlens-dev-benchmark-v3.json`，覆盖冻结开发集的全部四项最低阈值。
- `eval/compare_runs.py` 基于同一数据集指纹与评测参数生成对照报告，复用既有评测设施。

