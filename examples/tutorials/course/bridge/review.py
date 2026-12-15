"""W07 教学案例：面试复盘 → 任务草稿 → 人工确认 → 成果 → 画像提案草稿。

边界（与生产实现不同）：
- 只复用 mini_agent/bridge 的词法检索与教学 SQLite；不 import 生产后端、不写生产库；
- 「面试问题」不是能力证据，「自述回答」只标为用户自陈；抽取出的主题不带能力结论；
- 没有证据的主题直接拒绝生成任务；生成任务必须等用户确认；
- 成果引用已有 Evidence ID 且需要用户确认，只产生**待处理**的画像更新提案，不自动写画像；
- 稳定 `request_key` 做重复提交去重，revision 做乐观并发检查，跨案例只给关联建议不覆盖。
"""
from __future__ import annotations

import hashlib
import re
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from core import default_retriever, load_evidence
from store import Store

MAX_TEXT = 2000
MAX_TOPICS = 4
MAX_EVIDENCE = 3
# 教学夹具里只认这些已知技能名；未知主题交给用户，不猜、不升级为能力事实。
SKILL_ALIASES = {
    "python": "Python",
    "fastapi": "FastAPI",
    "langgraph": "LangGraph",
    "rag": "RAG",
    "检索增强": "RAG",
    "docker": "Docker",
    "容器": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "redis": "Redis",
    "mcp": "MCP",
    "typescript": "TypeScript",
}


class ReviewError(ValueError):
    """教学案例的可预期错误；异常消息以稳定 code 开头。"""


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().casefold()


def _clauses(text: str) -> list[str]:
    return [part.strip() for part in re.split(r"[。；;！？!?\n，,]+", text) if part.strip()]


def extract_topics(question: str, own_answer: str) -> list[dict[str, Any]]:
    """确定性的离线抽取：只列出能在用户原文里逐字定位的已知技能。

    真实产品可换成模型抽取，但同样要保留 `quote`、`source` 与 `confidence`，
    并且「面试问题」与「自述回答」都不能直接晋升为能力事实。
    """
    topics: list[dict[str, Any]] = []
    for source, text in (("interview_question", question), ("self_answer", own_answer)):
        for clause in _clauses(text):
            lowered = clause.casefold()
            for alias, canonical in SKILL_ALIASES.items():
                if alias not in lowered or any(
                    row["name"].casefold() == canonical.casefold() for row in topics
                ):
                    continue
                topics.append({
                    "name": canonical,
                    "quote": clause,
                    "source": source,
                    "source_kind": (
                        "user_self_report" if source == "self_answer" else "interview_prompt"
                    ),
                    "confidence": "high",
                    "needs_human": False,
                })
                if len(topics) >= MAX_TOPICS:
                    return topics
    if not topics:
        topics.append({
            "name": "未识别主题", "quote": "", "source": "interview_question",
            "source_kind": "unparsed", "confidence": "low", "needs_human": True,
        })
    return topics


def _evidence_refs(
    topic: dict[str, Any],
    evidence: list[dict[str, Any]],
    retriever: Callable,
) -> list[dict[str, Any]]:
    query = f"{topic['name']} {topic['quote']}".strip()
    hits = retriever(query, evidence) or []
    refs: list[dict[str, Any]] = []
    for hit in hits[:MAX_EVIDENCE]:
        content = str(hit.get("content") or "")
        exact = topic["name"].casefold() in content.casefold()
        refs.append({
            "evidence_id": hit.get("evidence_id") or hit.get("id"),
            "source_name": hit.get("source_name"),
            "quote": content[:300],
            "reference_check": "exact_quote" if exact else "reference_only",
            "score": hit.get("score"),
        })
    return [ref for ref in refs if ref["evidence_id"]]


def _task_draft(topic: dict[str, Any], refs: list[dict[str, Any]]) -> dict[str, Any]:
    ids = ", ".join(ref["evidence_id"] for ref in refs)
    return {
        "skill": topic["name"],
        "title": f"复盘并实践：{topic['name']}",
        "goal": f"针对面试里提到的「{topic['name']}」，准备一段能演示的实践与回答。",
        "verification": f"用代码或项目片段说明{topic['name']}的关键决策，并引用证据 {ids}。",
        "evidence_ids": [ref["evidence_id"] for ref in refs],
        "source_quote": topic["quote"],
        "source": topic["source"],
        "confirmation": "unconfirmed",
        "capability_claim": "none",
    }


def create_review(
    store: Store,
    *,
    owner_id: str,
    question: str,
    own_answer: str,
    request_key: str,
    job_id: str | None = None,
    goal_id: str | None = None,
    retriever: Callable | None = None,
) -> dict[str, Any]:
    """新建一个复盘案例；相同 request_key 且内容一致时返回原记录去重。"""
    if not owner_id or not request_key or len(request_key) > 80:
        raise ReviewError("invalid_owner_or_request_key")
    if not question.strip() or not own_answer.strip():
        raise ReviewError("question_and_answer_required")
    if len(question) > MAX_TEXT or len(own_answer) > MAX_TEXT:
        raise ReviewError("text_too_long")
    if job_id and len(job_id) > 36 or goal_id and len(goal_id) > 36:
        raise ReviewError("invalid_reference_id")

    existing = store.review_case_by_key(owner_id, request_key)
    if existing is not None:
        event = existing["event"]
        if _normalize(event["question"]) != _normalize(question) or _normalize(
            event["own_answer"]
        ) != _normalize(own_answer):
            raise ReviewError("request_key_conflict: 同一 request key 不能提交不同内容")
        return {**existing, "dedup": True}

    evidence = load_evidence(store)
    search = retriever or default_retriever(evidence)
    topics = extract_topics(question, own_answer)
    drafts: list[dict[str, Any]] = []
    for index, topic in enumerate(topics):
        refs = _evidence_refs(topic, evidence, search)
        if topic["needs_human"]:
            status = "needs_human"
        elif not refs:
            status = "rejected_no_evidence"
        else:
            status = "pending"
        drafts.append({
            "id": f"d{index + 1}",
            "topic": topic,
            "evidence_refs": refs,
            "status": status,
            "task_draft": _task_draft(topic, refs) if status == "pending" else None,
            "revision": 1,
        })

    payload = {
        "id": "rv-" + uuid.uuid4().hex[:12],
        "owner_id": owner_id,
        "request_key": request_key,
        "revision": 1,
        "schema": "interview_review_v1",
        "event": {
            "question": question,
            "own_answer": own_answer,
            "job_id": job_id,
            # 不伪造 JD：没有关联岗位就明确写 null。
            "job_context": None,
            "goal_suggestion": goal_id,
            "created_at": _now(),
        },
        "topics": topics,
        "drafts": drafts,
        "tasks": [],
        "achievements": [],
        "proposals": [],
    }
    store.create_review_case(owner_id, request_key, payload)
    return {**payload, "dedup": False}


def load_review_case(store: Store, owner_id: str, case_id: str) -> dict[str, Any]:
    case = store.review_case(owner_id, case_id)
    if case is None:
        raise ReviewError("review_not_found: 复盘不存在或不属于当前用户")
    return case


def _find(case: dict[str, Any], group: str, item_id: str) -> dict[str, Any] | None:
    return next((item for item in case[group] if item["id"] == item_id), None)


def decide_draft(
    store: Store,
    owner_id: str,
    case_id: str,
    draft_id: str,
    action: str,
    *,
    expected_revision: int,
    edits: dict[str, str] | None = None,
    link_to_existing: bool = False,
) -> dict[str, Any]:
    """确认 / 编辑 / 拒绝 / 删除草稿；只有确认才生成任务。"""
    if action not in {"confirm", "edit", "reject", "delete"}:
        raise ReviewError("invalid_action")
    case = load_review_case(store, owner_id, case_id)
    if case["revision"] != expected_revision:
        raise ReviewError("revision_conflict: 复盘已被其他操作更新，请重新读取")
    draft = _find(case, "drafts", draft_id)
    if draft is None or draft["status"] == "deleted":
        raise ReviewError("draft_not_found")

    if action == "reject":
        draft["status"] = "rejected"
    elif action == "delete":
        draft["status"] = "deleted"
        for task in case["tasks"]:
            if task["draft_id"] == draft_id and task["status"] == "待开始":
                task["status"] = "cancelled"
    elif action == "edit":
        draft_task = draft.get("task_draft")
        if draft_task is None:
            raise ReviewError("no_task_draft: 无证据或待人工核实的主题不能生成任务")
        for key in ("title", "goal", "verification"):
            value = (edits or {}).get(key)
            if value is not None:
                if not isinstance(value, str) or not 1 <= len(value) <= 500:
                    raise ReviewError("invalid_edit")
                draft_task[key] = value
        draft["status"] = "edited"
    else:  # confirm
        draft_task = draft.get("task_draft")
        if draft_task is None:
            raise ReviewError("no_task_draft: 无证据或待人工核实的主题不能生成任务")
        for key in ("title", "goal", "verification"):
            value = (edits or {}).get(key)
            if value is not None:
                if not isinstance(value, str) or not 1 <= len(value) <= 500:
                    raise ReviewError("invalid_edit")
                draft_task[key] = value

        duplicates = [
            {"case_id": other["id"], "task_id": task["id"]}
            for other in store.review_cases(owner_id)
            if other["id"] != case_id
            for task in other["tasks"]
            if task["skill"] == draft_task["skill"] and task["status"] != "cancelled"
        ]
        if duplicates and not link_to_existing:
            draft["status"] = "needs_link_decision"
            draft["duplicate_suggestion"] = duplicates[0]
        else:
            task_id = "task-" + hashlib.sha256(
                f"{case_id}:{draft_id}".encode()
            ).hexdigest()[:12]
            if _find(case, "tasks", task_id) is not None:
                return {**case, "dedup": True}
            case["tasks"].append({
                "id": task_id,
                "draft_id": draft_id,
                "skill": draft_task["skill"],
                "title": draft_task["title"],
                "goal": draft_task["goal"],
                "verification": draft_task["verification"],
                "evidence_ids": list(draft_task["evidence_ids"]),
                "source": draft_task["source"],
                "source_quote": draft_task["source_quote"],
                "confirmation": "confirmed_by_user",
                "capability_claim": "none",
                "status": "待开始",
                "request_key": f"task:{case_id}:{draft_id}",
                "linked_suggestion": duplicates[0] if link_to_existing else None,
                "created_at": _now(),
            })
            draft["status"] = "confirmed"
            draft["task_id"] = task_id

    case["revision"] += 1
    store.update_review_case(owner_id, case_id, expected_revision, case)
    return {**case, "dedup": False}


def complete_task(
    store: Store,
    owner_id: str,
    case_id: str,
    task_id: str,
    *,
    expected_revision: int,
    artifact: str,
    evidence_ids: list[str],
    confirmed_by_user: bool,
) -> dict[str, Any]:
    """成果引用已有证据且需人工确认；只产生待处理的画像更新提案。"""
    if confirmed_by_user is not True:
        raise ReviewError("manual_confirmation_required")
    if not artifact.strip() or len(artifact) > MAX_TEXT:
        raise ReviewError("invalid_artifact")
    if not evidence_ids or any(not isinstance(item, str) for item in evidence_ids):
        raise ReviewError("evidence_required")
    case = load_review_case(store, owner_id, case_id)
    if case["revision"] != expected_revision:
        raise ReviewError("revision_conflict: 复盘已被其他操作更新，请重新读取")
    task = _find(case, "tasks", task_id)
    if task is None or task["status"] == "cancelled":
        raise ReviewError("task_not_found")
    valid_ids = {row["evidence_id"] for row in store.evidence()}
    if not set(evidence_ids) <= valid_ids:
        raise ReviewError("unknown_evidence: 成果只能引用教学库中已有的证据")
    if _find(case, "achievements", "ac-" + task_id) is not None:
        return {**case, "dedup": True}

    task["status"] = "已完成"
    achievement_id = "ac-" + task_id
    case["achievements"].append({
        "id": achievement_id,
        "task_id": task_id,
        "artifact": artifact,
        "evidence_ids": list(dict.fromkeys(evidence_ids)),
        "confirmation": "confirmed_by_user",
        "applied_to_profile": False,
        "created_at": _now(),
    })
    case["proposals"].append({
        "id": "pp-" + task_id,
        "skill": task["skill"],
        "evidence_ids": list(dict.fromkeys(evidence_ids)),
        "status": "pending",
        "applied": False,
        "source_task_id": task_id,
        "note": "画像更新提案草稿；需走已有确认流程，未自动写入能力事实。",
    })
    case["revision"] += 1
    store.update_review_case(owner_id, case_id, expected_revision, case)
    return {**case, "dedup": False}


def brief(case: dict[str, Any]) -> dict[str, Any]:
    """CLI 输出用的紧凑摘要。"""
    return {
        "case_id": case["id"],
        "revision": case["revision"],
        "dedup": case.get("dedup", False),
        "has_job": bool(case["event"]["job_id"]),
        "topics": [row["name"] for row in case["topics"]],
        "drafts": [{"id": row["id"], "status": row["status"]} for row in case["drafts"]],
        "tasks": [
            {"id": row["id"], "status": row["status"], "skill": row["skill"]}
            for row in case["tasks"]
        ],
        "achievements": [row["id"] for row in case["achievements"]],
        "proposals": [
            {"id": row["id"], "status": row["status"], "applied": row["applied"]}
            for row in case["proposals"]
        ],
    }
