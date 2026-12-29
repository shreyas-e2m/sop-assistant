"""Apply SQL migrations and verify the pgvector extension."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import apply_migrations, verify_pgvector


def main() -> None:
    print("Applying migrations...")
    apply_migrations()
    info = verify_pgvector()
    print(f"Database ready. pgvector version: {info['pgvector_version']}")


if __name__ == "__main__":
    main()
