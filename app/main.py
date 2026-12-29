from datetime import date
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import get_connection, verify_pgvector
from app.schemas import (
    ApproveResponse,
    AskRequest,
    AskResponse,
    ChunkDetail,
    DocumentDetail,
    DocumentSummary,
    FeedbackRequest,
    FeedbackResponse,
    IngestResponse,
)
from app.services.embeddings import embed_documents
from app.services.generation import generate_answer
from app.services.ingestion import ingest_document
from app.services.parser import parse_document
from app.services.retrieval import retrieve_relevant_chunks

app = FastAPI(
    title="SOP Assistant RAG API",
    description="Database, embeddings, and semantic retrieval API for internal SOP documents.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_admin(
    x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
    authorization: Optional[str] = Header(default=None),
) -> None:
    """Enforce admin API key when ADMIN_API_KEY is configured."""
    if not settings.admin_api_key:
        return
    token = x_admin_key
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if token != settings.admin_api_key:
        raise HTTPException(status_code=401, detail="Invalid or missing admin credentials.")


@app.get("/health")
def health_check():
    """Verify API and PostgreSQL/pgvector connectivity."""
    try:
        db_status = verify_pgvector()
        return {"api": "ok", "database": db_status}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/api/ingest", response_model=IngestResponse, dependencies=[Depends(require_admin)])
async def api_ingest(
    file: UploadFile = File(...),
    name: str = Form(..., description="SOP name, e.g. 'Client Onboarding SOP'"),
    version: str = Form(..., description="SOP version, e.g. '2.0'"),
    status: Literal["current", "superseded", "draft"] = Form("draft"),
    effective_date: Optional[date] = Form(None),
    approve: bool = Form(
        False,
        description="If true, marks this version as current and previous current version as superseded.",
    ),
):
    """Upload, extract, chunk, embed, and store an SOP document (PDF or Markdown)."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Uploaded file must have a filename.")

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(file_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_mb} MB.",
        )

    try:
        result = ingest_document(
            filename=file.filename,
            file_bytes=file_bytes,
            name=name.strip(),
            version=version.strip(),
            status=status,
            effective_date=effective_date,
            approve=approve,
        )
        return IngestResponse(**result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {exc}")


@app.post("/api/ask", response_model=AskResponse)
def api_ask(payload: AskRequest):
    """Embed the question, retrieve relevant current SOP chunks, and generate a cited answer."""
    try:
        chunks = retrieve_relevant_chunks(payload.question)
        answer, refused, citations, chunk_ids = generate_answer(
            payload.question, chunks
        )

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO questions (question, answer)
                    VALUES (%s, %s)
                    RETURNING id;
                    """,
                    (payload.question, answer),
                )
                question_id = cur.fetchone()["id"]

        return AskResponse(
            question_id=question_id,
            question=payload.question,
            answer=answer,
            refused=refused,
            citations=citations,
            chunk_ids=chunk_ids,
            retrieved_chunks=chunks,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Question answering failed: {exc}")


@app.post("/api/feedback", response_model=FeedbackResponse)
def api_feedback(payload: FeedbackRequest):
    """Store thumbs-up (1) or thumbs-down (-1) feedback for a stored answer."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id FROM questions WHERE id = %s;",
                    (payload.question_id,),
                )
                if not cur.fetchone():
                    raise HTTPException(
                        status_code=404,
                        detail=f"Question ID {payload.question_id} not found.",
                    )

                cur.execute(
                    """
                    INSERT INTO feedback (question_id, rating)
                    VALUES (%s, %s)
                    RETURNING id, question_id, rating, created_at;
                    """,
                    (payload.question_id, payload.rating),
                )
                row = cur.fetchone()

        return FeedbackResponse(**row)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to store feedback: {exc}")


@app.get("/api/documents", response_model=list[DocumentSummary])
def api_list_documents():
    """List all uploaded SOP document versions with their chunk counts."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        d.id,
                        d.name,
                        d.version,
                        d.status,
                        d.file_type,
                        d.uploaded_at,
                        d.effective_date,
                        d.created_at,
                        d.updated_at,
                        COUNT(c.id)::int AS chunks_count
                    FROM documents d
                    LEFT JOIN chunks c ON c.document_id = d.id
                    GROUP BY d.id
                    ORDER BY d.uploaded_at DESC, d.id DESC;
                    """
                )
                rows = cur.fetchall()
        return [DocumentSummary(**row) for row in rows]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to list documents: {exc}")


@app.get("/api/documents/{document_id}", response_model=DocumentDetail)
def api_get_document(document_id: int):
    """Get a single SOP document version and all of its indexed chunks."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        d.id,
                        d.name,
                        d.version,
                        d.status,
                        d.file_type,
                        d.uploaded_at,
                        d.effective_date,
                        d.created_at,
                        d.updated_at,
                        COUNT(c.id)::int AS chunks_count
                    FROM documents d
                    LEFT JOIN chunks c ON c.document_id = d.id
                    WHERE d.id = %s
                    GROUP BY d.id;
                    """,
                    (document_id,),
                )
                doc = cur.fetchone()
                if not doc:
                    raise HTTPException(status_code=404, detail=f"Document {document_id} not found.")

                cur.execute(
                    """
                    SELECT id, section_heading, chunk_index, content, page_number
                    FROM chunks
                    WHERE document_id = %s
                    ORDER BY chunk_index ASC;
                    """,
                    (document_id,),
                )
                chunk_rows = cur.fetchall()

        return DocumentDetail(
            **doc,
            chunks=[ChunkDetail(**c) for c in chunk_rows],
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to fetch document: {exc}")


@app.post(
    "/api/documents/{document_id}/approve",
    response_model=ApproveResponse,
    dependencies=[Depends(require_admin)],
)
def api_approve_document(document_id: int):
    """Atomically supersede any previous current version and mark this version as current."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, name, version, status FROM documents WHERE id = %s;",
                    (document_id,),
                )
                doc = cur.fetchone()
                if not doc:
                    raise HTTPException(status_code=404, detail=f"Document {document_id} not found.")

                cur.execute(
                    """
                    UPDATE documents
                    SET status = 'superseded', updated_at = NOW()
                    WHERE name = %s AND status = 'current' AND id <> %s
                    RETURNING id;
                    """,
                    (doc["name"], document_id),
                )
                prev = cur.fetchone()
                superseded_id = prev["id"] if prev else None

                cur.execute(
                    """
                    UPDATE documents
                    SET status = 'current', updated_at = NOW()
                    WHERE id = %s
                    RETURNING id, name, version, status;
                    """,
                    (document_id,),
                )
                updated = cur.fetchone()

        return ApproveResponse(
            document_id=updated["id"],
            name=updated["name"],
            version=updated["version"],
            status=updated["status"],
            superseded_document_id=superseded_id,
            message=f"Approved {updated['name']} v{updated['version']} as current.",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to approve document: {exc}")


@app.post(
    "/api/documents/{document_id}/reindex",
    response_model=IngestResponse,
    dependencies=[Depends(require_admin)],
)
def api_reindex_document(document_id: int):
    """Re-parse and re-embed an existing SOP document from its stored file."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, name, version, status, file_type FROM documents WHERE id = %s;",
                    (document_id,),
                )
                doc = cur.fetchone()
                if not doc:
                    raise HTTPException(status_code=404, detail=f"Document {document_id} not found.")

        safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in doc["name"]).strip("_")
        safe_version = "".join(c if c.isalnum() or c in ".-_" else "_" for c in doc["version"]).strip("_")
        ext = ".pdf" if doc["file_type"] == "PDF" else ".md"
        file_path = settings.upload_dir / f"{safe_name}_v{safe_version}{ext}"
        if not file_path.exists():
            raise HTTPException(
                status_code=404,
                detail=f"Original file not found on disk at {file_path.name}. Please re-upload.",
            )

        chunks = parse_document(file_path, doc["file_type"])
        if not chunks:
            raise HTTPException(status_code=400, detail="No text content could be extracted.")

        texts_to_embed = [
            f"{doc['name']} (v{doc['version']}) - {c.section_heading}\n\n{c.content}"
            for c in chunks
        ]
        embeddings = embed_documents(texts_to_embed)

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM chunks WHERE document_id = %s;", (document_id,))
                for idx, (chunk, emb) in enumerate(zip(chunks, embeddings)):
                    cur.execute(
                        """
                        INSERT INTO chunks (
                            document_id, section_heading, chunk_index, content, page_number, embedding
                        )
                        VALUES (%s, %s, %s, %s, %s, %s);
                        """,
                        (
                            document_id,
                            chunk.section_heading,
                            idx,
                            chunk.content,
                            chunk.page_number,
                            emb,
                        ),
                    )
                cur.execute(
                    "UPDATE documents SET updated_at = NOW() WHERE id = %s;",
                    (document_id,),
                )

        return IngestResponse(
            document_id=doc["id"],
            name=doc["name"],
            version=doc["version"],
            status=doc["status"],
            file_type=doc["file_type"],
            chunks_stored=len(chunks),
            skipped_duplicate=False,
            superseded_document_id=None,
            message=f"Re-indexed {doc['name']} v{doc['version']} ({len(chunks)} chunks).",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Re-index failed: {exc}")
