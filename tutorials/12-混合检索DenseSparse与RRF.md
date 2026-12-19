# 12 · 混合检索：Dense、Sparse 与 RRF 到底怎么拼起来

第 10 课你手算了 RRF，第 11 课建了索引。这一课把两件事接起来，看真实的混合检索怎么跑：Dense 一条榜、Sparse 一条榜、RRF 融合。你会**先自己手算排名，再从零写一个融合函数，故意制造三个错误**，最后回到生产源码核对一个流传很广的误传——"本地不走 RRF、项目没指定 k"其实是错的。

阅读约 30 分钟，动手约 40 分钟。学完你能：说清为什么两个分数不能直接相加、亲手实现 RRF 并解释每一行、用实验观察 k 和名次的作用、分清 Qdrant 服务端 RRF 与本地回退两条路径。 [上一课：11 把证据索引进 Qdrant](11-把证据索引进Qdrant.md) · 下一课：13 本地回退与三种模式

**对应版本**：Qdrant 与 `backend/app/retrieval/` 当前源码。
**对应源码**：`backend/app/retrieval/qdrant_store.py::rank_with_trace`、`backend/app/retrieval/hybrid.py::hybrid_search`、`examples/tutorials/lesson-05-rrf/main.py`。
**前置**：第 11 课的 `state/index_report.json`；会读 Python 列表和字典。
**本篇产出**：`state/hybrid_results.json`——默认、`--k 10`、`--drop-b` 三种跑法的排名对照。

> **概念回链**：两路榜单怎么融合，就是 [C08 混合检索与排名融合](C08-混合检索与排名融合.md) 的内容；k 和名次的作用在 [C04 RAG 与检索](C04-RAG与检索.md) 里第一次出现。

---

## 先看最终效果：学完你能做出什么

学完这一课，你能对着两张榜单，手算出下面的结果，并写出一个函数复现它：

```text
Dense（语义路）:  A  B  D      ← A 是"用 FastAPI 写过部署接口"
关键词（词项路）: B  C  A      ← C 是"收藏了 Python 入门教程"
                 ↓ RRF 融合（k=60，名次从 1 起）
最终排名:  B(0.03252) > A(0.03227) > C(0.01613) > D(0.01587)
```

注意一个反直觉的结论：**C 只收藏了教程，却在融合后排在 D 前面**，而 A 明明是真实项目经历。这就是为什么"排名靠前"不等于"这条证据支持结论"——排序和语义支持是两件事。这节课既要教会你怎么算，也要教会你不要把算出来的顺序当真理。

## 上一课留下的问题

第 11 课你建了索引，能把证据存进去、取出来。但用户不会用证据 ID 搜索，他会问一句大白话，比如"我有没有用 Python 做后端的经验"。系统要做的第一步是：**把这句话变成一组候选证据，按可能相关的程度排队**。

这就是检索。本课的"混合"指的是同时用两种思路排队，再合并。为什么要用两种？先看一个失败案例。

## 为什么只靠一种检索会失败

**只用关键词（Sparse）**：用户问"后端服务"，但证据里写的是"用 FastAPI 开发接口"，没有"后端"两个字——关键词检索找不到。

**只用语义（Dense）**：用户问"Kubernetes 部署经验"，语义检索可能返回"收藏了 Kubernetes 教程"——因为它俩文字相关。但收藏教程不等于部署过。

两种各有盲点，所以一起用。但要合并两条榜，先得回答一个问题：**两边的分数能不能直接相加？**

答案是不能。关键词分数可能落在 0–10，向量余弦在 -1–1，分布完全不同。直接相加等于"拿苹果加橘子"。RRF 的聪明之处在于：**它根本不用原来的分数，只用名次**。

## 第一层：理解 RRF 在算什么

RRF（Reciprocal Rank Fusion，倒数排名融合）的公式只有一行：

```
score(d) = Σ  1 / (k + rank(d))
           每一路
```

- `rank(d)` 是文档 d 在这一路里的名次（第 1 名、第 2 名……**从 1 开始**）。
- `k` 是平滑常数，压低头部名次的差距。本项目本地路径用 `k=60`。
- 一路都没命中的文档，得分为 0。

它只看"排第几"，不看"分数多少"，所以两条不同单位的榜可以安全合并。

**先预测，再核对**。用开头的两张榜，盖住答案，自己算 B 的分数：

- B 在 Dense 排第 2 → `1/(60+2) = 1/62 ≈ 0.01613`
- B 在关键词排第 1 → `1/(60+1) = 1/61 ≈ 0.01639`
- B 总分 `≈ 0.03252`

再把 A、C、D 都算出来（下表），你会得到开头的排名。**先算再往下看**，这是本节最重要的动手环节。

| 文档 | Dense 名次 | 关键词名次 | 计算 | 得分 |
| --- | --- | --- | --- | ---: |
| A | 1 | 3 | 1/61 + 1/63 | 0.03227 |
| B | 2 | 1 | 1/62 + 1/61 | 0.03252 |
| C | — | 2 | 1/62 | 0.01613 |
| D | 3 | — | 1/63 | 0.01587 |

## 第二层：从零手写融合函数

现在关掉教程，自己写一个函数。打开终端，确认在仓库根目录 `careerlens/`，新建一个练习文件：

```bash
mkdir -p my-practice && cd my-practice
touch rrf_practice.py
```

> Windows 用户：用 PowerShell 时，确认终端标题栏显示当前目录是 `careerlens\my-practice`。`touch` 若不可用，改用 `type nul > rrf_practice.py`。别让文件变成 `rrf_practice.py.txt`——在文件资源管理器里打开"查看 → 文件扩展名"确认。

### 第 1 步：允许自己先写一个会出错的版本

按你对公式的理解，先把函数写出来。多数人会写成这样：

```python
def fuse(rankings, k=60):
    scores = {}
    for ranking in rankings:
        for rank, doc in enumerate(ranking):   # ← 这里埋着一个错
            scores[doc] = scores.get(doc, 0) + 1 / (k + rank)
    return sorted(scores.items(), key=lambda x: -x[1])
```

别急着改。先问自己三个问题：`enumerate` 默认从几开始？同一路里文档重复出现会怎样？两个文档分数相同时，顺序稳定吗？把答案写下来，待会儿用测试验证。

### 第 2 步：逐行读懂正确的版本

对照下面这个版本，逐行看每一行为什么这样写：

```python
from collections import defaultdict

def fuse(rankings, k=60):
    if k < 1:
        raise ValueError("k 必须至少为 1")
    scores = defaultdict(float)                    # ①
    for ranking in rankings:                       # ② 每一路榜单
        seen = set()                               # ③ 本路已见过的文档
        for rank, doc in enumerate(ranking, start=1):  # ④ 名次从 1 起
            if doc in seen:                        # ⑤ 同一路重复只算一次
                continue
            seen.add(doc)
            scores[doc] += 1 / (k + rank)          # ⑥ 累加，不覆盖
    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))  # ⑦
```

逐行解释：

- **① 为什么用 `defaultdict(float)` 而不是普通 `{}`？** 因为第 ⑥ 行直接 `+=`。普通字典第一次遇到一个新文档时，`scores[doc]` 不存在，会抛 `KeyError`。`defaultdict(float)` 会给新键一个默认值 `0.0`。你可以把①改回 `scores = {}` 跑一次，亲手触发那个 `KeyError`，再改回来——这个错误你会记很久。
- **② 为什么两层循环？** 外层遍历"每一路"（Dense 一路、关键词一路），内层遍历这一路里的每个文档。RRF 的定义就是"对每一路的名次求和"。
- **④ 为什么 `start=1`？** `enumerate` 默认从 0 开始，但 RRF 公式的名次从 1 起。用 0 起会让 B 从 1/61 变成 1/60，所有分数都偏大且相对关系改变。这是最容易错的一行。
- **⑤ 为什么要 `seen`？** 如果同一路里 A 出现两次，按公式它应该只贡献一次名次（这一路的 A 就排那个位置）。不去重会让 A 被重复计分。
- **⑥ 为什么 `+=` 而不是 `=`？** A 命中两路，要把两路的贡献加起来。写成 `=` 会用后一路覆盖前一路。
- **⑦ 为什么排序键是 `(-分数, id)`？** `-分数` 让高分排前面（默认升序，取负就变降序）；`id` 作为第二键，保证分数相同时按文档 ID 稳定排序，不会因为字典顺序而每次跑出不同结果。

### 第 3 步：看中间结果

把下面的 `print` 加进去，观察每处理一路后字典怎么变：

```python
dense = ["A", "B", "D"]
keyword = ["B", "C", "A"]
scores = defaultdict(float)
for ranking in [dense, keyword]:
    for rank, doc in enumerate(ranking, start=1):
        scores[doc] += 1 / (60 + rank)
    print("处理完一路：", dict(scores))
```

预期输出（分数四舍五入到 5 位）：

```text
处理完一路： {'A': 0.01639, 'B': 0.01613, 'D': 0.01587}
处理完一路： {'A': 0.03227, 'B': 0.03252, 'D': 0.01587, 'C': 0.01613}
```

看到第二路处理完，B 反超了 A——因为 B 在关键词路排第 1，A 排第 3。**一个名次的差异，就改变了最终排名**。这正是开头那个"收藏教程的 C 排在真实项目 D 前面"的机制。

## 第三层：故意制造三个错误

好教程不是让你跑通一次，而是让你知道"错会在哪里"。做下面三个实验，每个都要先预测、再运行、再解释。

**实验一：把 `start=1` 改成默认（从 0 起）。** 排名会变吗？把 A、B 的新分数算出来。你会发现绝对分数变了，但 A、B 的相对顺序未必变——所以"分数对不上参考值"要先检查名次起点，而不是怀疑公式。

**实验二：把 `defaultdict(float)` 改成 `{}`。** 程序会怎样崩溃？记下 `KeyError` 出现在哪一行。这是"新键没有默认值"最直接的教训。

**实验三：给 Dense 榜加一个重复的 A**：`["A", "B", "D", "A"]`。不去重（删掉 `seen` 判断）时 A 得了多少分？去重后呢？理解为什么"同一路重复只算一次"。

补充一个**边界题**：空输入 `fuse([], [])` 应该返回什么？你的版本会不会报错？正确的答案是一个空列表 `[]`——没有榜单就没有候选，不能凭空造出结果。这也呼应课程反复强调的"没证据不推理"。

## 独立挑战：加权 RRF

现在的 RRF 对两路一视同仁。如果要让关键词路的权重是 Dense 的两倍，怎么改？（提示：把每路的贡献乘以一个权重系数。）

先用这组数据验证，别用开头的例子：

```text
Dense:    A  X  B
关键词:   B  A
k=60
无权重： A 在 B 前
关键词权重 2 倍：B 略高于 A
```

先写测试断言，再改函数。如果你改完发现开头例子里排名没变化，那不是你写错了——是那个例子的分差不够小，加权不足以翻转。这本身就是个教训：**不能拿一个例子硬说"加权一定改变排名"，要构造分差足够小的例子**。

## 第四层：回到 CareerLens 生产源码

上面你手写的是教学实现。现在打开生产源码，看真实系统怎么做。先用仓库自带的脚本跑三种模式（它用标准库手算，不依赖服务）：

```bash
python3 examples/tutorials/lesson-05-rrf/main.py
python3 examples/tutorials/lesson-05-rrf/main.py --k 10
python3 examples/tutorials/lesson-05-rrf/main.py --drop-b
```

| 跑法 | 改了什么 | 观察什么 |
| --- | --- | --- |
| 默认 | 脚本自带的 k | 基准排名（B 两榜命中排第一） |
| `--k 10` | 只改平滑常数 | k 变小，名次差异被放大；k 变大则压平 |
| `--drop-b` | 从 Dense 榜移除 B | B 只剩一榜命中，排名下降 |

> **别混淆两个 k**：教学脚本 `main.py` 顶部的 `K = 2`、名次从 0 起，是**故意设计的教学参数**，方便你改着玩。它**不等于**生产本地路径的 `k=60`。脚本是让你理解公式行为的放大镜，不是生产实现的复制品。

现在核对生产源码，回答三个流传很广的问题：

| 说法 | 对不对 | 依据 |
| --- | --- | --- |
| "项目自己实现了 RRF" | **对**（本地路径） | `hybrid.py` 里的 `1/(60 + rank)` |
| "本地 RRF 的 k=60" | **对** | 源码 + trace `local_lexical_rrf_v1` |
| "本地回退不走 RRF" | 错 | 本地就是 RRF，见上方源码 |
| "Qdrant 那路 k 一定是 60" | 错 | 由 Qdrant 版本决定，项目未指定 |
| "稀疏检索是 BM25" | 错 | 词频哈希 + IDF 风格加权 |

两条路径的分工：

| 配置 | 路径 | trace 里的 fusion | 特点 |
| --- | --- | --- | --- |
| `qdrant` | `qdrant_store.py::rank_with_trace` | `rrf` | 融合在 Qdrant 侧，k 由版本决定 |
| 非 qdrant / fallback | `hybrid.py::hybrid_search` | `local_lexical_rrf_v1` | 本地词元打分 + 标准 RRF（k=60），可离线演示 |

**为什么较真这个常数**：旧版教程曾写"项目没指定 k、Qdrant 默认 k=2、本地不走 RRF"——三句全错。读者打开 `hybrid.py` 看到 `1/(60+rank)` 就会发现教程不可信。所以本课的口径是：本地 k=60 有源码为证；Qdrant 那路按实际版本核，不背常数。

## 怎样判断自己真的学会了

把下面五件事都能做到，才算过关（不是"跑通一次脚本"）：

1. 给你两张新榜单，能**手算**出融合排名，误差在小数点后三位。
2. 能不看教程写出 `fuse()`，并说清 `defaultdict`、`start=1`、`seen`、`+=`、稳定排序各自解决什么问题。
3. 能解释"为什么不能把关键词分数和向量分数直接相加"。
4. 能说出"本地 k=60 与脚本 K=2 是两回事"。
5. 独立挑战的加权版本，能通过你自己写的、分差足够小的边界测试。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | 三种跑法的排名变化、`--k`/`--drop-b` 生效、手写函数通过断言 | `lesson-05-rrf/main.py` + 你的练习文件 |
| 源码事实 | 本地 k=60 标准 RRF、两路 trace 标注不同、稀疏非 BM25 | `hybrid.py`、`service.py` 源码 |
| 未验证 | Qdrant 服务端 RRF 的具体数值、真实语义模型的检索质量、"混合一定比单路好" | 教学手算 + 本地路径，**未验证** |

最后一条尤其重要：本课保留了合成查询和标注，你可以比较词法、向量替身、融合三者的 Recall@K 和 MRR。但请保留至少一条"融合也没排好"的失败样例——**不要发布"混合一定更好"的结论**。

## 本篇产物 → 被谁用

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
  'tutorial_script_k': 2,
  'note': 'tutorial script k and rank origin differ from production; for learning only'
})
print('已写入 state/hybrid_results.json')
"
```

下一课 [13 本地回退与三种模式](13-本地回退与三种模式.md) 会把今天手算的东西搬到真实 API 上，比较三种检索模式。
