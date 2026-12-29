"""Seed the database with the sample SOP Markdown documents."""
import re
import sys
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.services.ingestion import ingest_document

SAMPLE_DIR = BASE_DIR / "SOP_RAG_Sample_Documents"


def _extract_meta(text: str, filename: str) -> dict:
    title_match = re.search(r"^#\s+(.+)$", text, re.MULTILINE)
    version_match = re.search(r"\*\*Version:\*\*\s*([^\s]+)", text)
    status_match = re.search(r"\*\*Status:\*\*\s*(\w+)", text, re.IGNORECASE)
    date_match = re.search(r"\*\*Effective date:\*\*\s*(\d{4}-\d{2}-\d{2})", text)

    name = title_match.group(1).strip() if title_match else Path(filename).stem
    version = version_match.group(1).strip() if version_match else "1.0"
    raw_status = status_match.group(1).lower() if status_match else "current"
    status = raw_status if raw_status in {"current", "superseded", "draft"} else "current"
    effective_date = date.fromisoformat(date_match.group(1)) if date_match else None

    return {
        "name": name,
        "version": version,
        "status": status,
        "effective_date": effective_date,
    }


def main() -> None:
    if not SAMPLE_DIR.exists():
        raise FileNotFoundError(f"Sample directory not found: {SAMPLE_DIR}")

    md_files = sorted(
        f for f in SAMPLE_DIR.glob("*.md") if not f.name.startswith("README")
    )
    print(f"Found {len(md_files)} sample SOP documents.")

    for md_file in md_files:
        content_bytes = md_file.read_bytes()
        text = content_bytes.decode("utf-8")
        meta = _extract_meta(text, md_file.name)
        result = ingest_document(
            filename=md_file.name,
            file_bytes=content_bytes,
            name=meta["name"],
            version=meta["version"],
            status=meta["status"],
            effective_date=meta["effective_date"],
        )
        print(
            f"[{result['status'].upper()}] {result['name']} v{result['version']} -> "
            f"doc_id={result['document_id']}, chunks={result['chunks_stored']}, "
            f"skipped={result['skipped_duplicate']}"
        )


if __name__ == "__main__":
    main()
