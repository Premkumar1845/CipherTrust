import ssl
from typing import AsyncGenerator

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

_db_url = make_url(settings.async_database_url)
_engine_kwargs: dict = {
    "echo": settings.DEBUG,
    "pool_pre_ping": True,
}
if (_db_url.host or "").endswith(".neon.tech"):
    # asyncpg takes an SSL context instead of libpq's DSN parameters.
    _db_url = _db_url.difference_update_query(["sslmode", "channel_binding"])
    _engine_kwargs.update(
        pool_size=2,
        max_overflow=2,
        pool_timeout=10,
        pool_recycle=240,
        pool_use_lifo=True,
        connect_args={"ssl": ssl.create_default_context(), "timeout": 15},
    )
elif _db_url.get_backend_name() != "sqlite":
    _engine_kwargs.update(
        {
            "pool_size": 5,
            "max_overflow": 5,
            "pool_timeout": 5,
            "connect_args": {"timeout": 5},
        }
    )

engine = create_async_engine(_db_url, **_engine_kwargs)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
