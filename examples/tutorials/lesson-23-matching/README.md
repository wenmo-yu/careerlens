# 练习 23：四档匹配判定（starter / solution / tests / fixtures）

对应课程：[23 匹配分与缺口](../../../tutorials/23-匹配分与缺口.md)。只用 Python 标准库，装好 Python 就能跑。

这个练习按 §4.5 的渐进式教学工程组织，每一层是独立目录：

```
lesson-23-matching/
├── README.md              本文件：怎么从 starter 做到全绿
├── fixtures/case.json     固定输入与预期结果（不改它，用它验收）
├── starter/match.py       你的起点：三个 TODO 函数
├── solution/match.py      完整参考实现（做不出来时对照，不要一开始就抄）
└── tests/test_match.py    功能验收：四档判定、55% 基准、两种变体
```

## 你要做的

1. 打开 `starter/match.py`，实现 `classify` / `match_requirements` / `aggregate_groups` 三个函数。
2. 跑验收，全绿才算过关：

```bash
python3 -m unittest discover -s examples/tutorials/lesson-23-matching/tests -v
```

3. 做不出来时先看课文第二层（judge）与第三层（分组取 max），再对照 `solution/match.py`。想单跑参考实现的测试：

```bash
MATCH_IMPL=solution python3 -m unittest discover -s examples/tutorials/lesson-23-matching/tests -v
```

Windows 用 `py -m unittest ...`；设环境变量用 `$env:MATCH_IMPL="solution"`（PowerShell）。

## 验收覆盖什么

| 测试 | 抓住的错误 |
| --- | --- |
| `test_classify_four_states` | 把无证据当 gap、把刚达标当 partial |
| `test_baseline_score_and_statuses` | 四档状态错、分组累加而非取 max、算错 55% 基准 |
| `test_more_evidence_raises_score` | 补证据后分数不涨、Docker 没升 strong |
| `test_same_score_different_action` | 本人确认缺口没优先、丢了 evidence_ids |

四个测试对应课文最看重的四个点：**没证据不等于不会**、**同组取 max**、**改证据看分数变**、**同分不同动作**。

## 与贯穿练习的关系

`course/step23_match.py` 是本练习的"完整剧情版"：内置夹具、读前课产出、把真实结果写进 `state/match.json` 给第 24 课。本练习把算法单独抽出来，让你从空函数写起、用测试验证——先能独立实现，再接回贯穿链。

参考实现对齐 `backend/app/services/jobs.py` 的 `classify_match` 与 `aggregate_groups`；四档为 `strong` / `partial` / `unknown` / `gap`。
