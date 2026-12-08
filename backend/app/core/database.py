from collections.abc import AsyncIterator

from sqlalchemy import event, make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def build_engine(database_url: str | None = None) -> AsyncEngine:
    url = make_url(database_url or get_settings().database_url)
    sqlite_file = (
        url.get_backend_name() == "sqlite" and url.database not in (None, "", ":memory:")
        and url.query.get("mode") not in ("memory", "ro")
        and url.query.get("immutable") != "1"
    )
    result = create_async_engine(
        url, pool_pre_ping=True, connect_args={"timeout": 15} if sqlite_file else {},
    )
    if sqlite_file:
        # The API, Worker and scheduler may use separate processes. WAL lets
        # readers keep a consistent snapshot while a job commits its result.
        @event.listens_for(result.sync_engine, "connect")
        def use_write_ahead_log(connection, _record) -> None:
            cursor = connection.cursor()
            try:
                cursor.execute("PRAGMA journal_mode")
                if cursor.fetchone()[0].lower() != "wal":
                    cursor.execute("PRAGMA journal_mode = WAL")
            finally:
                cursor.close()
    return result


engine = build_engine()
SessionFactory = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionFactory() as session:
        yield session


async def create_schema(target_engine: AsyncEngine | None = None) -> None:
    selected_engine = target_engine or engine
    async with selected_engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

