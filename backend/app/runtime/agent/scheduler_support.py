"""Scheduler support types and pure environment helpers (split from scheduler).

Kept separate so the scheduler module stays focused on lifecycle, slots and
settlement, while config, CLI process framing and launch-environment helpers
remain independently testable.
"""

from __future__ import annotations

import asyncio
import json
import signal
import time
import uuid
from collections import deque
from dataclasses import dataclass
from pathlib import Path

from app.core.config import get_settings
from app.runtime.agent import context as agent_context

PROTOCOL = 1
ALLOWED_EVENTS = {
    "message.delta",
    "message.completed",
    "tool.requested",
    "tool.completed",
    "approval.requested",
    "run.settled",
}


@dataclass
class SchedulerConfig:
    max_running: int = 2
    max_running_per_user: int = 2
    warm_target: int = 1
    warm_max: int = 2
    total_cap: int = 6
    warm_ttl: float = 600.0
    idle_bound_ttl: float = 300.0
    turn_timeout: float = 180.0
    bind_timeout: float = 30.0
    poll_seconds: float = 0.25
    history_limit: int = 20
    reuse_session_runtime: bool = False

    @classmethod
    def from_settings(cls) -> SchedulerConfig:
        settings = get_settings()
        return cls(
            max_running=settings.agent_max_running,
            max_running_per_user=settings.agent_max_running_per_user,
            warm_target=settings.agent_warm_target,
            warm_max=settings.agent_warm_max,
            total_cap=settings.agent_total_cap,
            warm_ttl=settings.agent_warm_ttl_seconds,
            idle_bound_ttl=settings.agent_idle_bound_seconds,
            turn_timeout=settings.agent_turn_timeout_seconds,
            bind_timeout=30.0,
            poll_seconds=settings.agent_scheduler_poll_seconds,
            reuse_session_runtime=settings.agent_reuse_session_runtime,
        )


class CliProcess:
    """One warm/bound CLI process with JSONL request/response handling."""

    def __init__(self, slot_id: str, process: asyncio.subprocess.Process, *, brokered=False):
        self.slot_id = slot_id
        self.process = process
        self.brokered = brokered
        self.pending: deque[dict] = deque()
        self.stderr_tail: deque[str] = deque(maxlen=20)
        self._stderr_task = asyncio.create_task(self._drain_stderr())
        self._send_lock = asyncio.Lock()

    async def _drain_stderr(self) -> None:
        assert self.process.stderr is not None
        while True:
            line = await self.process.stderr.readline()
            if not line:
                return
            self.stderr_tail.append(line.decode("utf-8", "replace").rstrip()[:500])

    async def send(self, frame: dict) -> None:
        assert self.process.stdin is not None
        async with self._send_lock:
            self.process.stdin.write((json.dumps(frame, ensure_ascii=False) + "\n").encode())
            await self.process.stdin.drain()

    async def read_frame(self, timeout: float) -> dict:
        assert self.process.stdout is not None
        line = await asyncio.wait_for(self.process.stdout.readline(), timeout=timeout)
        if not line:
            raise EOFError("CLI closed stdout")
        return json.loads(line.decode("utf-8", "strict"))

    async def request(self, method: str, params: dict, timeout: float) -> dict:
        request_id = f"s-{uuid.uuid4().hex[:10]}"
        await self.send(
            {"v": 1, "type": "request", "id": request_id, "method": method, "params": params}
        )
        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f"{method} timed out")
            frame = await self.read_frame(remaining)
            if frame.get("type") == "event":
                self.pending.append(frame)
                continue
            if frame.get("type") == "response" and frame.get("id") == request_id:
                if not frame.get("ok"):
                    error = frame.get("error") or {}
                    raise RuntimeError(error.get("code", "cli_error"))
                return frame.get("result") or {}

    async def next_event(self, timeout: float) -> dict:
        if self.pending:
            return self.pending.popleft()
        return await self.read_frame(timeout)

    async def stop(self) -> None:
        try:
            if self.process.stdin is not None:
                self.process.stdin.close()
            if self.process.returncode is None:
                self.process.terminate()
                try:
                    await asyncio.wait_for(self.process.wait(), timeout=3)
                except TimeoutError:
                    self.process.kill()
                    await self.process.wait()
        finally:
            self._stderr_task.cancel()
            await asyncio.gather(self._stderr_task, return_exceptions=True)


@dataclass
class DriveResult:
    outcome: str
    stop_reason: str | None = None
    error: str | None = None


def _agent_context_env(settings) -> dict[str, str]:
    """Relay the resolved byte budget; tolerate partial settings in older callers."""
    budget = agent_context.input_budget(settings)
    return {
        "AGENT_CONTEXT_INPUT_BUDGET_BYTES": str(budget["input_limit_bytes"]),
        "AGENT_CONTEXT_SYSTEM_RESERVE_BYTES": str(budget["system_reserve_bytes"]),
        "AGENT_CONTEXT_TOOLS_RESERVE_BYTES": str(budget["tools_reserve_bytes"]),
        "AGENT_CONTEXT_CITATIONS_RESERVE_BYTES": str(budget["citations_reserve_bytes"]),
        "AGENT_CONTEXT_OUTPUT_RESERVE_BYTES": str(budget["output_reserve_bytes"]),
        "AGENT_CONTEXT_SERIALIZATION_OVERHEAD_BYTES": str(
            budget["serialization_overhead_bytes"]
        ),
    }


def _agent_env(settings) -> dict[str, str]:
    """Pure shared environment for both CLI launch paths (W10 evidence-based split)."""
    return {
        "PYTHONUNBUFFERED": "1",
        "PYTHONUTF8": "1",
        "AGENT_MAX_TURNS": str(settings.agent_max_turns),
        "AI_MAX_PROMPT_CHARS": str(settings.ai_max_prompt_chars),
        **_agent_context_env(settings),
    }


def _cli_env() -> dict:
    import os

    required = {"SYSTEMROOT", "WINDIR", "PATH", "TEMP", "TMP", "TMPDIR", "PYTHONPATH"}
    env = {name: value for name, value in os.environ.items() if name.upper() in required}
    env.update(_agent_env(get_settings()))
    return env


def _sandbox_cli_env(settings) -> dict:
    """Environment for the sandboxed CLI: nothing secret, only what it needs.

    The scheduler relays gateway traffic over the inherited JSONL pipes. The
    runtime receives neither an HTTP capability nor provider credentials.
    """

    runtime = Path(str(getattr(settings, "agent_sandbox_runtime", "") or ""))
    import os

    # The staged runtime is not a venv; dependencies come from the copied
    # site-packages, so both entries must be on PYTHONPATH.
    return {
        "PYTHONPATH": os.pathsep.join([str(runtime / "backend"), str(_sandbox_site(runtime))]),
        **_agent_env(settings),
    }


def _sandbox_site(runtime: Path) -> Path:
    installed = runtime / "python" / "Lib" / "site-packages"
    return installed if installed.is_dir() else runtime / "site-packages"


def _now():
    from datetime import UTC, datetime

    return datetime.now(UTC)


async def run_until_signal(scheduler) -> None:
    """Run a scheduler until SIGINT/SIGTERM, then shut it down cleanly."""

    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop.set)
        except NotImplementedError:  # Windows
            pass
    runner = asyncio.create_task(scheduler.run_forever())
    stopper = asyncio.create_task(stop.wait())
    await asyncio.wait({runner, stopper}, return_when=asyncio.FIRST_COMPLETED)
    await scheduler.shutdown()
    runner.cancel()
    await asyncio.gather(runner, stopper, return_exceptions=True)
