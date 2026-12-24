"""Declarative task skills for the career copilot and agent loop.

A skill is a versioned playbook (instructions, output contract and recommended
tools), not a capability. It cannot widen a role allowlist, grant write access
or bypass tool approval: the gateway still filters tools by capability and
registry. Built-ins are JSON files so they are reviewable without code changes.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

BUILTIN_DIR = Path(__file__).resolve().parent / "builtin"
MAX_INSTRUCTIONS = 8_000
MAX_CONTRACT = 1_000
ALLOWED_INTENTS = frozenset({
    "evidence_explanation", "skill_gap", "career_direction", "profile_question",
})
ALLOWED_ROLES = frozenset({
    "assistant", "researcher", "reviewer", "synthesizer",
    "evidence_researcher", "job_analyst", "learning_planner",
    "evidence_reviewer", "career_coach",
})
_ID = re.compile(r"^[a-z][a-z0-9_]{1,63}$")
_FIELDS = frozenset({
    "id", "name", "description", "version", "intents", "roles",
    "tools", "instructions", "output_contract",
})


class SkillError(ValueError):
    """A built-in skill file is malformed or ambiguous."""


@dataclass(frozen=True)
class Skill:
    id: str
    name: str
    description: str
    version: int
    intents: tuple[str, ...]
    roles: tuple[str, ...]
    tools: tuple[str, ...]
    instructions: str
    output_contract: str

    def brief(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "version": self.version,
            "intents": list(self.intents),
            "roles": list(self.roles),
            "tools": list(self.tools),
        }


def _string_list(
    value: Any, field: str, *, allowed: frozenset[str] | None = None,
) -> tuple[str, ...]:
    if not isinstance(value, list) or any(
        not isinstance(item, str) or not item.strip() for item in value
    ):
        raise SkillError(f"{field} must be a list of non-empty strings")
    cleaned = tuple(dict.fromkeys(item.strip() for item in value))
    if len(cleaned) != len(value):
        raise SkillError(f"{field} must not contain duplicates")
    if allowed is not None and not set(cleaned) <= allowed:
        unknown = sorted(set(cleaned) - allowed)
        raise SkillError(f"{field} has unknown entries: {', '.join(unknown)}")
    return cleaned


def _parse(path: Path) -> Skill:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SkillError(f"{path.name}: invalid JSON: {exc}") from exc
    if not isinstance(raw, dict):
        raise SkillError(f"{path.name}: skill must be an object")
    unknown = sorted(set(raw) - _FIELDS)
    missing = sorted(_FIELDS - set(raw))
    if unknown or missing:
        raise SkillError(f"{path.name}: missing={missing} unknown={unknown}")
    skill_id = raw["id"]
    if not isinstance(skill_id, str) or not _ID.match(skill_id) or path.stem != skill_id:
        raise SkillError(f"{path.name}: id must be lowercase and match the file name")
    name = raw["name"]
    description = raw["description"]
    instructions = raw["instructions"]
    contract = raw["output_contract"]
    for field, value in (
        ("name", name), ("description", description),
        ("instructions", instructions), ("output_contract", contract),
    ):
        if not isinstance(value, str) or not value.strip():
            raise SkillError(f"{path.name}: {field} must be a non-empty string")
    if (
        len(name) > 120 or len(description) > 500
        or len(instructions) > MAX_INSTRUCTIONS or len(contract) > MAX_CONTRACT
    ):
        raise SkillError(f"{path.name}: field exceeds size limit")
    version = raw["version"]
    if type(version) is not int or version < 1:
        raise SkillError(f"{path.name}: version must be a positive integer")
    tools = _string_list(raw["tools"], "tools")
    if len(tools) > 30:
        raise SkillError(f"{path.name}: too many tools")
    return Skill(
        id=skill_id,
        name=name.strip(),
        description=description.strip(),
        version=version,
        intents=_string_list(raw["intents"], "intents", allowed=ALLOWED_INTENTS),
        roles=_string_list(raw["roles"], "roles", allowed=ALLOWED_ROLES),
        tools=tools,
        instructions=instructions.strip(),
        output_contract=contract.strip(),
    )


def load_directory(directory: Path = BUILTIN_DIR) -> tuple[Skill, ...]:
    files = sorted(directory.glob("*.json"))
    if not files:
        raise SkillError("no built-in skills found")
    skills = tuple(_parse(path) for path in files)
    ids = [skill.id for skill in skills]
    if len(set(ids)) != len(ids):
        raise SkillError("duplicate skill ids")
    claimed: dict[str, str] = {}
    for skill in skills:
        for intent in skill.intents:
            if intent in claimed:
                raise SkillError(
                    f"intent {intent} claimed by both {claimed[intent]} and {skill.id}"
                )
            claimed[intent] = skill.id
    return skills


@lru_cache(maxsize=1)
def all_skills() -> tuple[Skill, ...]:
    return load_directory()


def get_skill(skill_id: str) -> Skill | None:
    return next((skill for skill in all_skills() if skill.id == skill_id), None)


def for_intent(intent: str) -> Skill | None:
    return next((skill for skill in all_skills() if intent in skill.intents), None)


def for_role(role: str) -> tuple[Skill, ...]:
    return tuple(skill for skill in all_skills() if role in skill.roles)


def prompt_block(skill: Skill) -> str:
    return (
        f"【技能：{skill.name}（{skill.id}）】\n{skill.instructions}\n"
        f"输出要求：{skill.output_contract}"
    )


def apply_skill(system_prompt: str, intent: str) -> str:
    skill = for_intent(intent)
    if skill is None:
        return system_prompt
    return f"{system_prompt}\n\n{prompt_block(skill)}"


def skill_index() -> str:
    return "\n".join(f"- {skill.id}: {skill.description}" for skill in all_skills())


def agent_instructions(role: str) -> list[str]:
    """Prompt sections for the main agent or a scoped specialist role."""
    if role == "assistant":
        blocks = [
            "可用职业技能；需要完整步骤时调用 load_skill，skill_id 取下列值：\n"
            + skill_index(),
        ]
        blocks.extend(prompt_block(skill) for skill in for_role(role))
        return blocks
    return [prompt_block(skill) for skill in for_role(role)]


def catalog() -> list[dict[str, Any]]:
    return [skill.brief() for skill in all_skills()]
