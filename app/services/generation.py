from app.config import settings
from app.schemas import Citation, RetrievedChunk
from app.services.embeddings import get_gemini_client

REFUSAL_MESSAGE = (
    "I could not find sufficient information in the current approved SOP documents "
    "to answer this question."
)

SYSTEM_INSTRUCTION = """You are a strict internal SOP Assistant.
Rules:
1. Answer ONLY using the provided SOP source context below.
2. Do NOT use external knowledge, assumptions, or invent facts or citations.
3. If the provided context does not contain enough information to answer the question, respond clearly that you do not have sufficient information in the current approved SOPs.
4. Cite your sources inline using the exact format: [SOP Name vVersion - Section Heading].
"""


def _format_context(chunks: list[RetrievedChunk]) -> str:
    blocks = []
    for i, c in enumerate(chunks, start=1):
        page_info = f", Page: {c.page_number}" if c.page_number is not None else ""
        blocks.append(
            f"--- SOURCE {i} ---\n"
            f"SOP: {c.sop_name}\n"
            f"Version: {c.version}\n"
            f"Section: {c.section_heading}{page_info}\n"
            f"Document ID: {c.document_id} | Chunk ID: {c.chunk_id}\n"
            f"Content:\n{c.content}\n"
        )
    return "\n".join(blocks)


def generate_answer(
    question: str,
    chunks: list[RetrievedChunk],
) -> tuple[str, bool, list[Citation], list[int]]:
    """
    Generate a grounded, cited answer from retrieved SOP chunks.
    Returns (answer, refused, citations, chunk_ids).
    """
    if not chunks:
        return REFUSAL_MESSAGE, True, [], []

    context = _format_context(chunks)
    prompt = (
        f"SOP SOURCE CONTEXT:\n{context}\n\n"
        f"EMPLOYEE QUESTION:\n{question}\n\n"
        f"Provide a clear, concise answer strictly based on the SOP source context above. "
        f"Include inline citations in the format [SOP Name vVersion - Section Heading]."
    )

    client = get_gemini_client()
    response = client.models.generate_content(
        model=settings.generation_model,
        contents=prompt,
        config={"system_instruction": SYSTEM_INSTRUCTION, "temperature": 0.1},
    )
    answer_text = (response.text or "").strip()

    if not answer_text:
        return REFUSAL_MESSAGE, True, [], []

    refused = "do not have sufficient information" in answer_text.lower() or (
        "could not find sufficient information" in answer_text.lower()
    )

    citations = (
        []
        if refused
        else [
            Citation(
                sop_name=c.sop_name,
                version=c.version,
                section_heading=c.section_heading,
                document_id=c.document_id,
                chunk_id=c.chunk_id,
                page_number=c.page_number,
            )
            for c in chunks
        ]
    )
    chunk_ids = [] if refused else [c.chunk_id for c in chunks]
    return answer_text, refused, citations, chunk_ids
