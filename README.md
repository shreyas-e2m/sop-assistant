# SOP Assistant — Backend (Database, Embeddings & RAG Retrieval)

Local FastAPI backend for ingesting SOP documents (PDF & Markdown), generating Google Gemini embeddings, storing them in PostgreSQL + `pgvector`, and answering employee questions with grounded citations.

## Project Structure

```
SOP Assistant/
├── docker-compose.yml          # PostgreSQL 16 + pgvector
├── .env.example                # Environment variable template
├── requirements.txt            # Python dependencies
├── migrations/
│   └── 001_init.sql            # pgvector extension + 4 tables + indexes
├── scripts/
│   ├── init_db.py              # Apply migrations & verify pgvector
│   └── seed.py                 # Ingest sample SOP Markdown documents
└── app/
    ├── config.py               # Settings loaded from .env
    ├── db.py                   # Connection & transaction helpers
    ├── schemas.py              # Pydantic request/response models
    ├── main.py                 # FastAPI endpoints
    └── services/
        ├── parser.py           # PyMuPDF & Markdown heading-based chunking
        ├── embeddings.py       # Gemini embedding client & dim validation
        ├── ingestion.py        # Dedup, transactional versioning, storage
        ├── retrieval.py        # pgvector cosine similarity search (top 5)
        └── generation.py       # Grounded Gemini answer & citation builder
```

## Embedding Dimension Note

This project uses `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` with `output_dimensionality=768` (`GEMINI_EMBEDDING_DIMENSION=768`). Both `migrations/001_init.sql` (`VECTOR(768)`) and `app/services/embeddings.py` enforce this dimension consistently. If you change the dimension, update both `.env` and the `VECTOR(...)` column in `migrations/001_init.sql`.

## 1. Environment Setup

```powershell
cd "SOP Assistant"
Copy-Item .env.example .env
# Edit .env and set GEMINI_API_KEY
```

Create a virtual environment and install dependencies:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## 2. Start PostgreSQL + pgvector

```powershell
docker compose up -d
```

Initialize the schema and verify `pgvector`:

```powershell
python scripts/init_db.py
```

## 3. Seed Sample SOPs

Make sure `GEMINI_API_KEY` is set in `.env`, then run:

```powershell
python scripts/seed.py
```

This ingests all 10 sample SOP Markdown documents from `SOP_RAG_Sample_Documents/`.

## 4. Run the FastAPI Server

```powershell
uvicorn app.main:app --reload
```

Interactive Swagger docs: `http://127.0.0.1:8000/docs`

## 5. API Endpoints

- `GET /health` — Verifies API and PostgreSQL/`pgvector` connection.
- `POST /api/ingest` — Multipart upload (`file`, `name`, `version`, `status`, `effective_date`, `approve`).
- `POST /api/ask` — JSON body `{ "question": "..." }` -> returns `question_id`, `answer`, `refused`, `citations`, `chunk_ids`, and `retrieved_chunks`.
- `POST /api/feedback` — JSON body `{ "question_id": 1, "rating": 1 }` (`1` = thumbs up, `-1` = thumbs down).
