from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class IngestResponse(BaseModel):
    document_id: int
    name: str
    version: str
    status: Literal["current", "superseded", "draft"]
    file_type: Literal["PDF", "Markdown"]
    chunks_stored: int
    skipped_duplicate: bool = False
    superseded_document_id: Optional[int] = None
    message: str


class RetrievedChunk(BaseModel):
    chunk_id: int
    document_id: int
    sop_name: str
    version: str
    section_heading: str
    page_number: Optional[int] = None
    similarity: float
    content: str


class Citation(BaseModel):
    sop_name: str
    version: str
    section_heading: str
    document_id: int
    chunk_id: int
    page_number: Optional[int] = None


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=2000)


class AskResponse(BaseModel):
    question_id: int
    question: str
    answer: str
    refused: bool
    citations: list[Citation]
    chunk_ids: list[int]
    retrieved_chunks: list[RetrievedChunk]


class FeedbackRequest(BaseModel):
    question_id: int = Field(..., gt=0)
    rating: Literal[1, -1]


class FeedbackResponse(BaseModel):
    id: int
    question_id: int
    rating: int
    created_at: datetime


class DocumentSummary(BaseModel):
    id: int
    name: str
    version: str
    status: Literal["current", "superseded", "draft"]
    file_type: Literal["PDF", "Markdown"]
    uploaded_at: datetime
    effective_date: Optional[date] = None
    created_at: datetime
    updated_at: datetime
    chunks_count: int


class ChunkDetail(BaseModel):
    id: int
    section_heading: str
    chunk_index: int
    content: str
    page_number: Optional[int] = None


class DocumentDetail(DocumentSummary):
    chunks: list[ChunkDetail]


class ApproveResponse(BaseModel):
    document_id: int
    name: str
    version: str
    status: Literal["current", "superseded", "draft"]
    superseded_document_id: Optional[int] = None
    message: str
