"""Agent admission and CAS claim queries (split from ``store.py``).

Keeps fair per-user scheduling, expiry/retry handling and the event append
primitive together; ``store.py`` re-exports these names for existing callers.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased, undefer

from app.core.config import get_settings
from app.models.agent import AgentSession
from app.models.multi import AgentTask
from app.models.run import TERMINAL, AgentRun, RunEvent
from app.runtime.agent.store_types import (
    AgentClaim,
    AgentConflict,
    StaleClaim,
)
from app.runtime.store import (
    ACTIVE_QUEUE,
    end,
    now_seconds,
)
from app.runtime.store import (
    scope as lock_user_scope,
)


def _record_retry(run: AgentRun) -> bool:
    payload = dict(run.payload or {})
    failures = int(payload.get("retry_failures", max(0, run.attempts - 1))) + 1
    if failures >= run.max_attempts:
        return False
    run.payload = {**payload, "retry_failures": failures}
    return True


async def available_agent_slots(session: AsyncSession, user_id: str) -> int:
    """Caller holds the user admission lock when reserving a batch.

    A parked coordinator owns no compute while its parent task is still
    ``waiting`` for experts, so it releases its pending seat; its queued
    children still consume seats individually. Once the team finishes, the
    parent task leaves ``waiting`` and the coordinator counts again while it
    waits to resume.
    """
    waiting_coordinator = select(AgentTask.id).where(
        AgentTask.run_id == AgentRun.id,
        AgentTask.parent_id.is_(None),
        AgentTask.status == "waiting",
    ).exists()
    pending = await session.scalar(
        select(func.count())
        .select_from(AgentRun)
        .where(
            AgentRun.user_id == user_id,
            AgentRun.executor_kind == "agent",
            AgentRun.status.not_in(TERMINAL),
            ~waiting_coordinator,
        )
    )
    return max(0, get_settings().agent_pending_per_user - (pending or 0))


async def _append(
    session: AsyncSession,
    run: AgentRun,
    claim: AgentClaim | None,
    kind: str,
    data: dict[str, Any],
    *,
    generation: int | None = None,
) -> int:
    """Allocate seq and write the event; rejects stale claims atomically."""

    conditions = [AgentRun.id == run.id, AgentRun.status.not_in(TERMINAL)]
    if claim is not None:
        conditions.append(AgentRun.fencing_token == claim.fencing_token)
    result = await session.execute(
        update(AgentRun).where(*conditions).values(event_seq=AgentRun.event_seq + 1)
    )
    if result.rowcount != 1:
        raise StaleClaim("Run moved to another attempt or reached a terminal state")
    await session.refresh(run, ["event_seq", "status", "fencing_token"])
    body = dict(data)
    body.setdefault("attempt", claim.attempt if claim else 0)
    if generation is not None:
        body["runtime_generation"] = generation
    event = RunEvent(
        run_id=run.id,
        seq=run.event_seq,
        user_id=run.user_id,
        generation=generation or (claim.attempt if claim else 0),
        event_type=kind,
        data=body,
    )
    session.add(event)
    await session.flush()
    return run.event_seq


async def claim_agent_run(
    session: AsyncSession, *, owner: str, max_running: int,
    max_running_per_user: int | None = None,
) -> AgentClaim | None:
    """CAS-claim one queued agent run, respecting admission and session exclusivity.

    Users with fewer running runs are served first, then FIFO. Within one user
    at most ``max_running_per_user`` runs execute at once, so a multi-expert
    team cannot monopolize every global slot while another account waits.
    """

    # Reserve the instance admission row before counting runs. An empty user
    # id is reserved for this internal lock and cannot be issued an API token.
    await lock_user_scope(session, "", "agent_admission")
    now = now_seconds()
    abandoned = list(await session.scalars(
        select(AgentRun).where(
            AgentRun.executor_kind == "agent",
            AgentRun.status.in_((*ACTIVE_QUEUE, "waiting_confirmation")),
            AgentRun.created_at <= datetime.now(UTC) - timedelta(
                hours=get_settings().run_pending_hours,
            ),
        ).order_by(AgentRun.created_at).limit(16).with_for_update(skip_locked=True)
    ))
    for run in abandoned:
        await end(session, run, "failed", reason="run_expired")
    expired = list(
        await session.scalars(
            select(AgentRun)
            .options(undefer(AgentRun.payload))
            .where(
                AgentRun.executor_kind == "agent",
                AgentRun.status == "running",
                (AgentRun.lease_until.is_(None)) | (AgentRun.lease_until <= now),
            )
            .order_by(AgentRun.lease_until)
            .limit(max_running)
            .with_for_update(skip_locked=True)
        )
    )
    for run in expired:
        run.fencing_token += 1
        uncertain = (run.payload or {}).get("model_inflight")
        if uncertain or not _record_retry(run):
            reason = "model_interrupted" if uncertain else "lease_expired"
            await end(session, run, "failed", reason=reason)
            continue
        run.status = "interrupted"
        run.lease_owner = None
        run.lease_until = None
        run.error_code = "lease_expired"
        await _append(session, run, None, "run.interrupted", {"reason": "lease_expired"})
    if expired:
        await session.flush()

    owning_states = ("running", "waiting_confirmation")
    active = (await session.execute(
        select(AgentRun.session_id, AgentRun.status).where(
            AgentRun.executor_kind == "agent", AgentRun.status.in_(owning_states)
        )
    )).all()
    if sum(status == "running" for _, status in active) >= max_running:
        return None
    busy_sessions = {session_id for session_id, _ in active if session_id}
    if max_running_per_user is None:
        max_running_per_user = get_settings().agent_max_running_per_user
    max_running_per_user = max(1, max_running_per_user)

    older = aliased(AgentRun)
    has_predecessor = select(older.id).where(
        older.session_id == AgentRun.session_id,
        older.executor_kind == "agent",
        older.status.in_(ACTIVE_QUEUE),
        or_(
            older.created_at < AgentRun.created_at,
            and_(older.created_at == AgentRun.created_at, older.id < AgentRun.id),
        ),
    ).exists()
    waiting_for_dependency = select(AgentTask.id).where(
        AgentTask.run_id == AgentRun.id,
        AgentTask.status == "waiting",
    ).exists()
    running_run = aliased(AgentRun)
    user_running = (
        select(func.count())
        .select_from(running_run)
        .where(
            running_run.executor_kind == "agent",
            running_run.status == "running",
            running_run.user_id == AgentRun.user_id,
        )
        .correlate(AgentRun)
        .scalar_subquery()
    )
    query = (
        select(AgentRun)
        .options(undefer(AgentRun.payload))
        .where(
            AgentRun.executor_kind == "agent",
            AgentRun.status.in_(ACTIVE_QUEUE),
            ~has_predecessor,
            ~waiting_for_dependency,
            user_running < max_running_per_user,
        )
    )
    if busy_sessions:
        query = query.where(AgentRun.session_id.not_in(busy_sessions))
    run = await session.scalar(
        query.order_by(user_running, AgentRun.created_at, AgentRun.id)
        .limit(1)
        .with_for_update(skip_locked=True)
    )
    if run is None:
        return None
    if not run.session_id:
        raise AgentConflict("Agent run has no session")
    # Updating the session serializes claims from separate schedulers on both
    # PostgreSQL and SQLite; recheck ownership after obtaining the write lock.
    locked = await session.execute(
        update(AgentSession)
        .where(AgentSession.id == run.session_id, AgentSession.status == "active")
        .values(updated_at=AgentSession.updated_at)
    )
    if locked.rowcount != 1:
        raise AgentConflict("Session is not active")
    owner_exists = await session.scalar(
        select(AgentRun.id).where(
            AgentRun.session_id == run.session_id,
            AgentRun.executor_kind == "agent",
            AgentRun.status.in_(owning_states),
        ).limit(1)
    )
    if owner_exists:
        return None
    # Another SQLite scheduler may have changed the selected row while this
    # transaction was acquiring the session write lock.
    await session.refresh(run, ["status", "attempts", "payload", "fencing_token"])
    if run.status not in ACTIVE_QUEUE:
        return None
    payload = dict(run.payload or {})
    if payload.pop("user_input_pending", False):
        from app.runtime.agent.store import append_message, get_session

        record = await get_session(session, run.user_id, run.session_id)
        message = await append_message(
            session, record=record, role="user", content=str(payload.get("text", "")),
            run_id=run.id,
        )
        payload["input_message_seq"] = message.message_seq
    run.status = "running"
    run.fencing_token += 1
    run.attempts += 1
    run.lease_owner = owner
    run.lease_until = now + get_settings().agent_lease_seconds
    run.payload = payload
    await _append(
        session,
        run,
        None,
        "run.started",
        {"attempt": run.attempts, "session_id": run.session_id},
    )
    return AgentClaim(
        run_id=run.id,
        user_id=run.user_id,
        session_id=run.session_id,
        owner=owner,
        attempt=run.attempts,
        fencing_token=run.fencing_token,
        text=str(payload.get("text", "")),
        payload=dict(payload),
    )
