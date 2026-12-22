# 改造评测实验：用数据证明你的改造有效

这份文档面向"做完一项改造，想把它写进简历并接受追问"的学习者。它**复用项目已有的评测工具**，不另建一套平行框架。核心纪律：指标由你运行自己的实现得到，不要提前填漂亮数据。 [评评测与运维](evaluation-and-operations.md) · [评测工具说明](../eval/README.md) · [改造任务库](../tutorials/个人作品/改造任务库.md)

## 先理解已有的评测工具

项目已有：

- `backend/app/evaluation/`：评测服务与 CLI，支持 F1、Recall@K、Supported Claim Rate 等指标；
- `eval/datasets/`：自定义数据集入口；
- `eval/baselines/`：冻结阈值（如 `careerlens-dev-benchmark-v3.json`）；
- API：`POST /api/v1/evaluation/sample`、`/run`、`/regression/benchmark`。

仓库自带的是**合成开发样本**，不是真实用户数据。v3 冻结集用于防回归，达到阈值只能说"在该冻结合成集上通过"——不要说成真实岗位准确率。详细口径见[评测工具说明](../eval/README.md)。

## 实验的通用结构

每项改造都按同一套结构做，指标才可比：

1. **固定数据集**：用冻结集或你自己构造的固定样例（要在报告里附上）。
2. **记录基线**：先跑原版，保存输出、指标与运行环境。
3. **只改一个变量**：一次只改你研究的那一个因素。
4. **跑改进版**：同样的数据、同样的命令，记录指标与延迟。
5. **失败案例**：至少列两个"改造后仍失败"的例子。
6. **环境留痕**：模型配置、数据集版本、依赖版本、运行命令。

## 八个方向的实验入口

| 技术方向 | 建议实验 | 对比什么 | 主要工具 |
| --- | --- | --- | --- |
| RAG | Dense / BM25 / Hybrid / Rerank 对照 | Recall@K、引用质量、延迟 | `evaluation/regression/benchmark` + 自定义集 |
| 文档处理 | 不同分块策略与证据召回 | 召回率、原文定位准确率 | 自定义 `eval/datasets/` + Evidence 指标 |
| Agent | 不同路由方式下的任务成功率 | 成功率、误路由数 | 固定样例 + 状态图走查 |
| 工具调用 | 参数错误、超时、权限拒绝 | 拒绝率、错误恢复 | 三道门与审批账本测试 |
| 上下文管理 | 不同历史窗口下的 Token 消耗与回答质量 | Token、Supported Claim Rate | 会话样例 + 评测 API |
| 多 Agent | 串行与并发任务执行耗时 | 耗时、结果一致性 | specialist 任务样例 |
| 持久运行时 | Worker 异常退出、重复提交、任务恢复 | 幂等命中、恢复耗时 | `worker.py` 场景测试 |
| 学习排期 | 不同预算与工时策略下的计划一致性 | 总周期、起始周、兼容性 | [排期示范](../tutorials/个人作品/示范-个性化学习排期.md) |

**不要提前填数据**：上表只给"跑什么、比什么"。真实指标必须由你的实现产生。

## 本地检索信号消融（可直接运行）

不接 Qwen 也能先跑一组**受控**消融：同一份数据、同一批查询、同一 TopK，只切换融合信号。

```bash
cd backend
DATABASE_URL="sqlite+aiosqlite:///:memory:" python -m app.evaluation.retrieval_ablation --dataset app/evaluation/dev_benchmark_v3.json --k 5
```

输出每种信号的 `recall_at_k`、`mrr`、查询数与 `retrieval_fingerprint`，并固定写明：

- 这是 **Hash/词法** 的消融，不是 Qwen 语义向量，也不是 CrossEncoder 精排；
- 数据集是仓库自带的**合成开发集**，分数接近上限不代表真实检索质量；
- `exact` 只统计整句字面命中，召回天然低，用来观察融合带来的增益。

记录进改造仓库时，必须同时带上 `dataset_sha256`、`k`、`fingerprint`，否则两次结果不可比。如果使用真实 Qwen / Qdrant 对照，在记录中写明模型、权重、容器与硬件；环境不具备时如实写明实验范围。

## 运行示例（RAG 对照）

基线（原版）：

```powershell
Set-Location backend
python -m app.evaluation.cli `
  --dataset app/evaluation/dev_benchmark_v3.json `
  --baseline ../eval/baselines/careerlens-dev-benchmark-v3.json `
  --output ../eval/results/baseline.json
```

改造后：只改你研究的那一项（例如分块长度），用**同一个** `--dataset` 再跑一次，输出另存 `improved.json`。然后写对照表。

自定义实验集放到 `eval/datasets/`，通过 API 的 `/evaluation/run` 传入文件：

```powershell
Invoke-RestMethod -Method Post http://localhost:8000/api/v1/evaluation/run `
  -ContentType application/json -InFile .\eval\datasets\my-experiment.json
```

**自动生成对照表**：把两次 CLI 输出分别存为 `baseline.json` 和 `improved.json`，用仓库自带脚本生成对照 Markdown（它会核对数据集 SHA256 与受控参数，判定「有效对照 / 未验证对照」，但不会替你填数据）：

```powershell
python eval/compare_runs.py `
  --baseline eval/results/baseline.json `
  --improved eval/results/improved.json `
  --output eval/results/comparison.md
```

输入 JSON 的 `environment` 字段请自己补齐 `git_sha`、`dataset_version`、`model_config`、`dependency_versions` 等；脚本只做对照，不运行评测、不编造指标。报告顶部会显式标注对照状态：只有数据集 SHA256 与受控参数全部齐全且一致，才是「有效对照」，可作为实验结论依据；缺指纹或参数不一致会标为「未验证对照」并返回退出码 `1`，只能当历史数据查看，不能当成有效实验结论。旧版结果若没有 `dataset_sha256`，需用更新后的评测 CLI 重跑。

## 结果模板（写进你的改造仓库）

```markdown
## 实验：<你的改造点>

- 数据集：<文件名 + SHA 或版本>，<样本数>
- 基线版本：<上游 SHA>，运行命令：<...>
- 改造版本：<你的 commit SHA>，运行命令：<...>
- 环境：<Python 版本 / 依赖版本 / 模型配置，无模型则写"确定性本地模式">

| 指标 | 基线 | 改造后 | 变化 |
| --- | --- | --- | --- |
| Recall@5 | <你跑出来的> | <你跑出来的> | <计算> |
| Supported Claim Rate | ... | ... | ... |
| 延迟（ms） | ... | ... | ... |

失败案例：
1. <输入> → <实际输出> → <为什么仍失败>
2. ...

局限：数据集是合成的、样本有限（按实际写）
```

## 面试怎么讲

不要说"我把召回率从 X 提升到 Y"就结束。按三段式：

1. **为什么选这个指标**：它衡量什么、不衡量什么（如 Recall@K 不等于事实正确率）。
2. **实验设计**：为什么固定这个数据集、只改这一个变量、如何避免过拟合到样例。
3. **边界**：合成集与目标用户分布的差距，哪些结论不能外推。

配合[面试问答参考](../tutorials/附/面试问答参考.md)的源码依据组织回答。

## 指标边界

- 冻结合成集上的通过只代表防回归，不代表真实准确率；
- 引用 ID 合法不等于语义支持正确，写结论时说明指标衡量什么、不衡量什么；
- 实验模板中的数值必须由学习者自己运行产生，仓库不提供预设结果。
