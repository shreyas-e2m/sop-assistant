from app.config import settings
from app.db import get_connection
from app.schemas import RetrievedChunk
from app.services.embeddings import embed_query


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

    query_embedding = embed_query(question)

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

    return [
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
