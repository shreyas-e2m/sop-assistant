import json
import logging
import time
from datetime import date
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import get_connection, verify_pgvector
from app.logging_config import setup_logging
from app.schemas import (
    ApproveResponse,
    AskRequest,
    AskResponse,
    ChunkDetail,
    ConversationCreateRequest,
    ConversationDetail,
    ConversationRenameRequest,
    ConversationSummary,
    DeleteDocumentResponse,
    DocumentDetail,
    DocumentSummary,
    FeedbackRequest,
    FeedbackResponse,
    IngestResponse,
    LoginRequest,
    MessageOut,
    UserOut,
)
from app.services.auth import (
    clear_session_cookie,
    create_session_token,
    get_current_user_optional,
    require_admin,
    require_authenticated_user,
    set_session_cookie,
    verify_password,
)
from app.services.embeddings import embed_documents
from app.services.generation import check_ambiguous_question, contextualize_question, generate_answer
from app.services.ingestion import ingest_document
from app.services.parser import parse_document
from app.services.retrieval import retrieve_relevant_chunks

setup_logging()
logger = logging.getLogger(__name__)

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


@app.post("/api/auth/login", response_model=UserOut)
def api_login(payload: LoginRequest, response: Response):
    """Authenticate user with email and password, setting an HTTP-only session cookie."""
    email = payload.email.strip().lower()
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, email, name, password_hash, role, is_active
                FROM users
                WHERE email = %s;
                """,
                (email,),
            )
            user = cur.fetchone()

    if not user or not user["is_active"] or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_session_token(user["id"], user["role"])
    set_session_cookie(response, token)
    return UserOut(id=user["id"], email=user["email"], name=user["name"], role=user["role"])


@app.post("/api/auth/logout")
def api_logout(response: Response):
    """Clear the session cookie."""
    clear_session_cookie(response)
    return {"message": "Logged out."}


@app.get("/api/auth/me", response_model=UserOut)
def api_me(user: dict = Depends(require_authenticated_user)):
    """Return the currently authenticated user."""
    return UserOut(**user)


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


def _generate_title(question: str) -> str:
    cleaned = " ".join(question.strip().split())
    if len(cleaned) <= 60:
        return cleaned
    return cleaned[:57].rstrip() + "..."


@app.post("/api/ask", response_model=AskResponse)
def api_ask(payload: AskRequest, user: dict = Depends(require_authenticated_user)):
    """Embed the question, retrieve relevant current SOP chunks, and generate a cited answer."""
    req_start = time.perf_counter()
    logger.info(
        "=== /api/ask START | user_id=%s | conversation_id=%s | question=%r ===",
        user["id"],
        payload.conversation_id,
        payload.question,
    )
    try:
        history: list[dict[str, str]] = []
        if payload.conversation_id is not None:
            with get_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        SELECT role, content
                        FROM messages
                        WHERE conversation_id = %s
                        ORDER BY id DESC
                        LIMIT 6;
                        """,
                        (payload.conversation_id,),
                    )
                    rows = cur.fetchall()
                    history = [
                        {"role": r["role"], "content": r["content"]}
                        for r in reversed(rows)
                    ]

        clarification = check_ambiguous_question(payload.question, history)
        if clarification is not None:
            chunks = []
            answer = clarification
            refused = False
            citations = []
            chunk_ids = []
            response_type = "clarification"
        else:
            retrieval_query = contextualize_question(payload.question, history)
            chunks = retrieve_relevant_chunks(retrieval_query)
            answer, refused, citations, chunk_ids = generate_answer(
                payload.question, chunks, history=history
            )
            response_type = "insufficient_info" if refused else "answer"
        elapsed_ms = (time.perf_counter() - req_start) * 1000
        logger.info(
            "=== /api/ask END | elapsed=%.1fms | retrieved=%d | refused=%s | citations=%d | chunk_ids=%s ===",
            elapsed_ms,
            len(chunks),
            refused,
            len(citations),
            chunk_ids,
        )

        citations_dicts = [
            c.model_dump() if hasattr(c, "model_dump") else dict(c)
            for c in citations
        ]

        with get_connection() as conn:
            with conn.cursor() as cur:
                conv_id = payload.conversation_id
                conv_title: Optional[str] = None

                if conv_id is not None:
                    cur.execute(
                        "SELECT id, title FROM conversations WHERE id = %s AND user_id = %s;",
                        (conv_id, user["id"]),
                    )
                    conv = cur.fetchone()
                    if not conv:
                        raise HTTPException(status_code=404, detail="Conversation not found.")
                    conv_title = conv["title"]
                    if conv_title == "New Chat":
                        conv_title = _generate_title(payload.question)
                        cur.execute(
                            "UPDATE conversations SET title = %s, updated_at = NOW() WHERE id = %s;",
                            (conv_title, conv_id),
                        )
                    else:
                        cur.execute(
                            "UPDATE conversations SET updated_at = NOW() WHERE id = %s;",
                            (conv_id,),
                        )
                else:
                    conv_title = _generate_title(payload.question)
                    cur.execute(
                        """
                        INSERT INTO conversations (user_id, title)
                        VALUES (%s, %s)
                        RETURNING id;
                        """,
                        (user["id"], conv_title),
                    )
                    conv_id = cur.fetchone()["id"]

                cur.execute(
                    """
                    INSERT INTO questions (question, answer)
                    VALUES (%s, %s)
                    RETURNING id;
                    """,
                    (payload.question, answer),
                )
                question_id = cur.fetchone()["id"]

                cur.execute(
                    """
                    INSERT INTO messages (conversation_id, role, content)
                    VALUES (%s, 'user', %s);
                    """,
                    (conv_id, payload.question),
                )
                cur.execute(
                    """
                    INSERT INTO messages (conversation_id, role, content, citations_json, refused, question_id)
                    VALUES (%s, 'assistant', %s, %s::jsonb, %s, %s);
                    """,
                    (conv_id, answer, json.dumps(citations_dicts), refused, question_id),
                )

        return AskResponse(
            question_id=question_id,
            question=payload.question,
            answer=answer,
            refused=refused,
            response_type=response_type,
            citations=citations,
            chunk_ids=chunk_ids,
            retrieved_chunks=chunks,
            conversation_id=conv_id,
            conversation_title=conv_title,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Question answering failed: {exc}")


@app.post("/api/feedback", response_model=FeedbackResponse, dependencies=[Depends(require_authenticated_user)])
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


@app.get("/api/documents", response_model=list[DocumentSummary], dependencies=[Depends(require_admin)])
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


@app.get("/api/documents/{document_id}", response_model=DocumentDetail, dependencies=[Depends(require_admin)])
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


@app.delete(
    "/api/documents/{document_id}",
    response_model=DeleteDocumentResponse,
    dependencies=[Depends(require_admin)],
)
def api_delete_document(document_id: int):
    """Delete a single SOP document version, its chunks/embeddings, and unreferenced file."""
    try:
        file_path_str: Optional[str] = None
        file_deleted = False

        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, name, version, file_path FROM documents WHERE id = %s;",
                    (document_id,),
                )
                doc = cur.fetchone()
                if not doc:
                    raise HTTPException(status_code=404, detail=f"Document {document_id} not found.")

                file_path_str = doc["file_path"]
                cur.execute("SELECT COUNT(*)::int AS cnt FROM chunks WHERE document_id = %s;", (document_id,))
                deleted_chunks = cur.fetchone()["cnt"]

                cur.execute("DELETE FROM documents WHERE id = %s;", (document_id,))

                cur.execute(
                    "SELECT COUNT(*)::int AS cnt FROM documents WHERE file_path = %s;",
                    (file_path_str,),
                )
                remaining_refs = cur.fetchone()["cnt"]

        if remaining_refs == 0 and file_path_str:
            candidate = Path(file_path_str)
            if not candidate.is_absolute():
                candidate = settings.upload_dir / candidate
            if candidate.exists() and candidate.is_file():
                candidate.unlink()
                file_deleted = True

        return DeleteDocumentResponse(
            document_id=doc["id"],
            name=doc["name"],
            version=doc["version"],
            deleted_chunks=deleted_chunks,
            file_deleted=file_deleted,
            message=f"Deleted {doc['name']} v{doc['version']} ({deleted_chunks} chunks).",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to delete document: {exc}")


@app.get("/api/conversations", response_model=list[ConversationSummary])
def api_list_conversations(user: dict = Depends(require_authenticated_user)):
    """List conversations belonging to the authenticated user, sorted by most recently updated."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, title, created_at, updated_at
                FROM conversations
                WHERE user_id = %s
                ORDER BY updated_at DESC, id DESC;
                """,
                (user["id"],),
            )
            rows = cur.fetchall()
    return [ConversationSummary(**row) for row in rows]


@app.post("/api/conversations", response_model=ConversationSummary)
def api_create_conversation(
    payload: ConversationCreateRequest,
    user: dict = Depends(require_authenticated_user),
):
    """Create a new conversation for the authenticated user."""
    title = (payload.title or "New Chat").strip() or "New Chat"
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO conversations (user_id, title)
                VALUES (%s, %s)
                RETURNING id, title, created_at, updated_at;
                """,
                (user["id"], title),
            )
            row = cur.fetchone()
    return ConversationSummary(**row)


@app.get("/api/conversations/{conversation_id}", response_model=ConversationDetail)
def api_get_conversation(
    conversation_id: int,
    user: dict = Depends(require_authenticated_user),
):
    """Get a conversation and its messages for the authenticated user."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, title, created_at, updated_at
                FROM conversations
                WHERE id = %s AND user_id = %s;
                """,
                (conversation_id, user["id"]),
            )
            conv = cur.fetchone()
            if not conv:
                raise HTTPException(status_code=404, detail="Conversation not found.")

            cur.execute(
                """
                SELECT id, conversation_id, role, content, citations_json, refused, question_id, created_at
                FROM messages
                WHERE conversation_id = %s
                ORDER BY created_at ASC, id ASC;
                """,
                (conversation_id,),
            )
            msg_rows = cur.fetchall()

            missing_chunk_ids: set[int] = set()
            for m in msg_rows:
                for c in m["citations_json"] or []:
                    if not c.get("passage") and c.get("chunk_id"):
                        missing_chunk_ids.add(int(c["chunk_id"]))

            chunk_passage_map: dict[int, str] = {}
            if missing_chunk_ids:
                cur.execute(
                    "SELECT id, content FROM chunks WHERE id = ANY(%s);",
                    (list(missing_chunk_ids),),
                )
                chunk_passage_map = {
                    row["id"]: row["content"] for row in cur.fetchall()
                }

    def _hydrate_citations(raw_citations: list[dict] | None) -> list[dict]:
        hydrated = []
        for c in raw_citations or []:
            item = dict(c)
            if not item.get("passage") and item.get("chunk_id"):
                item["passage"] = chunk_passage_map.get(int(item["chunk_id"]), "")
            hydrated.append(item)
        return hydrated

    messages = [
        MessageOut(
            id=m["id"],
            conversation_id=m["conversation_id"],
            role=m["role"],
            content=m["content"],
            citations=[] if (m["role"] == "assistant" and not m["refused"] and not (m["citations_json"] or [])) else _hydrate_citations(m["citations_json"]),
            refused=m["refused"],
            response_type=(
                "insufficient_info"
                if m["refused"]
                else (
                    "clarification"
                    if (m["role"] == "assistant" and not (m["citations_json"] or []))
                    else "answer"
                )
            ),
            question_id=m["question_id"],
            created_at=m["created_at"],
        )
        for m in msg_rows
    ]
    return ConversationDetail(**conv, messages=messages)


@app.patch("/api/conversations/{conversation_id}", response_model=ConversationSummary)
def api_rename_conversation(
    conversation_id: int,
    payload: ConversationRenameRequest,
    user: dict = Depends(require_authenticated_user),
):
    """Rename a conversation owned by the authenticated user."""
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Title cannot be empty.")
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE conversations
                SET title = %s, updated_at = NOW()
                WHERE id = %s AND user_id = %s
                RETURNING id, title, created_at, updated_at;
                """,
                (title, conversation_id, user["id"]),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Conversation not found.")
    return ConversationSummary(**row)


@app.delete("/api/conversations/{conversation_id}")
def api_delete_conversation(
    conversation_id: int,
    user: dict = Depends(require_authenticated_user),
):
    """Delete a conversation owned by the authenticated user."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                DELETE FROM conversations
                WHERE id = %s AND user_id = %s
                RETURNING id;
                """,
                (conversation_id, user["id"]),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "conversation_id": conversation_id}
