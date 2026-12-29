from contextlib import contextmanager
from pathlib import Path

import psycopg
from pgvector.psycopg import register_vector
from psycopg.rows import dict_row

from app.config import BASE_DIR, settings


@contextmanager
def get_connection():
    """Yield a PostgreSQL connection with pgvector registered."""
    conn = psycopg.connect(settings.database_url, row_factory=dict_row)
    try:
        register_vector(conn)
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def apply_migrations() -> None:
    """Apply Alembic migrations up to head."""
    from alembic import command
    from alembic.config import Config

    alembic_cfg = Config(str(BASE_DIR / "alembic.ini"))
    command.upgrade(alembic_cfg, "head")


def verify_pgvector() -> dict:
    """Verify PostgreSQL connectivity and that pgvector is installed."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT extversion FROM pg_extension WHERE extname = 'vector';")
            row = cur.fetchone()
            if not row:
                raise RuntimeError("pgvector extension is not enabled in the database.")
            return {"status": "ok", "pgvector_version": row["extversion"]}
