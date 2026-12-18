# 15 · 编译第一张 Wiki 页：把多条证据合成可引用知识

检索帮你找到原文，引用校验保证 ID 合法，但如果每次追问都要从零检索一遍，效率和一致性都不好。Wiki 页是把多条证据**编译**成一页结构化知识的机制——像一份会标出处的读书笔记。这一课编译第一张 Wiki 页，看结论怎样绑定证据、短句柄怎样生成。

阅读约 16 分钟，动手约 18 分钟。学完你能说清 Wiki 页和 RAG 回答的区别，并验证"页里每条结论能追回证据"。 [上一课：14 引用校验](14-引用校验合法ID不等于语义支持.md) · 下一课：16 Wiki 版本与回滚

**对应版本**：按当前 `backend/app/api/routes/wiki.py` 与 `services/wiki_pages.py` 核对。
**对应源码**：`backend/app/api/routes/wiki.py::compile`、`backend/app/services/wiki_pages.py`、`backend/app/schemas/wiki.py`、`backend/app/wiki/`。
**前置**：第 14 课的 `state/citation_check.json` + M1 证据库 + 本机服务。
**本篇产出**：`state/wiki.json`——你编译出的第一张 Wiki 页。

> **概念回链**：Wiki 页"先编译、存下来、可引用"的思路，来自 [C11 Wiki 怎样组织知识](C11-Wiki怎样组织知识.md)；和 RAG 即时问答的区别在第 13 课三种模式里已经见过。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
c = read('citation_check')
print('接上第 14 课：人工核对步骤 =', c['human_step'])
"
```

## 第 1 块：Wiki 页和 RAG 回答不是一回事

刚学完检索，容易把 Wiki 当成"另一种回答"。区别很重要：

| | RAG 回答 | Wiki 页 |
| --- | --- | --- |
| 什么时候生成 | 用户每次提问时 | 一次性编译，存下来 |
| 存在哪 | 不存（或只存会话消息） | `wiki_pages` 表，有版本 |
| 内容形态 | 针对一个问题的自然语言回答 | 一个主题的结构化知识页 |
| 引用 | 回答里inline ID | 页内条目绑定 evidence ID |
| 能编辑吗 | 不编辑，重新问 | 能改、能回滚、有版本 |

Wiki 是**沉淀**，RAG 是**即时问答**。第 13 课说的"Wiki 命中"和"证据命中"交错，就是指一次回答可以同时引用即时检索的证据和已沉淀的 Wiki 页。

## 第 2 块：编译端点怎么调

`wiki.py` 第 30 行的编译端点：

```
POST /api/v1/wiki/compile   → 201 Created
```

它接收请求体，产出一张 `WikiPageRead`（含 `page` 和 `diagnostics`）。按当前 `schemas/wiki.py`，请求体 `WikiCompileRequest` 有六个字段：

| 字段 | 作用 | 约束 |
| --- | --- | --- |
| `user_id` | 用户隔离 | 1–128 字符 |
| `slug` | 短句柄，页的唯一标识 | 1–255 字符 |
| `title` | 页标题 | 1–255 字符 |
| `evidence_ids` | 这次编译用哪些证据 | 最多 50 条 |
| `base_version` | 乐观锁：基于哪个版本改 | 可选，≥1 |
| `edit_source` | 谁发起的编辑 | `user`/`agent`/`pipeline`/`revert` 四选一 |

源码入口在 `services/wiki_pages.py::create_compiled_page`。编译做的事：

1. 拿 `evidence_ids` 找到证据（或让系统检索）；
2. 组织成结构化条目（标题、要点、证据 ID）；
3. 用 `slug` 作为页的短句柄；
4. 写入 `wiki_pages` 表，初始版本为 1；
5. 生成 `WikiRevision` 快照（供第 16 课回滚）。

**注意 `edit_source` 这个字段**：它区分"人改的""Agent 改的""流水线编译的""回滚产生的"。第 16 课你会看到，版本裁剪时不同来源的 revision 优先级不同——机器流水线产生的中间快照会被优先裁掉，人工/回滚的快照保留更久。

**先预测，再核对**：

| 要观察什么 | 预期 | 依据 |
| --- | --- | --- |
| 编译返回什么状态码 | 201 | 路由声明 |
| 页有版本吗 | 有，初始 1 | `wiki_pages.version` |
| 能按 slug 取回吗 | 能，`GET /wiki/{slug}` | 路由第 95 行 |
| 页里的结论能追回证据吗 | 能，条目带 evidence ID | 编译设计 |

## 第 3 块：跑一次编译

用你建的证据库编译一张"Python 项目经验"主题页。具体请求体以当前 API schema 为准（参考 `WikiCompile` schema）。用标准库或 Swagger UI 调 `POST /api/v1/wiki/compile`，然后：

```bash
curl http://localhost:8000/api/v1/wiki/
```

预期返回 Wiki 页列表，含你刚编译的主题。

<details>
<summary>一张图（编译与版本）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: Wiki 页的编译与版本链
    accDescr: 多条证据经编译器生成 Wiki 页，页面绑定版本与 revision 快照；后续更新需带 base_version 防并发覆盖，回滚生成新版本。
    E["多条 Evidence"] --> C["compiler<br/>组织条目 + 短句柄"]
    C --> P["wiki_pages<br/>version=1"]
    P --> R["WikiRevision<br/>快照"]
    P --> U["update<br/>需 base_version"]
    U --> P2["version=2"]
    P2 --> RV["revert<br/>生成新版本"]
```

**文字版**：编译把多条证据组织成带短句柄的 Wiki 页，写入时带版本 1 和 revision 快照；后续更新必须带 `base_version` 防止旧编译覆盖新内容；回滚也生成新版本而不是抹掉历史。

</details>

## 第 4 块：短句柄（slug）为什么重要

Wiki 页用 slug 做 URL 和引用标识，比如 `python-project-experience`。短句柄的价值：

- **稳定**：URL 不随标题微调而变；
- **可读**：人一看就知道是什么主题；
- **可引用**：回答和页面都能指向同一个 slug。

**slug 冲突怎么办**：源码用 `insert_no_conflict` + `(user_id, slug)` 唯一键处理。看这段：

```python
# backend/app/services/wiki_pages.py::create_compiled_page（当前源码）
statement = insert_no_conflict(
    session, WikiPage, {**values, "user_id": user_id, "slug": slug},
    ["user_id", "slug"],                       # ← 唯一键
)
page = await session.scalar(statement.returning(WikiPage))
if page is None:
    raise StaleWikiWriteError("page version changed: page already exists")
```

意思是：**同一用户、同一 slug 已经存在时，`create_compiled_page` 不会创建第二页，而是报 `StaleWikiWriteError`**。这是编译路径的保护——防止流水线重复编译把人工编辑过的页覆盖掉。要更新现有页，得走 `update_page`（带 `base_version`），不是重新 compile。

这就是为什么"编译"和"更新"是两个不同函数：编译是**创建**新页（冲突即拒），更新是**修改**已有页（乐观锁）。混用会踩坑。

## 第 5 块：只改一个变量

**只改的变量**：编译同一主题两次。

| 情形 | 预期 | 依据 |
| --- | --- | --- |
| 第一次编译 | 创建页，version=1 | `create_compiled_page` |
| 同 slug 再编译 | **报 `StaleWikiWriteError`，不创建第二页** | `(user_id, slug)` 唯一键 + `insert_no_conflict` |
| 带过期 base_version 更新 | 报 stale 冲突 | `update_page` 的 `base_version` 检查 |

## 第 6 块：三个编译时的失败样例

| # | 操作 | 结果 | 为什么 |
| --- | --- | --- | --- |
| 1 | 同一 slug 编译两次，以为第二次会"刷新" | 第二次抛 `StaleWikiWriteError` | 编译是创建，冲突即拒；要更新走 `update_page` |
| 2 | 传 51 个 `evidence_ids` | 请求校验失败 | schema 限制 `max_length=50` |
| 3 | `edit_source` 写成 `"manual"` | 请求校验失败 | 只允许 `user/agent/pipeline/revert` 四个值 |

**共同教训**：Wiki 编译不是"往里塞一页"那么简单——它有唯一键、有来源标记、有乐观锁。这些约束看起来烦，但正是它们让"每条结论能追回证据、每次改动有据可查"成立。

## 常见错误，提前绕开

1. **把 compile 当 update 用**：重复编译同 slug 想刷新内容，结果报错。记住"编译创建、update 修改"的分工。
2. **忽略 `edit_source` 的取值**：随便写字符串会被 schema 拒绝。
3. **以为 slug 可以随便改**：slug 是稳定标识，改了等于换了一页，旧引用会失效。
4. **以为编译不产快照**：每次编译都生成 `WikiRevision`，这是第 16 课能回滚的前提。
5. **把本机编译成功当"内容质量好"**：合成数据编译通过，不代表真实编译器生成的内容人能看懂。这是未验证项。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | 编译成功、页可按 slug 取回、版本存在 | 你跑的命令 |
| 源码事实 | 编译流程、版本、base_version 防并发 | `wiki_pages.py` |
| 未验证 | 真实编译器生成内容的质量、真人是否看得懂 | 合成数据，**未验证** |

## 本篇产物 → 被谁用

写入 Wiki 页信息：

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('wiki', {
  'slug': 'python-project-experience',
  'version': 1,
  'entries_bind_evidence': True,
  'compile_endpoint': '/api/v1/wiki/compile'
})
print('已写入 state/wiki.json')
"
```

下一课 [16 Wiki 版本与回滚](16-Wiki版本冲突与回滚.md) 会编译→改动→回滚，看三个版本怎么共存，以及 `base_version` 怎样防止旧编译覆盖新内容。

## 独立挑战：手推一次 Wiki 编译的输入输出

不用跑脚本，拿三条证据，在纸上推一遍 Wiki 编译：哪些内容进正文、哪些被折叠成引用、编译产物里证据 ID 放在哪。

然后回答：**Wiki 页和原始证据的关系是什么——复制还是引用？** 如果是复制，原文改了怎么办？顺着这条问题，你就理解了下一课"版本冲突与回滚"为什么必须存在。

## 下一步

第 16 课讲版本控制。你会理解为什么 Wiki 页不"直接改掉"，而是每次变更都留版本、回滚也生成新版本——这对"可追溯"同样是必要条件。
