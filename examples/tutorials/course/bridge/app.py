"""B1 + B4：把教学 Agent 包成最小 HTTP 服务，并提供 SSE 事件流。

只绑定 `127.0.0.1`；没有鉴权、限流、审批与持久 Worker，**不是生产服务**。
生产对应实现见 `backend/app/api/` 与 `backend/app/runtime/`。
"""
from __future__ import annotations

import json
import queue
import threading
from pathlib import Path
from typing import Any

from core import load_evidence, run_turn
from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field
from store import Store

HERE = Path(__file__).resolve().parent
INDEX = HERE / "static" / "index.html"


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    max_turns: int = Field(default=5, ge=1, le=10)


def _sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def create_app(store: Store | None = None) -> FastAPI:
    app = FastAPI(
        title="CareerLens 教学桥接",
        description="B1–B4：HTTP 问答、SQLite 会话恢复与 SSE。仅限本机学习使用。",
        version="1.0.0",
    )
    app.state.store = store or Store()

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "schema_version": "bridge/1",
            "evidence": len(load_evidence(app.state.store)),
        }

    @app.post("/api/sessions", status_code=201)
    def create_session() -> dict[str, str]:
        return {"id": app.state.store.create_session()}

    @app.get("/api/sessions")
    def list_sessions() -> list[dict[str, Any]]:
        return app.state.store.list_sessions()

    @app.get("/api/sessions/{session_id}")
    def read_session(session_id: str) -> dict[str, Any]:
        current: Store = app.state.store
        if not current.has_session(session_id):
            raise HTTPException(status_code=404, detail="未知会话")
        return {"id": session_id, "messages": current.messages(session_id)}

    @app.post("/api/sessions/{session_id}/ask")
    def ask(session_id: str, body: AskRequest) -> dict[str, Any]:
        try:
            return run_turn(
                app.state.store,
                session_id,
                body.question,
                max_turns=body.max_turns,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/api/sessions/{session_id}/stream")
    def stream(session_id: str, question: str, max_turns: int = 5) -> StreamingResponse:
        current: Store = app.state.store
        if not current.has_session(session_id):
            raise HTTPException(status_code=404, detail="未知会话")
        if not question.strip():
            raise HTTPException(status_code=400, detail="问题不能为空")
        if max_turns < 1 or max_turns > 10:
            raise HTTPException(status_code=400, detail="max_turns 必须在 1–10 之间")

        def generate():
            events: queue.Queue[dict[str, Any] | None] = queue.Queue()

            def work() -> None:
                try:
                    run_turn(
                        current,
                        session_id,
                        question,
                        max_turns=max_turns,
                        on_event=events.put,
                    )
                except Exception as exc:  # noqa: BLE001 - 错误要作为事件返回
                    events.put({"type": "error", "message": str(exc)})
                finally:
                    events.put(None)

            threading.Thread(target=work, daemon=True).start()
            yield _sse("open", {"session_id": session_id})
            while True:
                event = events.get()
                if event is None:
                    break
                yield _sse(event["type"], event)
            yield _sse("close", {"session_id": session_id})

        return StreamingResponse(
            generate(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    @app.get("/", response_class=HTMLResponse)
    def index() -> str:
        return INDEX.read_text(encoding="utf-8")

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    # 仅本机绑定：不要改成 0.0.0.0 后直接暴露到公网。
    uvicorn.run(app, host="127.0.0.1", port=8100)
