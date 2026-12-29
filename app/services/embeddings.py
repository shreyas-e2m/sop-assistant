from google import genai
from google.genai import types

from app.config import settings

_client: genai.Client | None = None


def get_gemini_client() -> genai.Client:
    """Return a lazily initialized Google GenAI client."""
    global _client
    if _client is None:
        if not settings.gemini_api_key:
            raise RuntimeError(
                "GEMINI_API_KEY is not set. Add it to your .env file."
            )
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


def _validate_embedding(values: list[float]) -> list[float]:
    if len(values) != settings.embedding_dimension:
        raise ValueError(
            f"Expected embedding dimension {settings.embedding_dimension}, "
            f"got {len(values)} from model '{settings.embedding_model}'."
        )
    return values


def embed_text(text: str, task_type: str = "RETRIEVAL_DOCUMENT") -> list[float]:
    """Generate a single embedding vector using the configured Gemini model."""
    client = get_gemini_client()
    response = client.models.embed_content(
        model=settings.embedding_model,
        contents=text,
        config=types.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=settings.embedding_dimension,
        ),
    )
    if not response.embeddings:
        raise RuntimeError("Gemini embedding API returned no embeddings.")
    return _validate_embedding(list(response.embeddings[0].values))


def embed_documents(texts: list[str]) -> list[list[float]]:
    """Generate embeddings for a list of document chunks."""
    if not texts:
        return []
    return [embed_text(t, task_type="RETRIEVAL_DOCUMENT") for t in texts]


def embed_query(question: str) -> list[float]:
    """Generate an embedding for an employee question."""
    return embed_text(question, task_type="RETRIEVAL_QUERY")
