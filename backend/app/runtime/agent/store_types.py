"""Shared value types, exceptions and event kinds for the Agent store.

Split from ``store.py`` so session, claim and settlement modules can import
these definitions without a circular dependency.
"""

from __future__ import annotations

from dataclasses import dataclass, field

# A coordinator parks in this state while its experts run; it holds no compute.
AWAITING_EXPERTS = "awaiting_experts"

# Must stay in sync with contracts/agent-runtime-v1.json (asserted in tests).
RUN_EVENT_KINDS = (
    "run.queued",
    "run.started",
    "run.acknowledged",
    "team.waiting",
    "message.delta",
    "message.completed",
    "tool.requested",
    "tool.completed",
    "approval.requested",
    "approval.resolved",
    "run.settled",
    "run.committed",
    "run.interrupted",
    "run.failed",
    "run.cancelled",
    "privacy.redacted",
)


class AgentConflict(ValueError):
    """The request contradicts durable state (wrong session, duplicate, closed)."""


class AgentRuntimeUnavailable(RuntimeError):
    """The API cannot accept a new turn while the scheduler is unavailable."""


class AgentQueueFull(AgentConflict):
    """The user's outstanding Agent runs have reached the admission limit."""


class StaleClaim(Exception):
    """The claim's fencing token or runtime generation is no longer current."""


@dataclass(frozen=True)
class AgentClaim:
    run_id: str
    user_id: str
    session_id: str
    owner: str
    attempt: int
    fencing_token: int
    text: str
    # Durable recovery state (pending approval/tool) survives CLI and daemon
    # restarts; a claim without one simply carries an empty dict.
    payload: dict = field(default_factory=dict)


@dataclass(frozen=True)
class AgentEvent:
    seq: int
    kind: str
    data: dict
