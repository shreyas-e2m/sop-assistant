import hashlib
from datetime import date
from pathlib import Path
from typing import Literal, Optional

from app.config import settings
from app.db import get_connection
from app.services.embeddings import embed_documents
from app.services.parser import parse_document


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _detect_file_type(filename: str) -> Literal["PDF", "Markdown"]:
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        return "PDF"
    if ext in {".md", ".markdown"}:
        return "Markdown"
    raise ValueError(
        f"Unsupported file extension '{ext}'. Only PDF (.pdf) and Markdown (.md) are supported."
    )


def _save_upload(filename: str, content: bytes, name: str, version: str) -> Path:
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in name).strip("_")
    safe_version = "".join(c if c.isalnum() or c in ".-_" else "_" for c in version).strip("_")
    ext = Path(filename).suffix.lower()
    target = settings.upload_dir / f"{safe_name}_v{safe_version}{ext}"
    target.write_bytes(content)
    return target


def ingest_document(
    *,
    filename: str,
    file_bytes: bytes,
    name: str,
    version: str,
    status: Literal["current", "superseded", "draft"] = "draft",
    effective_date: Optional[date] = None,
    approve: bool = False,
) -> dict:
    """
    Parse, chunk, embed, and store an SOP document version transactionally.
    - Prevents duplicate indexing if the same (name, version) and content hash already exist.
    - When status='current' or approve=True, marks previous 'current' versions of the same
      SOP name as 'superseded' inside the same database transaction.
    """
    file_type = _detect_file_type(filename)
    content_hash = _sha256_bytes(file_bytes)
    target_status: Literal["current", "superseded", "draft"] = (
        "current" if approve else status
    )

    # 1. Duplicate check before calling Gemini embeddings
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, status, content_hash
                FROM documents
                WHERE name = %s AND version = %s;
                """,
                (name, version),
            )
            existing = cur.fetchone()
            if existing and existing["content_hash"] == content_hash:
                cur.execute(
                    "SELECT COUNT(*) AS cnt FROM chunks WHERE document_id = %s;",
                    (existing["id"],),
                )
                cnt = cur.fetchone()["cnt"]
                return {
                    "document_id": existing["id"],
                    "name": name,
                    "version": version,
                    "status": existing["status"],
                    "file_type": file_type,
                    "chunks_stored": cnt,
                    "skipped_duplicate": True,
                    "superseded_document_id": None,
                    "message": "Document version already indexed with identical content; skipped duplicate indexing.",
                }

    # 2. Save original file and extract heading-based chunks
    saved_path = _save_upload(filename, file_bytes, name, version)
    chunks = parse_document(saved_path, file_type)
    if not chunks:
        raise ValueError("No text content could be extracted from the uploaded document.")

    # 3. Generate embeddings for all chunks
    texts_to_embed = [
        f"{name} (v{version}) - {c.section_heading}\n\n{c.content}" for c in chunks
    ]
    embeddings = embed_documents(texts_to_embed)

    # 4. Transactionally store document metadata, supersede old current version, and insert chunks
    superseded_id: Optional[int] = None
    with get_connection() as conn:
        with conn.cursor() as cur:
            if target_status == "current":
                cur.execute(
                    """
                    UPDATE documents
                    SET status = 'superseded', updated_at = NOW()
                    WHERE name = %s AND status = 'current' AND version <> %s
                    RETURNING id;
                    """,
                    (name, version),
                )
                prev = cur.fetchone()
                if prev:
                    superseded_id = prev["id"]

            if existing:
                # Re-index updated content for the same (name, version)
                doc_id = existing["id"]
                cur.execute(
                    """
                    UPDATE documents
                    SET status = %s,
                        file_type = %s,
                        file_path = %s,
                        content_hash = %s,
                        effective_date = %s,
                        uploaded_at = NOW(),
                        updated_at = NOW()
                    WHERE id = %s;
                    """,
                    (
                        target_status,
                        file_type,
                        str(saved_path),
                        content_hash,
                        effective_date,
                        doc_id,
                    ),
                )
                cur.execute("DELETE FROM chunks WHERE document_id = %s;", (doc_id,))
            else:
                cur.execute(
                    """
                    INSERT INTO documents
                        (name, version, status, file_type, file_path, content_hash, effective_date)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    RETURNING id;
                    """,
                    (
                        name,
                        version,
                        target_status,
                        file_type,
                        str(saved_path),
                        content_hash,
                        effective_date,
                    ),
                )
                doc_id = cur.fetchone()["id"]

            for chunk, vec in zip(chunks, embeddings):
                cur.execute(
                    """
                    INSERT INTO chunks
                        (document_id, section_heading, chunk_index, content, page_number, embedding)
                    VALUES (%s, %s, %s, %s, %s, %s);
                    """,
                    (
                        doc_id,
                        chunk.section_heading,
                        chunk.chunk_index,
                        chunk.content,
                        chunk.page_number,
                        vec,
                    ),
                )

    return {
        "document_id": doc_id,
        "name": name,
        "version": version,
        "status": target_status,
        "file_type": file_type,
        "chunks_stored": len(chunks),
        "skipped_duplicate": False,
        "superseded_document_id": superseded_id,
        "message": f"Successfully ingested {len(chunks)} chunks for '{name}' v{version}.",
    }
