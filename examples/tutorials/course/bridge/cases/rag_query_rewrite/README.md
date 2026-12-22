# 作者示范：RAG 查询改写单变量对照（W08）

> 维护者提供的**可复跑教学实验**，不是学习者投稿。代码与数据见 [`rag_query_rewrite.py`](../rag_query_rewrite.py)、[`dataset.json`](dataset.json)、[`results/`](results/)；任务定位见 [A4 RAG 检索质量优化](../../../../../../tutorials/个人作品/改造任务库.md)。

## 固定版本与唯一变量

| 项 | 值 |
| --- | --- |
| 固定上游提交 | `91dac89`；本案例只增加 `cases/` 下的脚本、数据与结果，不改生产检索。词法检索补齐中英混排分词后，结果已按当前 `main` 重新产出（见 `results/*.json` 的 `git_sha`） |
| 数据集 | `bridge-rewrite-v1`，5 条合成查询，`recall_k=1` |
| 数据集 SHA256（LF 归一化后） | `a3be521fda547d1d28098b314965b3960996f6151a9a55230aa1c08834beb5e7` |
| 依赖 / 模型 | Python 3.13.14 本机（CI 3.12）；mini_agent 词法检索；**无模型、无网络、无真实标注** |
| 唯一实验变量 | 查询文本：baseline 原查询，improved 先经固定同义词表改写 |
| 受控变量 | 数据集内容（LF 归一化后）、SHA256、`recall_k`、查询条数、阈值文件 `minimums.json`、评分函数 |

`eval/compare_runs.py` 会强制校验受控变量；任何一项缺失或不一致都返回非零退出码，报告不得被当作有效实验结论。

## 可复跑命令（仓库根目录）

```bash
CASE=examples/tutorials/course/bridge/cases/rag_query_rewrite
python examples/tutorials/course/bridge/cases/rag_query_rewrite.py --mode baseline --output $CASE/results/baseline.json
python examples/tutorials/course/bridge/cases/rag_query_rewrite.py --mode improved --output $CASE/results/improved.json
python eval/compare_runs.py --baseline $CASE/results/baseline.json --improved $CASE/results/improved.json --output $CASE/results/comparison.md
```

前两条命令实际计算指标；第三条只比较已保存的运行输出，**不会替你生成数字**。`compare_runs.py` 提示两侧 `git_sha` 相同是预期现象：实验变量是运行时 `--mode`，不是另写一份代码。

## 实测结果（不是理想值）

| 指标 | 基线 | 查询改写后 | 变化 |
| --- | --- | --- | --- |
| `evidence_recall_at_k` | 0.8000 | 0.8000 | 0.0000 |
| `query_hit_rate` | 0.8000 | 0.8000 | 0.0000 |
| `failure_count` | 1 | 1 | 0 |

- q3「容器 部署 服务」：基线已能凭中文二元词（容器 / 部署 / 服务）命中 `ev-deploy`；改写为 `docker` 后同样命中。
- q4「智能体 记忆」：基线失败；改写为 `agent 状态管理` 后命中 `ev-agent`。
- **失败例 q5**：「Python 服务」基线命中 `ev-python`；改写时过宽规则把通用词「服务」映射成 `docker`，查询变成 `python docker`，Top1 变成 `ev-deploy`——基线对、改造错，仍保留在结果里。
- 结论：改写修好了 q4 却打坏了 q5，聚合指标没有净提升。这正说明单变量对照要看逐条用例，不能只看平均值。

逐查询明细见 `results/baseline.json` / `results/improved.json` 的 `per_query`；带解读的对照报告见 [`results/comparison.md`](results/comparison.md)。注意：合成集上的 0.8/0.8 不是真实业务召回率，也不是「已实现语义检索」的证据。

## 上游已有 / 作者示范新增 / 读者需自己实现

| 分类 | 内容 |
| --- | --- |
| 上游已有 | mini_agent 的确定性词法检索、课程 fixture 思路、`eval/compare_runs.py` 的受控变量校验；生产端已有 Dense+Sparse+RRF、重排与引用回查（本实验没有复用） |
| 作者示范新增 | 固定 5 查询集与阈值、单变量运行脚本、同义词改写规则及其 SHA256、真实 baseline/improved 输出、一个基线对/改造错的失败例、4 项可复跑测试 |
| 读者需自己实现 | 真正的 query rewrite 模型或规则集、标注查询与真实证据集、MRR/nDCG 等多指标、显著性或置信区间、失败门控与回退策略；不要把复用词法检索写成自研 RAG |

## 面试讲解要点

1. **为什么这是单变量实验？** 只有查询文本变了；数据集字节指纹、top_k、条数、阈值和评分函数都由 `compare_runs.py` 校验一致。若代码 SHA 也不同，只作为实验变量记录，不能代替受控变量检查。
2. **为什么保留改造后错误的 q5？** 只报聚合指标会掩盖过宽规则的副作用：本例改写修好 q4、打坏 q5，平均值持平，只有逐条看才能发现代价。真实改造需要给出失败例、原因（通用词误映射）和修复方向（领域短语限定或歧义门控）。
3. **同义词改写算语义检索吗？** 不算。这里没有 embedding、没有向量索引、没有重排；词表确定性、可复现，也正因如此容易误伤通用词。
4. **为什么不用生产评测脚本的数字冒充这个实验？** 生产评测口径和数据集不同；这里只用 teaching 脚本实际跑出的 JSON，再由通用对照脚本渲染报告。

## 还没验证

真实标注查询、真实 embedding / reranker、Qdrant 规模下的指标、真人试学均未做；本案例不宣称检索质量达到生产要求。
