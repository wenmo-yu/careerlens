# 12 · 混合检索：Dense、Sparse 与 RRF 到底怎么拼起来

第 10 课你手算了 RRF，第 11 课建了索引。这一课把两件事接起来，看真实的混合检索怎么跑：Dense 一条榜、Sparse 一条榜，RRF 融合，然后你用 `--k` 和 `--drop-b` 两个实验亲眼看到排序怎么变。这一课还要按当前源码纠正一个流传很广的误传——"本地不走 RRF、项目没指定 k"其实是错的，本地就是 k=60 的标准 RRF。

阅读约 20 分钟，动手约 25 分钟。学完你能分清 Qdrant 服务端 RRF 与本地回退两条路径，解释版本差异，并亲手验证"一个命中变化就能改变排名"。 [上一课：11 把证据索引进 Qdrant](11-把证据索引进Qdrant.md) · 下一课：13 本地回退与三种模式

**对应版本**：按 Qdrant 1.15.4 与 `backend/app/retrieval/` 当前源码核对。
**对应源码**：`backend/app/retrieval/qdrant_store.py::rank_with_trace`、`hybrid.py::hybrid_search`、`examples/tutorials/lesson-05-rrf/main.py`。
**前置**：第 11 课的 `state/index_report.json`。
**本篇产出**：`state/hybrid_results.json`——默认、`--k 10`、`--drop-b` 三种跑法的排名对照。

> **概念回链**：两路榜单怎么融合，就是 [C08 混合检索与排名融合](C08-混合检索与排名融合.md) 的内容；k 和名次的作用在 [C04 RAG 与检索](C04-RAG与检索.md) 里第一次出现。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
i = read('index_report')
print('接上第 11 课：真相源 =', i['truth_source'])
"
```

## 第 1 块：两条榜是怎么来的

混合检索的直觉是：单一检索方式有盲点，两路一起上更稳。

- **Dense（稠密）**：把查询和文档都变成向量，算相似度。擅长语义相近但用词不同的情况（"简历" vs "履历"）。本项目默认用 Hash Embedding（`providers.py`），是为可复现，不是训练出来的语义模型。
- **Sparse（稀疏）**：用词频哈希 + IDF 风格的加权打分。擅长精确词项匹配（"Kubernetes" 这个词出现了）。**不是 BM25**——网上很多教程会写错这一点。

`hybrid.py::hybrid_search` 的本地实现能看到这两路打分：

```python
# backend/app/retrieval/hybrid.py（节选）
dense_score = _cosine(query_tokens, document_tokens)
sparse_score = sum(...) / max(sum(query_tokens.values()), 1)
exact = ...  # 精确匹配加分
```

**注意**：这是本地回退路径的实现。真正的 Qdrant 路径在这两条榜之上还做了 RRF 融合，下面讲。

## 第 2 块：RRF 在哪里做——按当前源码核对

这是本课最重要的技术事实。**这一节在代码精简后重新核对过**——网上和旧版教程里有几种流传很广的错误说法，都以当前源码为准纠正（和第 10 课口径一致）：

1. **有两条检索路径，各自做融合**。`search_evidence` 在 Qdrant 可用时走 `qdrant_store.py::rank_with_trace`；Qdrant 不可用时（`allow_fallback`）降级走本地 `hybrid.py::hybrid_search`。
2. **本地路径就是标准 RRF，k=60**。这是本项目自己写的公式，源码为证：

```python
# backend/app/retrieval/hybrid.py::hybrid_search（当前源码）
fused: Counter[str] = Counter()
for method in range(3):          # 三路：dense / sparse / exact 短语命中
    ranked = sorted(
        (rid for rid, row in scored.items() if row[method]),
        key=lambda rid: (-scored[rid][method], rid),
    )
    for rank, record_id in enumerate(ranked, start=1):
        fused[record_id] += 1 / (60 + rank)   # ← RRF，k=60，名次从 1 起
top = sorted(fused, key=lambda rid: (-fused[rid], rid))[:limit]
```

`service.py` 里本地路径的 trace 也明确写着 `fusion: local_lexical_rrf_v1`、`retrieval_method: local_lexical_rrf_v1`——名字里就带 RRF。**所以"本地回退不走 RRF"是错的**。

3. **Qdrant 那路的 k 不由本项目指定**。融合发生在数据库内部，k 由你部署的 Qdrant 版本决定。所以讲本项目代码可以说"本地 k=60、有源码为证"；讲 Qdrant 内部行为要按实际版本核对，不能背一个常数。

<details>
<summary>为什么反复较真这个常数</summary>

RRF 公式是 `score(d) = Σ 1/(k + rank(d))`。k 是平滑常数，来自原始论文，60 是常见默认值但**不是唯一正确值**。本项目本地路径恰好用的就是 60，与论文默认一致；Qdrant 服务端那路则取决于版本。

要命的是旧版教程曾写"项目没指定 k、Qdrant 默认 k=2、本地不走 RRF"——这三句现在**全是错的**。读者打开 `hybrid.py` 看到 `1/(60+rank)` 就会发现教程不可信。所以教程以当前源码为准，把三件事讲清：本地 k=60 有源码为证、Qdrant 那路按版本核、两路都叫 RRF 但实现位置不同。

</details>

**先预测，再核对**：

| 说法 | 对不对 | 依据 |
| --- | --- | --- |
| "项目自己实现了 RRF" | **对**（本地路径） | `hybrid.py` 的 `1/(60+rank)` |
| "本地 RRF 的 k=60" | **对** | 源码 + trace `local_lexical_rrf_v1` |
| "本地回退不走 RRF" | 错 | 本地就是 RRF，见上方源码 |
| "Qdrant 那路的 k 一定是 60" | 错 | 由 Qdrant 版本决定，项目未指定 |
| "稀疏检索是 BM25" | 错 | 词频哈希 + IDF 风格加权 |

## 第 3 块：跑实验——改一个变量看排名变

用仓库自带的教学脚本，它用标准库手算 RRF，不依赖服务、不依赖 Qdrant：

```bash
python3 examples/tutorials/lesson-05-rrf/main.py
python3 examples/tutorials/lesson-05-rrf/main.py --k 10
python3 examples/tutorials/lesson-05-rrf/main.py --drop-b
```

三个实验的意义：

| 跑法 | 改了什么 | 看什么 |
| --- | --- | --- |
| 默认 | 教学脚本的 k（以脚本默认值为准，见脚本 `--help`） | 基准排名（B 两榜命中排第一） |
| `--k 10` | 只改平滑常数 | k 越大，名次差异被压得越平 |
| `--drop-b` | 从榜 A 移除 B | B 掉到只命中一榜，排名下降 |

**注意**：教学脚本的 k 是个可调演示参数，**不一定等于本项目源码里的 60**——它故意让你改着玩，看 k 对排序的影响。要讲"本项目真实 k 是多少"，回到第 2 块的源码（`hybrid.py` 里是 60）；脚本只是让你理解 RRF 公式的行为，两者别混。

自定义榜单：

```bash
python3 examples/tutorials/lesson-05-rrf/main.py --rankings "A,X,Y,B" "C,U,V,B"
```

**预期观察**：`--drop-b` 后 B 从第一掉下来，A 和 C（各命中一榜且位置靠前）升上去。这印证第 10 课的判断——排序对输入变化敏感，不能当事实结论。

## 第 4 块：两条路径怎么选

`search_evidence` 根据 `settings.retrieval_backend` 决定走哪条路：

| 配置 | 路径 | trace 里的 fusion | 特点 |
| --- | --- | --- | --- |
| `qdrant` | `qdrant_store.py::rank_with_trace` | `rrf` | 真实稠密向量候选 + reranker 重排，融合在 Qdrant 侧 |
| 非 qdrant / fallback | `hybrid.py::hybrid_search` | `local_lexical_rrf_v1` | 词元余弦 + 词频加权 + 短语命中，标准 RRF（k=60）融合，可离线演示 |

`allow_fallback=settings.retrieval_backend != "qdrant"` 这行说明：非严格 qdrant 模式允许降级。这是"诚实标注基线"的体现——默认环境用可复现的本地方案，不假装每一步都连着真实向量引擎。

**两条路都叫 RRF，但别混成一个数**：本地 k=60 是写在 `hybrid.py` 里的；Qdrant 那路的融合参数在数据库内部。你在 trace 里看到 `fusion` 字段，就能确定这次到底走了哪条。

## 第 5 块：常见坑，提前绕开

| 现象 | 原因 | 怎么判断 |
| --- | --- | --- |
| 相信"本地不走 RRF / k=2"的旧说法 | 那是被代码精简推翻的错误 | 打开 `hybrid.py` 看 `1/(60+rank)` |
| 手算数字和代码对不上 | 位置起点（0 vs 1）、k、榜单条数不同 | 先对齐脚本的 k 和名次约定 |
| 以为改 k 会提升准确率 | k 只是平滑常数，不学任何东西 | 跑 `--k 10` 看只是顺序变化 |
| 把本地 k=60 套到 Qdrant 路径 | 两路 k 来源不同 | 看 trace 的 `fusion` 字段 |
| 把高排名当"支持结论" | 回到第 10 课三件事 | 排序 != 语义支持 |

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | 三个实验的排名变化、`--k`/`--drop-b` 生效 | `lesson-05-rrf/main.py` |
| 源码事实 | 本地 k=60 标准 RRF（源码为证）、两路 trace 标注不同、稀疏非 BM25 | `hybrid.py`、`service.py` 源码 |
| 未验证 | Qdrant 服务端 RRF 的具体数值、真实语义模型的检索质量 | 教学手算 + 本地路径，**未验证** |

## 本篇产物 → 被谁用

写入三种跑法的对照：

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('hybrid_results', {
  'default_top': 'B',
  'drop_b_top': 'A_or_C',
  'k_effect': 'flattens rank differences',
  'two_paths': ['qdrant: rank_with_trace/trace.fusion=rrf',
                'local: hybrid_search/trace.fusion=local_lexical_rrf_v1'],
  'local_rrf_k': 60,
  'qdrant_k': 'version-dependent (project does not set)'
})
print('已写入 state/hybrid_results.json')
"
```

下一课 [13 本地回退与三种模式](13-本地回退与三种模式.md) 会在真实 API 上比较三种检索模式，核对"实际命中"和"原始证据"——把今天手算的东西搬到系统里看。

## 独立挑战：手工构造一个"加权才翻转"的例子

本课的加权 RRF 挑战给了一组数据。现在自己构造一组：让两条路上榜的名次非常接近，使得"关键词路权重加倍"后排名刚好翻转。

步骤：① 先算无权重时的分数差（要让差值很小）② 预测加权后谁在前 ③ 用你写的 `fuse()` 验证。如果没翻转，调整名次让分差更小再试。

这题的价值在于让你亲手确认：**加权不是万能的，只有在分差足够小时才改变排名**。不要拿一个例子硬说"加权一定有效"。

## 下一步

第 13 课用 `lesson-03-chat-modes` 比较三种检索模式。你会看到一个关键区分：哪次走 Qdrant RRF、哪次走本地 weighted_score、Wiki/RAG 命中和 Dense+Sparse 融合怎么交错在一起。
