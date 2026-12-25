"""Tutorial quality gate: catch drift between docs, tutorials and source.

Complements docs-site/build.py (which already checks local link targets). This
script checks what a link checker cannot:

1. public tutorials/docs must not depend on repository-external private docs;
2. source paths referenced as `backend/...`, `docs/...`, `tutorials/...`, etc.
   in inline code must exist;
3. code fences that are explicitly non-runnable must carry a marker;
4. the task library and learning-route index stay consistent with each other;
5. state keys used by the teaching project have a documented producer.

Run from the repository root:
    python scripts/check_tutorial_quality.py

Exit 0 when clean, 1 with a problem list otherwise.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DIRS = (Path("tutorials"), Path("docs"))
PUBLIC_FILES = (Path("README.md"), Path("CONTRIBUTING.md"))
SOURCE_PREFIXES = (
    "backend/", "frontend/", "docs/", "tutorials/", "examples/", "desktop/",
    "contracts/", "eval/", "scripts/", ".github/",
)
# Explicitly non-runnable fences say so in the info string or first line.
NON_RUNNABLE = ("text", "plaintext", "diff", "mermaid", "jsonc", "pseudo")
# Paths that are intentionally illustrative, version-pinned, or historical.
PATH_ALLOWLIST = (
    "backend/app/api/routes/career-workspace.tsx",  # historical task text only
)
PRIVATE_DOC_PATTERNS = (
    "CareerLens教程",
    "CareerLens面试问答",
    "本地管理文档",
    "工作区根目录",
)


def collect_markdown() -> list[Path]:
    files = [p for d in PUBLIC_DIRS for p in (ROOT / d).rglob("*.md")]
    files += [ROOT / f for f in PUBLIC_FILES]
    return sorted(p for p in files if p.is_file() and "旧版" not in p.parts)


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def check_private_docs(files: list[Path]) -> list[str]:
    problems: list[str] = []
    for path in files:
        text = path.read_text(encoding="utf-8", errors="replace")
        for pattern in PRIVATE_DOC_PATTERNS:
            if pattern in text:
                problems.append(f"{rel(path)} references repository-external document: {pattern}")
    return problems


def check_source_paths(files: list[Path]) -> list[str]:
    """Inline-code paths that look like source files must exist.

    Only match a path with a file extension, so directory mentions and prose
    like `backend/app/services/` do not trigger. Version pinned examples may
    end with a line number (:123).

    Scope: current mainline tutorials (top-level tutorials/*.md) and top-level
    docs/*.md. Excluded on purpose:
      - docs/adr/* and tutorials/附/* are historical/legacy navigation;
      - tutorials/个人作品/* templates describe the LEARNER's own repo, whose
        docs/validation.md etc. do not live in this repository.
    """
    problems: list[str] = []
    prefix = "|".join(re.escape(p) for p in SOURCE_PREFIXES)
    tail = r"[A-Za-z0-9_./\-]+\.[A-Za-z0-9]+(?::\d+(?:-\d+)?)?"
    pattern = re.compile(r"`((?:" + prefix + ")" + tail + ")`")
    seen: set[tuple[str, str]] = set()
    for path in files:
        if path.parent == ROOT / "docs" / "adr":
            continue
        if "附" in path.parts or "个人作品" in path.parts or "旧版" in path.parts:
            continue
        if path.parent not in (ROOT / "tutorials", ROOT / "docs", ROOT):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        for match in pattern.finditer(text):
            raw = match.group(1)
            clean = raw.split(":", 1)[0]
            if clean in PATH_ALLOWLIST:
                continue
            key = (rel(path), clean)
            if key in seen:
                continue
            seen.add(key)
            if not (ROOT / clean).exists():
                problems.append(f"{rel(path)} references missing source path: `{raw}`")
    return problems


def check_fence_markers(files: list[Path]) -> list[str]:
    """A code block with `request(` but no question payload must be marked.

    This catches the class of bug where a tutorial shows a helper call that
    cannot perform the described experiment. Only files that claim a runnable
    minimal experiment are checked, i.e. they contain both `answer(` and
    `可运行`.
    """
    problems: list[str] = []
    for path in files:
        text = path.read_text(encoding="utf-8", errors="replace")
        if "answer(" not in text or "可运行" not in text:
            continue
        for match in re.finditer(r"```(\w*)\n(.*?)```", text, re.DOTALL):
            lang, body = match.group(1), match.group(2)
            if "request(" not in body or "def answer(" not in body:
                continue
            if lang in NON_RUNNABLE or "示意" in body or "伪代码" in body:
                continue
            if '"message"' not in body and "'message'" not in body:
                line = text[: match.start()].count("\n") + 1
                problems.append(
                    f"{rel(path)}:{line} runnable answer() sample does not pass a message/question"
                )
    return problems


def check_index_consistency() -> list[str]:
    problems: list[str] = []
    tasks = ROOT / "tutorials/个人作品/改造任务库.md"
    routes = ROOT / "tutorials/学习路线选择.md"
    readme = ROOT / "README.md"
    for path in (tasks, routes, readme):
        if not path.exists():
            problems.append(f"missing index file: {rel(path)}")
    if tasks.exists():
        text = tasks.read_text(encoding="utf-8")
        missing = [f"A{i}" for i in range(1, 9) if f"## A{i} ·" not in text]
        if missing:
            problems.append(f"改造任务库 missing task sections: {', '.join(missing)}")
        for marker in ("教学项目路线", "完整源码路线", "L1", "L2", "L3"):
            if marker not in text:
                problems.append(f"改造任务库 missing required marker: {marker}")
        # The recommendation component derives GitHub anchors from these exact
        # headings. Keep the two in sync (a real drift caught by frontend tests).
        recos = ROOT / "frontend/lib/practice-recommendations.ts"
        if recos.exists():
            reco_text = recos.read_text(encoding="utf-8")
            headings = {
                m.group(1).split(" · ", 1)[0]: m.group(1)
                for m in re.finditer(r"^## (A\d · .+)$", text, re.MULTILINE)
            }
            # Only tasks that the recommender actually maps need to be in sync.
            for task_id in set(re.findall(r'taskId: "(A\d)"', reco_text)):
                expected = headings.get(task_id)
                if expected and expected not in reco_text:
                    problems.append(
                        f"practice-recommendations.ts task title out of sync: {expected}"
                    )
    if routes.exists() and "路线 A" not in routes.read_text(encoding="utf-8"):
        problems.append("学习路线选择.md missing route A")
    return problems


def check_state_contract() -> list[str]:
    """Every state key in the course README names real producer/consumer lessons.

    A broken chain is one of the easiest drifts to miss: a lesson gets renamed or
    removed, but the contract table still points at it. Check that each row has
    a producer, at least one consumer, and that every numbered lesson in either
    column resolves to a real `NN-*.md` file. We deliberately do NOT require the
    key string to appear verbatim in that lesson's prose — some keys are written
    as `state.write(...)` variants — so this check cannot produce false drift.
    """
    problems: list[str] = []
    readme = ROOT / "examples/tutorials/course/README.md"
    if not readme.exists():
        return [f"missing {rel(readme)}"]
    text = readme.read_text(encoding="utf-8")
    rows = re.findall(
        r"\|\s*`([a-z0-9_]+\.json)`\s*\|\s*([^|]+?)\s*\|\s*[^|]*?\|\s*([^|]+?)\s*\|",
        text,
    )
    if not rows:
        return ["course README state contract table not found"]
    state_py = ROOT / "examples/tutorials/course/state.py"
    if not state_py.exists():
        problems.append(f"missing {rel(state_py)}")
    lesson_files = {int(p.name[:2]) for p in ROOT.glob("tutorials/[0-9][0-9]-*.md")}
    for key, producer, consumer in rows:
        prod_nums = re.findall(r"\b\d{1,2}\b", producer)
        cons_nums = re.findall(r"\b\d{1,2}\b", consumer)
        if not prod_nums:
            problems.append(f"state contract {key} has no producer lesson")
        if not cons_nums and "全书自检" not in consumer:
            problems.append(f"state contract {key} has no consumer lesson")
        for num in prod_nums + cons_nums:
            if int(num) not in lesson_files:
                problems.append(
                    f"state contract {key} references missing lesson {num}"
                )
    return problems


def check_retrieval_contract() -> list[str]:
    """Current retrieval fallback is three-way RRF, not a 0.45/0.55/0.25
    weighted sum (changed in 0514687). Outdated wording may only survive in
    the explicitly archived legacy directory, never in current tutorials."""
    problems: list[str] = []
    hybrid = ROOT / "backend/app/retrieval/hybrid.py"
    if not hybrid.exists() or "60 + rank" not in hybrid.read_text(encoding="utf-8"):
        problems.append("hybrid.py RRF fusion changed; recheck retrieval docs")
    stale = re.compile(r"0\.45\s*[×x*/]|0\.55\s*[×x*/]|exact_bonus\s*=\s*0\.25")
    for path in collect_markdown():
        relpath = path.relative_to(ROOT).as_posix()
        if relpath.startswith("tutorials/旧版/"):
            continue
        for lineno, line in enumerate(
            path.read_text(encoding="utf-8", errors="replace").splitlines(), 1
        ):
            if not stale.search(line):
                continue
            # Lines that explicitly describe the old behaviour as outdated are
            # legitimate migration notes, not stale claims about current code.
            if any(mark in line for mark in ("旧", "过时", "已过时", "已变更", "旧实现")):
                continue
            problems.append(
                f"outdated local-retrieval weighting in {relpath}:{lineno}"
            )
    return problems


def check_mcp_tool_count() -> list[str]:
    """MCP server tool count is statically countable via @mcp.tool() decorators.
    Tutorials that assert the current contract's tool count must match source.
    Teaching selections ('5 representative tools') are exempt."""
    problems: list[str] = []
    server = ROOT / "backend/app/mcp/server.py"
    if not server.exists():
        return [f"missing {rel(server)}"]
    actual = len(re.findall(
        r"@mcp\.tool\(\)", server.read_text(encoding="utf-8")
    ))
    if not actual:
        return ["cannot count @mcp.tool() decorators in server.py"]
    # Strong assertions about the current/complete MCP contract.
    strong = re.compile(
        r"(?:当前源码|完整.{0,4}合约|一共|共)\s*\*{0,2}(\d{1,3})\s*个\*{0,2}\s*工具"
    )
    for path in collect_markdown():
        relpath = path.relative_to(ROOT).as_posix()
        if relpath.startswith("tutorials/旧版/"):
            continue
        for lineno, line in enumerate(
            path.read_text(encoding="utf-8", errors="replace").splitlines(), 1
        ):
            for match in strong.finditer(line):
                stated = int(match.group(1))
                if stated != actual:
                    problems.append(
                        f"MCP tool count in {relpath}:{lineno} says {stated}, "
                        f"source has {actual} @mcp.tool()"
                    )
    return problems


def check_chat_evidence_field() -> list[str]:
    """POST /api/v1/chat returns retrieved_evidence items keyed by evidence_id,
    not id (the import API's EvidenceRead uses id). Tutorial 26 once printed
    '证据 ID: None' by calling item.get('id') on chat evidence."""
    problems: list[str] = []
    chat_route = ROOT / "backend/app/api/routes/chat.py"
    if not chat_route.exists() or "retrieved_evidence" not in chat_route.read_text(
        encoding="utf-8"
    ):
        problems.append("chat.py retrieved_evidence contract changed; recheck docs")
    lesson26 = ROOT / "tutorials/26-从空目录写一个证据助手.md"
    if not lesson26.exists():
        return problems
    text = lesson26.read_text(encoding="utf-8")
    # Only the chat-evidence rendering line matters; an explicit statement that
    # id is wrong is allowed.
    for lineno, line in enumerate(text.splitlines(), 1):
        if "证据 ID" in line and "item.get('id')" in line:
            problems.append(f"lesson 26 chat evidence uses id instead of evidence_id:{lineno}")
    if "item.get('evidence_id')" not in text:
        problems.append("lesson 26 no longer demonstrates evidence_id field")
    return problems



def check_bridge_contract() -> list[str]:
    """B1–B6 教学桥接：文件齐、边界写在文档里、不 import 生产后端。"""
    bridge = ROOT / "examples/tutorials/course/bridge"
    required = [
        "README.md",
        "app.py",
        "core.py",
        "store.py",
        "mcp_server.py",
        "mcp_client.py",
        "requirements.txt",
        "Dockerfile",
        "static/index.html",
        "tests/test_app.py",
        "tests/test_core.py",
        "tests/test_mcp.py",
        "tests/test_store.py",
    ]
    problems: list[str] = []
    for name in required:
        if not (bridge / name).exists():
            problems.append(f"bridge missing {name}")
    readme = bridge / "README.md"
    if readme.exists():
        text = readme.read_text(encoding="utf-8")
        for stage in ("B1", "B2", "B3", "B4", "B5", "B6"):
            if f"| {stage} |" not in text:
                problems.append(f"bridge README missing stage row {stage}")
        if "不是生产服务" not in text:
            problems.append("bridge README lost the non-production boundary")
        if "B6" in text and "未在本机构建验证" not in text:
            problems.append("bridge Docker build status must stay honest")
    ignore = bridge / ".gitignore"
    if not ignore.exists() or ".data/" not in ignore.read_text(encoding="utf-8"):
        problems.append("bridge/.gitignore must ignore the teaching database")
    if (bridge / ".data").exists():
        problems.append("bridge/.data exists; teaching DB must not be committed")
    requirements = bridge / "requirements.txt"
    if requirements.exists():
        text = requirements.read_text(encoding="utf-8")
        for pin in ("fastapi==", "uvicorn=="):
            if pin not in text:
                problems.append(f"bridge requirements missing pinned {pin}")
    for path in bridge.rglob("*.py"):
        text = path.read_text(encoding="utf-8", errors="replace")
        for pattern in ("from app.", "import app."):
            if pattern in text and "tests" not in path.parts:
                problems.append(f"bridge imports production backend: {rel(path)}")
    return problems

def check_match_status_contract(files: list[Path]) -> list[str]:
    """Current tutorials must describe the four match states, not the retired three.

    jobs.py::classify_match returns unknown when no legal evidence exists; gap is
    reserved for a user-confirmed missing skill. Archived lessons are exempt.
    """
    problems: list[str] = []
    forbidden = (
        ("classify_match——三档", "uses the retired three-state match wording"),
        ("三档判定", "uses the retired three-state match wording"),
        ("statuses': ['strong','partial','gap']", "lists three match states in state output"),
        ("画像没有 Python | gap", "maps missing evidence to gap instead of unknown"),
    )
    for path in files:
        if "旧版" in path.parts:
            continue
        # Keep the guard tight: only the lessons that teach the match states.
        taught = {
            "23-匹配分与缺口.md", "22-岗位要求抽取.md",
            "24-学习排期改一个变量看计划怎么变.md",
        }
        if path.name not in taught and "匹配" not in path.name and "面试" not in path.name:
            continue
        text = path.read_text(encoding="utf-8")
        for needle, why in forbidden:
            if needle in text:
                problems.append(f"{rel(path)} {why}: {needle!r}")
    return problems


def check_relative_links() -> list[str]:
    """Relative Markdown links must resolve outside the Docsify site shell.

    ``docs-site/_sidebar.md`` and ``docs-site/_coverpage.md`` are site-relative
    and checked by ``docs-site/build.py``. Archived ``旧版`` lessons are frozen
    and excluded. Everything else in the public tree must have valid targets.
    """
    problems: list[str] = []
    roots = ("tutorials", "docs", "examples", "deploy")
    root_names = ("README.md", "CONTRIBUTING.md", "CHANGELOG.md", "ROADMAP.md", "SECURITY.md")
    files = [ROOT / name for name in root_names]
    for name in roots:
        files += (ROOT / name).rglob("*.md")
    pattern = re.compile(r"(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
    for path in sorted(set(files)):
        if not path.is_file() or "旧版" in path.parts or ".cache" in path.parts:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        for match in pattern.finditer(text):
            target = match.group(1).split("#", 1)[0].split("?", 1)[0]
            if not target or target.startswith(("http://", "https://", "mailto:", "data:")):
                continue
            if not (path.parent / target).resolve().exists():
                problems.append(f"{rel(path)} broken relative link: {target}")
    return problems


def check_devcontainer_config() -> list[str]:
    """The one-click Codespaces entry must point at real compose files."""
    import json

    config_path = ROOT / ".devcontainer" / "devcontainer.json"
    if not config_path.is_file():
        return [".devcontainer/devcontainer.json is missing"]
    try:
        config = json.loads(config_path.read_text(encoding="utf-8"))
    except ValueError as exc:
        return [f".devcontainer/devcontainer.json invalid JSON: {exc}"]
    problems: list[str] = []
    compose_files = config.get("dockerComposeFile") or []
    if not isinstance(compose_files, list) or not compose_files:
        problems.append(".devcontainer/devcontainer.json has no dockerComposeFile")
    else:
        for item in compose_files:
            if not (config_path.parent / item).is_file():
                problems.append(f".devcontainer/devcontainer.json missing compose file: {item}")
    if config.get("service") != "workspace":
        problems.append(".devcontainer/devcontainer.json service must be workspace")
    return problems


def main() -> int:
    files = collect_markdown()
    problems: list[str] = []
    problems += check_private_docs(files)
    problems += check_source_paths(files)
    problems += check_fence_markers(files)
    problems += check_match_status_contract(files)
    problems += check_index_consistency()
    problems += check_state_contract()
    problems += check_retrieval_contract()
    problems += check_mcp_tool_count()
    problems += check_chat_evidence_field()
    problems += check_bridge_contract()
    problems += check_relative_links()
    problems += check_devcontainer_config()
    if problems:
        print(f"FAIL: {len(problems)} tutorial quality problem(s)")
        for item in problems[:80]:
            print(f"  - {item}")
        return 1
    print(f"OK: {len(files)} public markdown files checked, no quality problems")
    return 0


if __name__ == "__main__":
    sys.exit(main())
