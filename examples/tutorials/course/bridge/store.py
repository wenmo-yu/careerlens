"""B2：独立教学库（SQLite）。只存桥接应用的会话、消息与证据，不接触生产库。

设计要点：
- 默认路径在 `bridge/.data/bridge.db`，可用 `BRIDGE_DB` 覆盖；测试用临时目录。
- 每条消息有单调 `seq`，恢复会话时按 `seq` 重放，顺序不依赖 UUID 或时间。
- 工具结果是 dict，落库前序列化为 JSON；读取时还原为 dict，保持 Agent 记忆形状不变。
"""
from __future__ import annotations

import json
import os
import sqlite3
import uuid
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

SCHEMA_VERSION = "1"
DEFAULT_DB = Path(__file__).resolve().parent / ".data" / "bridge.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  title TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  role TEXT NOT NULL,
  content TEXT,
  name TEXT,
  tool_calls TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (session_id, seq)
);
CREATE TABLE IF NOT EXISTS evidence (
  evidence_id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  source_name TEXT,
  added_at TEXT NOT NULL
);
"""


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def _encode_content(role: str, content: Any) -> str | None:
    if content is None:
        return None
    if role == "tool" and not isinstance(content, str):
        return json.dumps(content, ensure_ascii=False)
    return str(content)


def _decode_row(row: sqlite3.Row) -> dict[str, Any]:
    item: dict[str, Any] = {"role": row["role"]}
    content = row["content"]
    if content is not None:
        if row["role"] == "tool":
            try:
                item["content"] = json.loads(content)
            except json.JSONDecodeError:
                item["content"] = content
        else:
            item["content"] = content
    if row["name"]:
        item["name"] = row["name"]
    if row["tool_calls"]:
        item["tool_calls"] = json.loads(row["tool_calls"])
    return item


class Store:
    """一个极小的 SQLite 仓储；每次操作单独连接，避免多线程共享连接。"""

    def __init__(self, path: str | Path | None = None) -> None:
        self.path = Path(path or os.environ.get("BRIDGE_DB") or DEFAULT_DB)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._ensure()

    @contextmanager
    def _tx(self) -> Iterator[sqlite3.Connection]:
        """提交并关闭连接；Windows 上不关闭会锁住临时库文件。"""
        conn = sqlite3.connect(self.path, timeout=5)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _ensure(self) -> None:
        with self._tx() as conn:
            conn.executescript(SCHEMA)
            conn.execute(
                "INSERT INTO meta(key, value) VALUES('schema_version', ?) "
                "ON CONFLICT(key) DO NOTHING",
                (SCHEMA_VERSION,),
            )

    # ---------------------------------------------------------------- sessions
    def create_session(self, title: str | None = None) -> str:
        session_id = uuid.uuid4().hex[:12]
        with self._tx() as conn:
            conn.execute(
                "INSERT INTO sessions(id, title, created_at) VALUES(?, ?, ?)",
                (session_id, title, _now()),
            )
        return session_id

    def has_session(self, session_id: str) -> bool:
        with self._tx() as conn:
            row = conn.execute("SELECT 1 FROM sessions WHERE id = ?", (session_id,)).fetchone()
        return row is not None

    def list_sessions(self) -> list[dict[str, Any]]:
        with self._tx() as conn:
            rows = conn.execute(
                "SELECT id, title, created_at FROM sessions ORDER BY created_at DESC, id DESC"
            ).fetchall()
        return [dict(row) for row in rows]

    # ---------------------------------------------------------------- messages
    def messages(self, session_id: str) -> list[dict[str, Any]]:
        with self._tx() as conn:
            rows = conn.execute(
                "SELECT role, content, name, tool_calls FROM messages "
                "WHERE session_id = ? ORDER BY seq ASC",
                (session_id,),
            ).fetchall()
        return [_decode_row(row) for row in rows]

    def append_messages(self, session_id: str, messages: Iterable[dict[str, Any]]) -> int:
        """追加消息；seq 在事务内自增。返回写入条数。"""
        items = list(messages)
        if not items:
            return 0
        with self._tx() as conn:
            found = conn.execute("SELECT 1 FROM sessions WHERE id = ?", (session_id,)).fetchone()
            if found is None:
                raise KeyError(f"未知会话：{session_id}")
            row = conn.execute(
                "SELECT COALESCE(MAX(seq), 0) AS seq FROM messages WHERE session_id = ?",
                (session_id,),
            ).fetchone()
            seq = int(row["seq"])
            for item in items:
                seq += 1
                conn.execute(
                    "INSERT INTO messages(session_id, seq, role, content, name, tool_calls, "
                    "created_at) VALUES(?, ?, ?, ?, ?, ?, ?)",
                    (
                        session_id,
                        seq,
                        item.get("role", ""),
                        _encode_content(item.get("role", ""), item.get("content")),
                        item.get("name"),
                        json.dumps(item.get("tool_calls"), ensure_ascii=False)
                        if item.get("tool_calls")
                        else None,
                        _now(),
                    ),
                )
        return len(items)

    # ---------------------------------------------------------------- evidence
    def seed_evidence(self, items: Iterable[dict[str, Any]]) -> int:
        """写入夹具证据；按 evidence_id 幂等，重复启动不会重复。"""
        written = 0
        with self._tx() as conn:
            for item in items:
                evidence_id = str(item.get("evidence_id") or "").strip()
                content = str(item.get("content") or "").strip()
                if not evidence_id or not content:
                    continue
                cursor = conn.execute(
                    "INSERT INTO evidence(evidence_id, content, source_name, added_at) "
                    "VALUES(?, ?, ?, ?) ON CONFLICT(evidence_id) DO NOTHING",
                    (evidence_id, content, item.get("source_name"), _now()),
                )
                written += cursor.rowcount
        return written

    def evidence(self) -> list[dict[str, Any]]:
        with self._tx() as conn:
            rows = conn.execute(
                "SELECT evidence_id, content, source_name FROM evidence ORDER BY evidence_id"
            ).fetchall()
        return [dict(row) for row in rows]
