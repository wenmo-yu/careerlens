"""One place that answers "which Evidence does this artifact depend on".

Privacy deletion must not rely on a per-artifact field checklist: a new field
added by a later feature would silently escape redaction. Every artifact that
embeds evidence references goes through this module instead.

The scanner is deliberately conservative. Anything it cannot understand counts
as a dependency, so an unknown shape invalidates the artifact rather than
leaving derived text behind after the source is deleted.
"""

from typing import Any

# Keys whose value is a list of Evidence ids.
ID_LIST_KEYS = (
    "evidence_ids",
    "conflicting_evidence_ids",
    "referenced_evidence_ids",
)

# Keys whose value is a single Evidence id.
ID_KEYS = ("evidence_id",)

# Keys whose value is a list of reference objects carrying `evidence_id`.
REF_LIST_KEYS = ("evidence_refs", "candidates", "requirement_reviews")

MAX_DEPTH = 10
MAX_NODES = 20_000


def _scan(node: Any, ids: set[str], state: dict, depth: int) -> None:
    state["nodes"] += 1
    if state["nodes"] > MAX_NODES or depth > MAX_DEPTH:
        state["certain"] = False
        return
    if isinstance(node, list):
        for item in node:
            _scan(item, ids, state, depth + 1)
        return
    if not isinstance(node, dict):
        return
    for key in ID_LIST_KEYS:
        if key not in node:
            continue
        value = node[key]
        if not isinstance(value, list):
            state["certain"] = False
            continue
        for item in value:
            if isinstance(item, str):
                ids.add(item)
            else:
                state["certain"] = False
    for key in ID_KEYS:
        if key not in node:
            continue
        value = node[key]
        if isinstance(value, str):
            ids.add(value)
        else:
            state["certain"] = False
    for key in REF_LIST_KEYS:
        if key not in node:
            continue
        value = node[key]
        if not isinstance(value, list):
            state["certain"] = False
            continue
        _scan(value, ids, state, depth + 1)
    for key, value in node.items():
        if key in ID_LIST_KEYS or key in ID_KEYS or key in REF_LIST_KEYS:
            continue
        if isinstance(value, (dict, list)):
            _scan(value, ids, state, depth + 1)


def artifact_dependencies(*payloads: Any) -> tuple[set[str], bool]:
    """Return (evidence ids, certain).

    `certain` is False when some part of the payload could not be interpreted,
    which callers must treat as "depends on everything it might reference".
    """
    ids: set[str] = set()
    certain = True
    for payload in payloads:
        state = {"nodes": 0, "certain": True}
        _scan(payload, ids, state, 0)
        certain = certain and state["certain"]
    return ids, certain


def depends_on(*payloads: Any, evidence_id: str) -> bool:
    ids, certain = artifact_dependencies(*payloads)
    return (not certain) or evidence_id in ids
