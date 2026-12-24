"""Reconstruct bounded conversation history for a claimed Agent run."""

from __future__ import annotations

from sqlalchemy import select

from app.models.run import AgentRun
from app.runtime.agent import context as agent_context
from app.runtime.agent import store
from app.runtime.store import DELETION, read_scope


async def load_history(factory, config, claim: store.AgentClaim) -> list[dict]:
    through_seq = claim.payload.get("input_message_seq")
    if not isinstance(through_seq, int):
        # Older queued turns did not record which history row was theirs.
        # Their durable input is the unambiguous prompt for recovery.
        return [{"role": "user", "content": claim.text}]
    async with factory() as session:
        epoch = await read_scope(session, claim.user_id, DELETION)
        identity = await store.get_session(session, claim.user_id, claim.session_id)
        state = identity.context_memory if identity else None
        memory = agent_context.memory_message(state, epoch=epoch)
        rows = await store.read_messages(
            session,
            user_id=claim.user_id,
            session_id=claim.session_id,
            limit=config.history_limit + 40,
            latest=True,
            through_seq=through_seq,
        )
        if epoch:
            sources = {row.run_id for row in rows if row.run_id}
            active_inputs = set(await session.scalars(select(AgentRun.id).where(
                AgentRun.id.in_(sources), AgentRun.user_id == claim.user_id,
                AgentRun.input_epoch == epoch,
            )))
            rows = [row for row in rows if row.run_id in active_inputs]
        messages = []
        for row in rows:
            if row.role not in ("user", "assistant"):
                continue
            text = row.content
            if memory and row.role == "user" and row.message_seq != through_seq:
                text = agent_context.current_constraints_only(text, state)
            if text.strip():
                messages.append({"role": row.role, "content": text})
        recent = messages[-config.history_limit:]
        excerpt = agent_context.extract_prior_user_context(
            messages[:-config.history_limit]
        )
        return [item for item in (memory, excerpt) if item] + recent
