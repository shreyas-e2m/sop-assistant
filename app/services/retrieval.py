import logging
import time

from app.config import settings
from app.db import get_connection
from app.schemas import RetrievedChunk
from app.services.embeddings import embed_query

logger = logging.getLogger(__name__)


def retrieve_relevant_chunks(
    question: str,
    top_k: int | None = None,
    similarity_threshold: float | None = None,
) -> list[RetrievedChunk]:
    """
    Embed the employee question and retrieve the top-K most similar chunks
    strictly from SOP documents with status = 'current'.
    """
    k = top_k if top_k is not None else settings.top_k
    threshold = (
        similarity_threshold
        if similarity_threshold is not None
        else settings.similarity_threshold
    )

    logger.info(
        "[RETRIEVAL] Starting retrieval | top_k=%d | similarity_threshold=%.4f | question=%r",
        k,
        threshold,
        question,
    )

    embed_start = time.perf_counter()
    query_embedding = embed_query(question)
    embed_ms = (time.perf_counter() - embed_start) * 1000
    logger.info(
        "[RETRIEVAL] Embedded question | model=%s | dim=%d | elapsed=%.1fms",
        settings.embedding_model,
        len(query_embedding),
        embed_ms,
    )

    db_start = time.perf_counter()
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    c.id AS chunk_id,
                    c.document_id,
                    d.name AS sop_name,
                    d.version,
                    c.section_heading,
                    c.page_number,
                    c.content,
                    1 - (c.embedding <=> %s::vector) AS similarity
                FROM chunks c
                INNER JOIN documents d ON d.id = c.document_id
                WHERE d.status = 'current'
                  AND (1 - (c.embedding <=> %s::vector)) >= %s
                ORDER BY c.embedding <=> %s::vector ASC
                LIMIT %s;
                """,
                (query_embedding, query_embedding, threshold, query_embedding, k),
            )
            rows = cur.fetchall()
    db_ms = (time.perf_counter() - db_start) * 1000

    chunks = [
        RetrievedChunk(
            chunk_id=row["chunk_id"],
            document_id=row["document_id"],
            sop_name=row["sop_name"],
            version=row["version"],
            section_heading=row["section_heading"],
            page_number=row["page_number"],
            similarity=round(float(row["similarity"]), 4),
            content=row["content"],
        )
        for row in rows
    ]

    if not chunks:
        logger.warning(
            "[RETRIEVAL] No chunks matched (status='current' AND similarity >= %.4f) | db_elapsed=%.1fms",
            threshold,
            db_ms,
        )
    else:
        logger.info(
            "[RETRIEVAL] Retrieved %d chunk(s) | db_elapsed=%.1fms",
            len(chunks),
            db_ms,
        )
        for rank, c in enumerate(chunks, start=1):
            preview = " ".join(c.content.split())[:140]
            logger.info(
                "[RETRIEVAL]   #%d | similarity=%.4f (threshold=%.4f) | chunk_id=%d | doc_id=%d | sop=%r v%s | section=%r | page=%s | preview=%r",
                rank,
                c.similarity,
                threshold,
                c.chunk_id,
                c.document_id,
                c.sop_name,
                c.version,
                c.section_heading,
                c.page_number,
                preview,
            )

    return chunks
