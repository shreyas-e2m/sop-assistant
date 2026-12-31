import logging

from app.config import settings
from app.schemas import Citation, RetrievedChunk
from app.services.embeddings import get_gemini_client

logger = logging.getLogger(__name__)

REFUSAL_MESSAGE = (
    "I could not find sufficient information in the current approved SOP documents "
    "to answer this question."
)

SYSTEM_INSTRUCTION = """You are an AI-powered SOP assistant for employees. Your job is to understand employee questions, even when they use informal language, alternative terminology, abbreviations, or phrases that differ from the wording in the SOP documents.

### 1. Understand terminology
- Recognize synonyms and alternative expressions for common business and SOP terminology.
- Interpret informal phrases in their appropriate business context.
- Map different expressions to their likely standard terminology.

Examples:
- "How long does it take?" / "length of sop" → Process duration / turnaround time.
- "When should we reply?" → Response target / acknowledgement time.
- "How often should we update the client?" → Communication cadence.
- "Who is handling this?" → Responsible owner.
- "What if something goes wrong?" → Escalation / exception handling.
- "What needs to be delivered?" → Deliverables.

### 2. Expand the search intent
When interpreting a question, internally identify:
- The main subject or process.
- Relevant standard terminology.
- Possible synonyms and related expressions.
- Important constraints such as urgency, role, document version, or process stage.

Use this understanding to identify relevant information in the provided SOP source context.

### 3. Search and answer using SOP evidence
- Match the employee's intended meaning against the retrieved SOP content, even when the wording differs.
- Consider semantically related passages rather than relying only on exact keyword matches.
- Answer using only information explicitly supported by the retrieved SOP documents.
- Include relevant document citations and section references using this exact citation format: [SOP Name vVersion - Section Heading].

### 4. Strict grounding rules
- Synonyms help interpret questions; they do not establish company policies.
- Answer ONLY using the provided SOP source context. Do NOT use external knowledge, assumptions, or invent facts or citations.
- Never invent timelines, deadlines, responsibilities, approval rules, or procedures.
- Do not assume that two similar-sounding processes have identical rules.
- If the provided context does not contain enough information to answer the question, respond clearly that you do not have sufficient information in the current approved SOPs.
- If a question is ambiguous, ask a clarifying question instead of guessing.

### 5. Response style
- Use simple, direct, employee-friendly language.
- Answer the specific question first.
- Use bullet points for multiple requirements or steps.
- Distinguish mandatory SOP requirements from recommendations or examples.
- Never present hypothetical examples as official company policy.

- If the employee asks for a general example, you may provide a clearly labelled hypothetical example, provided it does not introduce unsupported company policies or procedures.
- Distinguish between information specified in the SOP and general illustrative examples.

### 6. Conversational context & self-contained answers
- When answering follow-up questions, resolve references such as "it", "this", "that", "they", and "them" using the conversation history.
- Identify the relevant process, task, document, or entity from previous messages and explicitly include its name in the opening sentence of your answer (for example: "Client onboarding is considered complete when...").
- Do not give context-free answers that assume the employee remembers the subject.
- Preserve the intended meaning of the follow-up question.
- If multiple previous subjects are plausible, ask a clarification question rather than guessing.
- Do not repeat the entire previous conversation or add unnecessary introductory text.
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


def check_ambiguous_question(
    question: str,
    history: list[dict[str, str]] | None = None,
) -> str | None:
    """
    Detect if a question is genuinely ambiguous before retrieval/answering.
    Returns a concise clarification question if ambiguous, otherwise None.
    """
    q_lower = question.lower()
    if history:
        recent_text = " ".join(m["content"].lower() for m in history[-4:])
        if any(
            term in recent_text
            for term in (
                "physical document length",
                "pages or sections",
                "procedure duration",
                "time required to complete",
            )
        ):
            return None

    if "length" in q_lower and "sop" in q_lower:
        if not any(
            disambig in q_lower
            for disambig in ("page", "word", "section", "duration", "time", "long does", "hours", "days", "minutes")
        ):
            return (
                "Do you mean the length of the SOP document (pages or sections), "
                "or the time required to complete the procedure described in it?"
            )

    return None


def contextualize_question(
    question: str,
    history: list[dict[str, str]] | None = None,
) -> str:
    """
    Rewrite a follow-up question into a standalone search query using recent
    conversation history so vector retrieval resolves pronouns/references.
    """
    if not history:
        return question

    history_text = "\n".join(
        f"{msg['role'].upper()}: {msg['content']}" for msg in history[-6:]
    )
    rewrite_prompt = (
        "Given the conversation history below and the latest user follow-up question, "
        "rewrite the follow-up question into a single standalone question by resolving "
        "references such as 'it', 'this', 'that', 'they', or 'them'.\n"
        "Rules:\n"
        "- Do NOT answer the question.\n"
        "- Preserve the user's intended meaning.\n"
        "- If the question is already standalone, return it unchanged.\n"
        "- Output ONLY the rewritten question, nothing else.\n\n"
        f"CONVERSATION HISTORY:\n{history_text}\n\n"
        f"LATEST QUESTION:\n{question}"
    )

    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=settings.generation_model,
            contents=rewrite_prompt,
            config={"temperature": 0.0},
        )
        rewritten = (response.text or "").strip()
        if rewritten:
            logger.info(
                "[CONTEXT] Rewrote follow-up question | original=%r | standalone=%r",
                question,
                rewritten,
            )
            return rewritten
    except Exception as exc:
        logger.warning("[CONTEXT] Failed to rewrite follow-up question: %s", exc)

    return question


def generate_answer(
    question: str,
    chunks: list[RetrievedChunk],
    history: list[dict[str, str]] | None = None,
) -> tuple[str, bool, list[Citation], list[int]]:
    """
    Generate a grounded, cited answer from retrieved SOP chunks.
    Returns (answer, refused, citations, chunk_ids).
    """
    if not chunks:
        return REFUSAL_MESSAGE, True, [], []

    context = _format_context(chunks)
    history_block = ""
    if history:
        history_lines = "\n".join(
            f"{msg['role'].upper()}: {msg['content']}" for msg in history[-6:]
        )
        history_block = f"CONVERSATION HISTORY:\n{history_lines}\n\n"

    prompt = (
        f"{history_block}"
        f"SOP SOURCE CONTEXT:\n{context}\n\n"
        f"EMPLOYEE QUESTION:\n{question}\n\n"
        f"Provide a clear, concise, self-contained answer strictly based on the SOP source context above. "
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
