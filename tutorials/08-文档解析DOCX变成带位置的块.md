# 08 · 文档解析：DOCX 变成带位置的块

前两课写的是一段自述文本。真实的求职材料更多是 DOCX、PDF 这些文件。这一课上传一个合成 DOCX，看系统怎么把它切成多个证据块，每块带位置信息——这正是"追回原文"里"位置"的来源。

阅读约 18 分钟，动手约 15 分钟。学完你能说清文件导入的四步（上传→解析→切块→去重入 evidence），看懂 DOCX 解析器怎样保留顺序和表格，并从一个块追回它在原文里的位置。 [上一课：07 去重与来源合并](07-去重与来源合并.md) · [下一课：09 里程碑 M1](09-里程碑M1可追溯证据库.md)

**对应版本**：端点按当前 `backend/app/api/routes/evidence.py::ingest_file` 核对。
**对应源码**：`backend/app/api/routes/evidence.py::ingest_file`、`backend/app/ingestion/files.py::{parse_document,_docx_blocks}`、`backend/app/ingestion/contract.py`、`backend/app/core/config.py`、`examples/tutorials/fixtures/demo-a.docx`、`examples/tutorials/course/step08_blocks.py`。
**前置**：第 07 课的 `state/evidence_dedup.json` + 本机服务。
**本篇产出**：`state/blocks.json`。

概念回顾：[C13 分块、向量与相似度](C13-分块与向量相似度.md) 讲过"切块要带位置"，这一课看 DOCX 的位置信息具体怎么产生。

---

## 先把上一课的产出接上

```bash
python3 -c "
import sys; sys.path.insert(0, 'examples/tutorials')
from course.state import read
d = read('evidence_dedup')
print('接上第 07 课：去重已验证 =', d['verified'])
"
```

## 第 1 块：文件导入走另一条路

文本用 `POST /evidence/text`，文件用 `POST /evidence/file`。后者是 multipart/form-data 上传，要带 `user_id`、`source_type` 和文件本身。看路由核心（`evidence.py` 第 128 行）：

```python
content = await upload.read(settings.upload_max_bytes + 1)
if len(content) > settings.upload_max_bytes:
    raise HTTPException(status_code=413, detail="File is too large")
if Path(filename).suffix.lower() in {".docx", ".xlsx", ".pdf", ".zip"}:
    parsed = await parse_in_process("file_import", filename, content)
records = await ingest_source_document(
    session, user_id=user_id, source_type=source_type,
    filename=filename, file_size=len(content), parsed=parsed, ...
)
```

四件事：

1. **限制大小**：多读一个字节来判断是否超限，超了返回 413。
2. **选解析器**：DOCX/XLSX/PDF/ZIP 走进程内解析（`parse_in_process`），其他走普通解析。
3. **建源文档记录**：`ingest_source_document` 写入 `source_documents` 和 `parsed_blocks`。
4. **去重入 evidence**：解析出的块经过第 07 课的 `resolve_evidence` 逻辑变成证据。

**注意**（诚实边界）：这里讲的解析用的是合成 DOCX；真实扫描 PDF 的 OCR 质量、XLSX 的复杂表格、音视频转写，本课都没验证，不能因为"跑通了"就说"支持得好"。

## 第 2 块：代码走读——DOCX 解析器怎样保留顺序和位置

第 1 块说"解析器按段落/块切分"，太抽象。打开 `backend/app/ingestion/files.py`，看真实实现。

**统一契约**（`backend/app/ingestion/contract.py`）：文件开头写明"每个解析器（PDF/DOCX/表格/OCR/ASR/纯文本）都产出同一种 `ParsedDocument`"。这是关键设计——上层不关心文件类型，只认这一份契约。所以第 1 块里 `parse_in_process` 之后的代码，对 DOCX 和 PDF 是一样的。

**按后缀分派**（`parse_document`）：

```python
def parse_document(filename: str, content: bytes) -> ParsedDocument:
    suffix = Path(filename).suffix.lower()
    if suffix in {".docx", ".xlsx"}:
        # 用 python-docx / 标准库 OOXML 读取
    if suffix == ".docx":
        document = Document(BytesIO(content))
        raw_blocks = _docx_blocks(document)
```

注意一个诚实细节：旧版 `.doc` 会返回明确错误"旧版 Word .doc 暂不支持，请另存为 .docx 或导出带文字层 PDF 后重试"。系统不假装支持所有格式——这跟教程一贯的"诚实边界"一致。

**保留顺序**（`_docx_blocks`）：

```python
def _docx_blocks(document: Document) -> list[tuple[str, str, dict]]:
    """Return ordered (text, block_type, extra) tuples from a DOCX body."""
```

返回的是**有序**元组列表，每项带 `(文本, 块类型, 额外信息)`。块类型区分普通段落和表格——表格会被标成 `docx_table`。这一步就是"位置"的来源：块在列表里的顺序，就是它在文档里的顺序。

**大小限制**（`backend/app/core/config.py`）：

```python
upload_max_bytes: int = 10 * 1024 * 1024      # 普通文件 10MB
media_upload_max_bytes: int = 200 * 1024 * 1024  # 媒体 200MB
```

第 1 块代码里 `read(upload_max_bytes + 1)` 多读一个字节判断是否超限——超了返回 413。为什么要多读一个？因为如果只读 `upload_max_bytes` 个字节，你分不清"文件正好这么大"和"文件更大被截断了"。多读一个字节，长度超标就确定是太大。这是个很实用的小技巧。

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"system-ui, sans-serif","fontSize":"13px","lineColor":"#55746c","edgeLabelBackground":"#f4f8f6"},"flowchart":{"nodeSpacing":18,"rankSpacing":24,"curve":"basis"}}}%%
flowchart TB
    F["上传文件"] --> S["检查后缀 + 大小<br/>10MB 上限"]
    S -->|docx/xlsx| D["parse_document<br/>ingestion/files.py"]
    D --> B["_docx_blocks<br/>有序块 + 块类型"]
    B --> C["统一 ParsedDocument<br/>ingestion/contract.py"]
    C --> E["切块 + 去重入 evidence<br/>services/evidence.py"]
    style B fill:#eaf6f1,stroke:#60a28d,color:#143f36
```

读图抓一条：**解析器各异，产出统一**。`contract.py` 定义的 `ParsedDocument` 是分水岭——前面按文件类型分派，后面所有文件走同一条路。

## 第 3 块：跑脚本，看块

用仓库自带的合成文件 `examples/tutorials/fixtures/demo-a.docx`：

```bash
python3 examples/tutorials/course/step08_blocks.py
```

预期输出类似：

```text
HTTP 201，解析出 N 个证据块
  块 0: ...
  块 1: ...
OK：写入 state/blocks.json。
```

脚本用标准库手工拼 multipart（不装 requests），并断言：

| 断言 | 为什么 |
| --- | --- |
| `status == 201` | 创建成功 |
| `items` 非空 | 文件里确实解析出了内容 |
| `chunk_index` 存在 | 每块有位置标识 |

**先预测，再核对**：

| 要观察什么 | 预期 | 依据 |
| --- | --- | --- |
| 一个 DOCX 出几条证据 | 通常多条（按块切） | 解析器按段落/块切分 |
| 同文件再传一次会怎样 | 证据 ID 复用 | 走同一套去重逻辑 |
| 换一个用户传同文件 | 各自独立证据 | 去重键含 user_id |

## 第 4 块：块位置为什么重要

第 05 课说"追回原文"要走到 `parsed_blocks` 的位置。现在你知道位置从哪来：解析器切块时给每块一个 `chunk_index`，可能还有更细的偏移信息。

这带来一个实际能力：当答复引用某条证据时，系统能告诉你"这段结论来自 demo-a.docx 的第 2 块"，用户能点开看上下文。这是"可核验"的具体形态——不是给一句"据分析"，而是能定位到原文段落。

## 第 5 块：只改一个变量

**只改的变量**：换夹具文件——把 `demo-a.docx` 换成 `demo-b.docx`。

两份文件是同一套合成材料的两个版本。换文件后：

| 观察 | 预期 |
| --- | --- |
| 块数 | 可能不同（内容不同） |
| 证据 ID | 内容相同的块会复用 ID，不同块新建 |
| 来源 | sources 里追加新文件名 |

这正是第 07 课"来源合并"在文件场景下的表现。

## 先预测，再核对——三个解析失败样例

**样例 1：上传 .doc（旧版 Word）**

- 输入：把 `demo-a.docx` 改名成 `demo-a.doc` 上传
- 你预测：和 docx 一样解析
- **实际**：明确错误"旧版 Word .doc 暂不支持，请另存为 .docx 或导出带文字层 PDF 后重试"
- 为什么：`parse_document` 按后缀分派，`.doc` 不在支持列表。系统选择明确拒绝，而不是假装支持后给出烂结果。

**样例 2：超过 10MB 的文件**

- 输入：一个 11MB 的文件
- 你预测：413 或 422
- **实际**：413 "File is too large"
- 为什么：`read(upload_max_bytes + 1)` 多读一字节，长度超限直接 413。默认上限 10MB（媒体类另算 200MB）。

**样例 3：同一文件传两次**

- 输入：连续两次上传 `demo-a.docx`，同一 user_id
- 你预测：两套完全不同 ID
- **实际**：块级内容相同的会复用 evidence ID，但源文档和块的 ID 各自新建
- 为什么：源文档有 `source_hash` 去重、证据有 `content_hash` 去重，但解析块每次上传都是新记录（它带本次上传的位置与来源）。这正是第 05 课"三个 ID 三种用途"的实景——不是所有层都去同一重。

| 场景 | 结果 | 根因 |
| --- | --- | --- |
| 旧 .doc | 明确拒绝 | 后缀分派不支持 |
| >10MB | 413 | 多读一字节判断超限 |
| 同文件传两次 | 证据复用、块新建 | 各层去重键不同 |

## 常见错误，提前绕开

1. **以为所有 Word 文件都行**：只支持 `.docx`，旧 `.doc` 会明确拒绝。
2. **把"解析出块"当成"解析质量好"**：合成 DOCX 跑通不等于真实扫描 PDF 的 OCR 质量达标。后者本课未验证。
3. **忽略位置信息**：`_docx_blocks` 返回有序块，表格单独标 `docx_table`。丢了顺序就追不回"在原文第几段"。
4. **把表格当普通段落**：表格块有独立类型，处理逻辑不同。复杂表格的解析质量未验证。
5. **跳过 state 产出**：`state/blocks.json` 会被第 09 课 M1 检查卡读取。不写，验收会提示缺这一项。

## 能证明什么 / 不能证明什么

| 档位 | 本课能给出的东西 | 依据 |
| --- | --- | --- |
| 本机验证 | DOCX 上传成功、解析出非空块、块带位置 | 你刚跑的命令 |
| 源码事实 | 上传四步、大小限制、解析器选择 | `evidence.py::ingest_file` |
| 未验证 | 真实扫描 PDF/OCR、复杂 XLSX、音视频转写质量 | 本课只用合成 DOCX，**未验证** |

## 本篇产物 → 被谁用

脚本已自动写入 `state/blocks.json`。下一课 [09 里程碑 M1](09-里程碑M1可追溯证据库.md) 会用 M1 检查卡验收这一编：证据库里现在既有文本证据，也有文件证据块，都能追回来源。

## 独立挑战：手算一个块的字符位置

找一个短句，例如"我用 Python 做过 RAG 项目"，数出"RAG"这三个字符在整句里的起止位置（从 0 开始数）。写成 `{char_start, char_end}`。

然后想：**为什么块要带位置，而不只是带文本？** 回答时请用第 04 课的例子——如果引用只说"他懂 RAG"而不说这句话在原文第几个字，用户怎么核对这句话是不是断章取义？

进阶：如果文档被改动，在"RAG"前面插入一段话，原来的 `char_start` 还准吗？想想为什么系统要用"指纹"来判断块是否过期。

## 下一步

第 09 课停下来盘点：从三张卡片到证据库，你手上到底有什么？做一次"随机抽一条结论追回原文"的演示，把 M1 检查卡勾上。
