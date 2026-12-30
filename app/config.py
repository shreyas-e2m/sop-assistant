import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql://postgres:postgres@localhost:5432/sop_assistant",
    )
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    embedding_model: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")
    embedding_dimension: int = int(os.getenv("GEMINI_EMBEDDING_DIMENSION", "768"))
    generation_model: str = os.getenv("GEMINI_GENERATION_MODEL", "gemini-2.5-flash")

    similarity_threshold: float = float(os.getenv("SIMILARITY_THRESHOLD", "0.55"))
    top_k: int = int(os.getenv("TOP_K", "5"))
    max_chunk_chars: int = int(os.getenv("MAX_CHUNK_CHARS", "1200"))
    chunk_overlap_chars: int = int(os.getenv("CHUNK_OVERLAP_CHARS", "150"))

    upload_dir: Path = BASE_DIR / os.getenv("UPLOAD_DIR", "uploads")
    max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "25"))

    # Security & CORS
    cors_origins: list[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if o.strip()
    ]
    admin_api_key: str = os.getenv("ADMIN_API_KEY", "")
    session_secret: str = os.getenv("SESSION_SECRET", "dev-insecure-change-me-in-production")
    session_max_age_seconds: int = int(os.getenv("SESSION_MAX_AGE_SECONDS", str(60 * 60 * 24 * 7)))
    cookie_secure: bool = os.getenv("COOKIE_SECURE", "false").lower() == "true"
    cookie_samesite: str = os.getenv("COOKIE_SAMESITE", "lax")


settings = Settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
