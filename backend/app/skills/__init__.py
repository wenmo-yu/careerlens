"""Declarative task skills shared by the copilot and the agent loop."""

from app.skills.registry import (
    BUILTIN_DIR,
    Skill,
    SkillError,
    agent_instructions,
    all_skills,
    apply_skill,
    catalog,
    for_intent,
    for_role,
    get_skill,
    load_directory,
    prompt_block,
    skill_index,
)

__all__ = [
    "BUILTIN_DIR", "Skill", "SkillError", "agent_instructions", "all_skills",
    "apply_skill", "catalog", "for_intent", "for_role", "get_skill",
    "load_directory", "prompt_block", "skill_index",
]
