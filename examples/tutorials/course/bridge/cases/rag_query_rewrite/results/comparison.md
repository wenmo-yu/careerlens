## 实验：固定同义词查询改写对教学检索 Recall@1 的单变量影响

**对照状态：**✅ 有效对照 — 受控变量一致，可作为实验结论依据。

### 受控变量（基线与改造须一致）

- 数据集指纹（SHA256，须一致）：`a3be521fda547d1d28098b314965b3960996f6151a9a55230aa1c08834beb5e7`
- 控制变量 recall_k（须一致）：1
- 控制变量 case_count（须一致）：5
- 控制变量 minimums（须一致）：{'evidence_recall_at_k': 0.8, 'query_hit_rate': 0.8}
- 控制变量 baseline_file（须一致）：minimums.json

### 实验变量（预期不同，如实记录）

- 基线代码 SHA：65df2d6c9f119e34073fcf1ebc8a5f348b9c8b85
- 改造代码 SHA：65df2d6c9f119e34073fcf1ebc8a5f348b9c8b85
- 基线模型/环境：{"git_sha": "65df2d6c9f119e34073fcf1ebc8a5f348b9c8b85", "strategy": "baseline", "retriever": "mini_agent.retrieval.search (deterministic lexical)", "model": "none", "python": "3.13.14", "rewrite_rules_sha256": "a5d8bb7cb3944348a4a0ab768e75cdfb0e47742e2fecb68cdbab11279d12d24c"}
- 改造模型/环境：{"git_sha": "65df2d6c9f119e34073fcf1ebc8a5f348b9c8b85", "strategy": "improved", "retriever": "mini_agent.retrieval.search (deterministic lexical)", "model": "none", "python": "3.13.14", "rewrite_rules_sha256": "a5d8bb7cb3944348a4a0ab768e75cdfb0e47742e2fecb68cdbab11279d12d24c"}
- 本次只改变的因素：查询文本。baseline 使用原查询；improved 先用固定同义词表改写查询，再调用**同一个**词法检索函数。数据集 SHA256、recall_k=1、5 条查询、阈值与评分函数均一致。两侧 git_sha 相同是真实的：实验变量是运行时 `--mode`，不是另写一份代码，因此 compare_runs.py 的相同 SHA 警告属预期，不是环境不一致。

### 指标对照（由真实运行输出生成，不要手填）

| 指标 | 基线 | 改造后 | 变化 |
| --- | --- | --- | --- |
| evidence_recall_at_k | 0.8000 | 0.8000 | 0.0000 |
| failure_count | 1.0000 | 1.0000 | 0.0000 |
| query_hit_rate | 0.8000 | 0.8000 | 0.0000 |

### 解读（作者在脚本输出后填写）

- 聚合指标没有净变化：`evidence_recall_at_k` 与 `query_hit_rate` 都是 0.8000（变化 0.0000），`failure_count` 都是 1，两侧都达到 `minimums.json` 的 0.8 门槛。
- 逐条看是一好一坏：改写让 q4「智能体 记忆」命中 `ev-agent`（基线失败），但让 q5「Python 服务」从命中的 `ev-python` 变成 `ev-deploy`（基线对、改造错）。两者抵消，所以平均值看起来没变。
- 失败案例 q5：改写时过宽规则把通用词「服务」映射为 `docker`，查询变成「python docker」，Top1 变成 `ev-deploy`。修复方向：只对明确的领域短语（如「容器 部署」）启用别名，或对改写后进行证据回查与歧义门控，不把通用词无条件映射。
- 基线 q3「容器 部署 服务」已因中文二元分词命中 `ev-deploy`，不再依赖查询改写；这说明该实验测的是改写规则的净影响，而不是检索能力从无到有。

> 上方受控变量、实验变量与指标表由 `eval/compare_runs.py` 依据两份真实运行输出生成；本段解读由作者填写，表内数字未手工修改。合成教学集与确定性词法检索不代表真实业务召回率。

> 本表由 `eval/compare_runs.py` 根据两份真实运行输出生成。数据集指纹或评测参数不一致时命令返回非零退出码；合成集指标不等于真实业务准确率。
