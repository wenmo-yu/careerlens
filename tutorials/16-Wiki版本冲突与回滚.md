# 16 · Wiki 版本、冲突与回滚：为什么不直接改掉

第 15 课编译了第一张 Wiki 页。现在假设两个人同时在改这一页：一个人补了新证据，另一个人基于较早的版本。如果不加保护，后写的人会把先写的覆盖掉。这一课讲 `base_version` 怎样防住这种覆盖，以及回滚为什么是"生成一个新版本"而不是"把历史擦掉"。

阅读约 14 分钟，动手约 16 分钟。学完你能演示一次版本回溯，并解释乐观锁在这里为什么够用。 [上一课：15 编译第一张 Wiki 页](15-编译第一张Wiki页.md) · 下一课：17 里程碑 M2

**对应版本**：按当前 `backend/app/services/wiki_pages.py` 核对。
**对应源码**：`backend/app/services/wiki_pages.py::update_page/revert_page/_prune_revisions`、`backend/app/api/routes/wiki.py`。
**前置**：第 15 课的 `state/wiki.json` + 本机服务。
**本篇产出**：`state/wiki_versions.json`——版本变更与回滚的对照。

> **概念回链**：乐观锁、版本、快照这些词，在 [C11 Wiki 怎样组织知识](C11-Wiki怎样组织知识.md) 里第一次出现；第 15 课的 `edit_source` 字段会在下面的裁剪策略里再次发挥作用。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
w = read('wiki')
print('接上第 15 课：slug =', w['slug'], 'version =', w['version'])
"
```

## 第 1 块：base_version 是乐观锁

`wiki_pages.py::update_page` 的签名里有 `base_version`：

```python
async def update_page(
    ..., base_version: int | None,
) -> WikiPage:
    if base_version is not None and page.version != base_version:
        raise StaleWikiWriteError(
            f"page version changed: expected {base_version}, found {page.version}"
        )
```

意思是：调用方更新时必须说"我是基于第 N 版改的"。如果服务端发现当前版本已经不是 N（别人先改了），就拒绝这次写入，返回冲突。

这就是**乐观锁**：不加独占锁，只在提交时检查版本。适合 Wiki 这种"冲突少见但代价高"的场景——大多数时候没人同时改，不加锁省开销；真冲突了就明确报错，让用户重新基于最新版改。

<details>
<summary>一张图（冲突检测）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: base_version 防止旧写覆盖新写
    accDescr: 两个调用方都读到版本1，一方先提交更新到版本2，另一方带 base_version=1 提交时被检测出版本不符，返回冲突而不是覆盖。
    P["页面当前 version=1"] --> A["调用方甲读 v1"]
    P --> B["调用方乙读 v1"]
    A -->|"带 base_version=1 提交"| OK["成功 → version=2"]
    B -->|"带 base_version=1 提交"| CF{"当前版本还是 1？"}
    CF -->|否，已是 2| REJ["409 冲突：请基于 v2 重改"]
```

**文字版**：甲乙都读到 v1，甲先提交成功变 v2；乙再带 base_version=1 提交时，服务端发现当前是 v2，拒绝覆盖，让乙基于最新版重做。

</details>

## 第 2 块：源码注释里的重要取舍

`wiki_pages.py` 开头有一段注释，讲得很清楚：

> compiler, agent, human edits, rollback 四条路径都走同一套函数，保证不变量处处成立。

这意味着不管内容来自编译器、Agent、人工编辑还是回滚，版本检查都一视同仁。不会出现"编译器写的页没版本、人工改的页有版本"这种分裂。

`base_version=None` 表示跳过版本守卫（用于人工编辑）。源码注释说：`Pass base_version=None to skip the guard (human edits)`。这是一个有意的设计选择——人明确要直接改时可以不带版本检查，但编译器和 Agent 路径必须带。

## 第 3 块：回滚不是删除历史

`revert_page` 的实现有个反直觉的点：回滚**不把版本倒退**，而是用旧内容创建一个新版本。

假设：
- v1：原始内容
- v2：补了新证据
- 回滚到 v1

结果不是"版本变回 1"，而是"创建 v3，内容等于 v1"。看 `revert_page` 的真实逻辑（当前源码，逐段核对）：

```python
# backend/app/services/wiki_pages.py::revert_page（节选）
revision = await session.scalar(
    select(WikiRevision).where(
        WikiRevision.page_id == page.id,
        WikiRevision.version == target_version,
    )
)
if revision is None:
    raise WikiRevisionNotFound(...)              # ① 目标版本不存在
if (not isinstance(revision.source_refs, list) or
        not isinstance(revision.chunk_refs, list) or ...):
    raise WikiRevisionNotFound("this legacy revision has no verifiable source lineage")  # ② 老快照无出处
source_ids = set(revision.source_refs + revision.chunk_refs)
if source_ids:
    existing = set(await session.scalars(
        select(Evidence.id).where(
            Evidence.user_id == page.user_id,
            Evidence.id.in_(source_ids),
        ).with_for_update()                      # ③ 证据还在吗（加锁）
    ))
    if existing != source_ids:
        raise WikiRevisionNotFound("this revision references unavailable evidence")
if target_version == page.version:
    raise WikiRevisionNotFound("cannot revert to the current version")  # ④ 不回滚到当前
return await update_page(
    session, page=page, base_version=page.version,
    edit_source="revert",                        # ⑤ 当作一次普通编辑
)
```

逐段讲：

1. **① 目标版本要存在**：回滚到一个没有 revision 的版本号，报 404。
2. **② 出处必须可验证**：老版本的 revision 如果没存 `source_refs`/`chunk_refs`（旧数据），拒绝回滚——不能生成一个追不回证据的页。
3. **③ 证据必须还在**：回滚目标引用的证据如果已被删除，拒绝回滚。`.with_for_update()` 加锁防止并发删证据。
4. **④ 不回滚到当前版本**：那是个 no-op，回滚会产生一个"没变化的新版本"，误导审计记录，所以拒绝。
5. **⑤ 回滚=一次 `edit_source="revert"` 的普通编辑**：走 `update_page` 的同一套版本检查，生成新版本 + 新 revision。

**为什么这样设计**：历史不可抹。如果回滚把版本倒退到 1，那 v2 曾经存在过这件事就丢了，无法审计。生成 v3 保留完整链条：v1 → v2 → v3（内容=v1）。而且这三道校验保证"回滚到的版本"依然是**可追溯的**——这正是整个项目对"可追溯"的执着。

路由层（`wiki.py::revert_wiki_page`）把 `WikiRevisionNotFound` 映射成 **404**、`StaleWikiWriteError` 映射成 **409**——前者是"目标不存在"，后者是"并发冲突"，语义分得很清。

**先预测，再核对**：

| 操作 | 你的预测 | 依据 |
| --- | --- | --- |
| 回滚到 v1 | 生成 v3，内容同 v1 | `revert_page` 生成新版本 |
| 回滚后能查 v2 吗 | 能，revisions 都在 | `GET /wiki/{slug}/revisions` |
| 带过期版本更新 | 409 | `StaleWikiWriteError` |

## 第 4 块：跑一次版本实验

用 Wiki 端点（以当前 API schema 为准）：

```bash
# 更新（带 base_version=1）：编译接口写入新版本
# POST /api/v1/wiki/compile，body 带 user_id、slug、title、evidence_ids、base_version=1 → version=2

# 用过期 base_version=1 再更新 → 409

# 回滚到 v1
curl -X POST http://localhost:8000/api/v1/wiki/python-project-experience/revert \
  -H "Content-Type: application/json" \
  -d '{"user_id":"course-16","target_version":1}'

# 看版本历史
curl "http://localhost:8000/api/v1/wiki/python-project-experience/revisions?user_id=course-16"
```

预期：版本历史里能看到 v1、v2、v3（回滚产生），每次都有 revision 快照。

**只改一个变量**：更新时把 `base_version` 从 1 改成当前最新版。

| base_version | 结果 |
| --- | --- |
| 1（过期） | 409 冲突 |
| 当前最新版 | 成功，生成新版本 |

## 第 5 块：revision 快照与裁剪

`wiki_pages.py::_prune_revisions` 说明系统不会无限保留 revision——超过一定数量会裁剪旧的。这是存储与可追溯之间的平衡。当前源码的策略是**分级保留**，不是一刀切：

```python
# backend/app/services/wiki_pages.py（当前源码常量）
PIPELINE_REVISION_KEEP = 5       # 流水线产生的快照，最近 5 个
REVISION_HARD_CAP = 50           # 总硬上限 50
HUMAN_EDIT_SOURCES = {"user", "agent", "revert"}   # 这三类算"人工/重要"

# 裁剪逻辑：
pipeline = [r for r in rows if r.edit_source not in HUMAN_EDIT_SOURCES]
excess_pipeline = set(pipeline[PIPELINE_REVISION_KEEP:])   # 流水线超出的先删
retained = [r for r in rows if r not in excess_pipeline]
overflow = max(0, len(retained) - REVISION_HARD_CAP)
priorities = sorted(retained,
    key=lambda item: (item.edit_source in HUMAN_EDIT_SOURCES, item.version))
# 最后删 overflow 个"最不重要的"（流水线、版本旧的先删）
```

读出来是三条规则：

1. **流水线快照（`pipeline`）只留最近 5 个**：编译器每次跑都可能产快照，量最大、价值最低，优先裁。
2. **人工/Agent/回滚的快照（`user`/`agent`/`revert`）优先保留**：它们在排序里排后面（`(is_human, version)` 升序，删除取前 overflow 个），所以最后才被裁。
3. **总量硬上限 50**：即使全是人工编辑，超过 50 也要裁最旧的。

这正好解释了第 15 课为什么要记录 `edit_source`——**裁剪决策依赖它**。一个看似不起眼的字段，在版本治理里是关键。

## 第 6 块：四个版本操作的失败样例

| # | 操作 | 结果 | 为什么 |
| --- | --- | --- | --- |
| 1 | 带 `base_version=1` 更新，但当前已是 v3 | 409 冲突，不写入 | 乐观锁检测到版本不符 |
| 2 | 回滚到 v2，但 v2 引用的证据已被删 | 404，拒绝回滚 | `revert_page` 校验证据仍可用 |
| 3 | 回滚到当前版本 v3 | 404，`cannot revert to the current version` | 避免制造无意义的版本跳动 |
| 4 | 回滚到 v1（合法） | 生成 v4，内容=v1，`edit_source=revert` | 回滚是新编辑，历史全留 |

**共同教训**：这一课的每一个"拒绝"都在保护**可追溯性**——拦住覆盖（乐观锁）、拦住追不回出处的回滚（source lineage 校验）、拦住无意义的版本噪音（拒绝回滚到当前）。系统宁可报错，也不悄悄产生一条说不清来历的记录。

## 常见错误，提前绕开

1. **以为回滚=版本倒退**：它是生成新版本，版本永远递增。
2. **用 `base_version=None` 跳过守卫**：这是人工编辑的特权，编译器/Agent 路径必须带版本，别乱用。
3. **以为 revision 无限保留**：流水线快照只留 5 个、总量上限 50，旧快照会被裁。
4. **忽略 `edit_source`**：它决定快照被保留还是被裁，别当无关字段。

## 本课结论的依据

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 可复跑结果 | 版本递增、过期版本被拒、回滚生成新版本 | 你跑的实验 |
| 源码事实 | 乐观锁、四条路径统一、回滚生成新版本 | `wiki_pages.py` |

## 本篇产物 → 被谁用

写入版本对照：

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('wiki_versions', {
  'guard': 'base_version optimistic lock',
  'stale_write': 409,
  'revert_creates_new_version': True,
  'history_immutable': True,
  'paths_unified': ['compiler','agent','human','rollback']
})
print('已写入 state/wiki_versions.json')
"
```

下一课 [17 里程碑 M2](17-里程碑M2检索与知识.md) 会验收这一编：你能分清相似与支持、能编译 Wiki、能回溯版本。

## 独立挑战：构造一个版本冲突并决定谁赢

自己设计两个人对同一张 Wiki 页的修改：A 改了正文，B 改了引用，几乎同时保存。先预测系统应该怎么处理，再看源码里的冲突检测逻辑（乐观锁 / revision）。

回答三个问题：① 冲突检测靠什么字段 ② 被拒绝的一方丢了什么、怎么找回 ③ 为什么不能"后写的直接覆盖先写的"。

这题把版本控制的原则落到你自己的场景里，而不是停留在 git 类比。

## 下一步

第 17 课停下来做 M2 演示：追问一个问题，看系统给带引用的答复，并追回原文；展示 Wiki 页和版本历史。把 M2 检查卡勾上，进入第四编「画像与匹配」。
