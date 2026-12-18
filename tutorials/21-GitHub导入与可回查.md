# 21 · GitHub 导入与可回查：外部信息怎样进来又不越界

第 20 课的自陈是用户直接说的。还有一类输入是外部账号里的数据——GitHub 仓库、公开链接。这一课看系统怎样把它们变成可追溯的证据，同时守住两条边界：**用户粘贴的链接不会被服务器偷偷抓取**，**真实令牌的端到端验收老实标注未验证**。 [上一课：20 自陈测评与约束](20-自陈测评与约束.md) · 下一课：22 岗位要求抽取

**对应版本**：按当前 `backend/app/api/routes/connectors.py`、`services/connectors.py` 与 `connectors/public_link.py` 核对。
**对应源码**：`backend/app/api/routes/connectors.py`、`backend/app/services/connectors.py`、`backend/app/connectors/public_link.py`。
**前置**：第 20 课的 `state/assessment.json`。
**本篇产出**：`state/import.json`——一次公开链接导入与回查。

> **概念回链**：导入是"证据从哪里来"的一种，回查机制沿用第 05 课的 ID 体系和第 06/07 课的去重；外部信息"能进来但不越界"，和 [C17 自陈测评与画像](C17-自陈测评与画像.md) 的信息分级是同一思路。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
a = read('assessment')
print('接上第 20 课：自陈不作能力证据 =', a['not_capability_evidence'])
"
```

## 第 1 块：两种导入，性质不同

`connectors.py` 提供两类导入端点：

| 端点 | 输入 | 服务器行为 |
| --- | --- | --- |
| `POST /connectors/public-link/import` | 用户**粘贴的链接卡片**（标题 + URL + 说明） | **只存卡片，不抓取 URL** |
| `POST /connectors/github/import` | GitHub token + 仓库列表 | 用 token 调 GitHub API 取数据 |

公开链接导入的路由注释写得很清楚：

```python
async def import_public_links(...):
    """Store user-pasted link cards. The URL is never fetched."""
```

这是重要的隐私与安全边界：服务器不会因为用户粘了个链接就自作主张去访问它。用户自己写进卡片的文字才是被导入的内容，链接只是记录。

### 代码走读：一张卡片要过三道关才会被导入

`connectors/public_link.py::build_public_link_items` Module docstring 就把设计意图写明了："stores exactly what the user typed, marks the claim as self-reported, and requires an explicit confirmation flag"。看真实代码：

```python
# backend/app/connectors/public_link.py（当前源码，节选）
_ALLOWED_HOSTS = {
    "github.com", "gitlab.com", "gitee.com",
    "juejin.cn", "csdn.net", "zhihu.com", "xiaohongshu.com",
}

class PublicLinkCard(BaseModel):
    url: str = Field(min_length=10, max_length=2048)
    title: str = Field(min_length=1, max_length=255)
    note: str = Field(default="", max_length=2000)
    confirmed: bool = False                        # ① 默认不确认

def _allowed_host(url: str) -> bool:
    parsed = urlparse(url)
    host = (parsed.hostname or "").casefold()
    return parsed.scheme == "https" and any(       # ② 必须 https + 白名单域名
        host == domain or host.endswith(f".{domain}") for domain in _ALLOWED_HOSTS
    )

def build_public_link_items(cards):
    for card in cards:
        if not card.confirmed:                     # ③ 未确认跳过
            skipped += 1; continue
        if not _allowed_host(card.url):
            skipped += 1; continue
        canonical = f"{parsed.scheme}://{parsed.netloc}{parsed.path}".rstrip("/")
        if canonical in seen:                      # ④ 同 URL 去重
            skipped += 1; continue
        ...
        metadata = {
            "claim_strength": "self_reported_published",
            "note": "用户粘贴并确认；系统未访问链接，不证明账号归属。",
        }
```

四道关，每道都有意图：

1. **`confirmed` 默认 `False`**：用户必须显式确认，系统才把卡片当证据。防止"我只是贴个链接看看"被当成主张。
2. **https + 域名白名单**：只允许几个已知代码/内容平台。既避免本地文件等危险 scheme，也限制导入来源范围。
3. **URL 规范化去重**：`canonical` 去掉末尾斜杠，同一链接不同写法不会重复导入。
4. **标注 `claim_strength=self_reported_published`**：即便导入了，也标明"这是用户自己说公开发布过"，**不证明账号归属**——因为系统压根没访问链接。

**这就是为什么第 3 块的实验必须写 `confirmed: true` 且用白名单域名**——否则卡片会被静默跳过（`skipped_count` 增加但 `created_count=0`）。

**先预测，再核对**：

| 说法 | 对不对 | 依据 |
| --- | --- | --- |
| 粘贴链接后服务器会抓网页内容 | 错 | 注释明确 "URL is never fetched" |
| 卡片不写 confirmed 也会导入 | 错 | `confirmed` 默认 False，未确认直接跳过 |
| 任何 https 链接都能导入 | 错 | 必须命中 `_ALLOWED_HOSTS` 白名单 |
| 公开链接卡片会变成证据 | 对，基于用户写的文字且确认后 | `build_public_link_items` |
| 导入需要写权限 | 对 | `authorize_user(required_scope="write")` |
| 重复导入会产生重复条目 | 错，`duplicate_count` 会统计 | `import_connector_items` 去重 |

## 第 2 块：导入怎样可回查

`services/connectors.py::import_connector_items` 把卡片转成 Evidence（走第 06/07 课那套去重逻辑），并记录来源类型为 `public_link` 或 `github`。

这意味着导入的内容：

- 有 evidence ID（可以像其他证据一样被引用）；
- 有 `source_type` 标记，知道它来自外部导入；
- 能追回导入时的文字与 URL 卡。

回查路径和第 05 课一样：`evidence ID → source_metadata.sources → 来源信息`。区别只是来源类型是 `public_link` 而不是 `self_statement`。

<details>
<summary>一张图（导入的证据化）</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"14px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":20,"rankSpacing":26,"curve":"basis"}}}%%
flowchart TB
    accTitle: 外部导入如何证据化并可回查
    accDescr: 用户粘贴链接卡片或提供 GitHub token，系统只处理用户提供的文字或经授权的 API 数据，转成带来源类型的 Evidence，之后可按 evidence ID 追回导入来源。
    U["用户粘贴链接卡片"] --> C["build_public_link_items"]
    G["GitHub token + 仓库"] --> GH["GitHub API"]
    C --> E["Evidence<br/>source_type=public_link"]
    GH --> E2["Evidence<br/>source_type=github"]
    E --> R["按 evidence ID 回查"]
    E2 --> R
    U -. "URL 不被抓取" .-> X["只存用户写的文字"]
```

**文字版**：链接卡片只取用户写的文字（不抓取 URL），GitHub 导入走授权 API；两者都证据化成带来源类型的 Evidence，之后可回查。

</details>

## 第 3 块：跑一次公开链接导入

用合成卡片演示。**注意两个必需条件**：`confirmed: true`（显式确认）+ 白名单域名（这里用 `github.com`，但服务器**不会真的访问它**）：

```bash
curl -X POST http://localhost:8000/api/v1/connectors/public-link/import \
  -H "Content-Type: application/json" \
  -d '{"user_id":"course-21","cards":[{"title":"我的部署笔记","url":"https://github.com/demo/note","note":"记录了一次云上部署","confirmed":true}]}'
```

预期返回 `created_count`、`skipped_count`、`duplicate_count` 等统计。核对：

| 断言 | 为什么 |
| --- | --- |
| `created_count >= 1` | 卡片确认 + 白名单域名 + 未重复，三关都过 |
| 服务器没访问 github.com | 注释明确不抓取，只是存你写的文字 |
| 再导一次 `duplicate_count` 增加 | canonical URL 去重生效 |
| 把 `confirmed` 去掉 | `skipped_count` 增加、`created_count=0` |

**为什么用 `example.com` 会失败**：它不在 `_ALLOWED_HOSTS` 白名单里，`_allowed_host` 返回 False，卡片被跳过。旧版教程曾用 `example.com` 做示例，在当前源码下会导入 0 条——已按源码修正。

## 第 4 块：诚实标注——真实令牌没验

`GitHubImportRequest` 要 `token: SecretStr` 和仓库列表，走真实 GitHub API。`docs/github-token-import.md` 和配置说明会讲怎么申请令牌。

**但教程必须明说**：本教程的导入实验**只用公开链接卡片**，没有用真实 GitHub token 做端到端验收。原因不是功能不存在，而是：

- 真实令牌涉及账号授权与隐私；
- 真实 API 的行为（限流、权限、仓库内容变化）不是本机合成数据能覆盖的；
- 把"代码里写了"说成"真实验收过"是不诚实的。

这和前面反复出现的原则一致：机器验证归机器验证，真人/真实账号验收要单独标注。

**只改一个变量**：把导入源从 `public_link` 换成 `github`（需要真实 token）。

| 变量 | 本课状态 |
| --- | --- |
| `public_link` | 本机验证通过 |
| `github` | **未验证**（需真实 token 与账号） |

## 第 5 块：常见坑

| 现象 | 原因 | 怎么判断 |
| --- | --- | --- |
| 以为服务器会抓链接内容 | 误解 public-link 导入 | 看路由注释 |
| 把 token 写进代码/日志 | 安全风险 | `SecretStr` 类型 + 不外泄 |
| 把导入当能力证明 | 混淆来源与能力 | 导入只是证据的一种来源 |
| 把"支持 GitHub 导入"说成"已验收" | 未验证项被当已做 | 老实标注 |
| 用 `example.com` 做示例却导入 0 条 | 域名不在 `_ALLOWED_HOSTS` | 看 `_allowed_host` 的白名单 |

## 第 6 块：五个卡片，看哪些被导入

| # | 卡片 | 结果 | 哪道关 |
| --- | --- | --- | --- |
| 1 | `github.com/demo/note` + `confirmed=true` | 导入 | 三关全过 |
| 2 | `github.com/demo/note` + `confirmed=false`（默认） | 跳过 | ① 未确认 |
| 3 | `example.com/note` + `confirmed=true` | 跳过 | ② 域名不在白名单 |
| 4 | `http://github.com/demo/note`（http） | 跳过 | ② 必须 https |
| 5 | 同 1 再导一次 | `duplicate_count+1` | ④ canonical URL 去重 |

**共同教训**：导入不是"来者不拒"——四道关分别守着**用户意图**（confirmed）、**来源安全**（https+白名单）、**幂等**（canonical 去重）、**诚实标注**（self_reported）。且无论哪条通过，系统都**没访问过那个 URL**——这是 "URL is never fetched" 的底线。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | 公开链接卡片可导入、去重生效、可回查 | 你跑的命令 |
| 源码事实 | URL 不抓取、token 用 SecretStr、来源类型 | `connectors.py` |
| 未验证 | 真实 GitHub 令牌端到端、真实 API 限流与权限 | **未验证**，需真实账号 |

## 本篇产物 → 被谁用

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import write
write('import', {
  'public_link': 'verified locally (URL never fetched)',
  'github': 'supported in code, NOT end-to-end verified',
  'trace_path': 'import -> evidence -> source_metadata'
})
print('已写入 state/import.json')
"
```

下一课 [22 岗位要求抽取](22-岗位要求抽取.md) 会把一份 JD 变成结构化要求条目——技能名、优先级（必需/优先）、候选组。

## 独立挑战：为一次导入设计"可回查"证据链

拿一个公开的 GitHub README，假设你要把里面一句"我用 FastAPI 做过服务"作为证据。设计这条证据的可回查链：源地址、原文片段、位置、指纹各记什么？

然后回答：**公开链接可能失效，系统怎么保证"可回查"不被破坏？** 想想如果只存 URL 不存原文快照会怎样。这题把"可回查"从口号变成一个你必须落地的字段设计。

## 下一步

第 22 课讲 `extract_requirements_with_fallback`：规则抽取 + 模型兜底，以及 `required`/`preferred` 和 `alternative_group` 怎样影响后面的匹配分。
