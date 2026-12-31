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
    passage: Optional[str] = None


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=2000)
    conversation_id: Optional[int] = Field(default=None, gt=0)


class AskResponse(BaseModel):
    question_id: int
    question: str
    answer: str
    refused: bool
    response_type: Literal["answer", "insufficient_info", "clarification", "error"] = "answer"
    citations: list[Citation]
    chunk_ids: list[int]
    retrieved_chunks: list[RetrievedChunk]
    conversation_id: Optional[int] = None
    conversation_title: Optional[str] = None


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


class DeleteDocumentResponse(BaseModel):
    document_id: int
    name: str
    version: str
    deleted_chunks: int
    file_deleted: bool
    message: str


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=255)


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: Literal["admin", "employee"]


class ConversationCreateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)


class ConversationRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


class ConversationSummary(BaseModel):
    id: int
    title: str
    created_at: datetime
    updated_at: datetime


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    role: Literal["user", "assistant"]
    content: str
    citations: list[Citation] = []
    refused: bool = False
    response_type: Literal["answer", "insufficient_info", "clarification", "error"] = "answer"
    question_id: Optional[int] = None
    created_at: datetime


class ConversationDetail(ConversationSummary):
    messages: list[MessageOut]
