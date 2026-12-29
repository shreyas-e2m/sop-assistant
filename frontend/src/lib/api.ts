const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

export interface ApiDocumentSummary {
  id: number;
  name: string;
  version: string;
  status: "current" | "superseded" | "draft";
  file_type: "PDF" | "Markdown";
  uploaded_at: string;
  effective_date: string | null;
  created_at: string;
  updated_at: string;
  chunks_count: number;
}

export interface ApiChunkDetail {
  id: number;
  section_heading: string;
  chunk_index: number;
  content: string;
  page_number: number | null;
}

export interface ApiDocumentDetail extends ApiDocumentSummary {
  chunks: ApiChunkDetail[];
}

export interface ApiIngestResponse {
  document_id: number;
  name: string;
  version: string;
  status: "current" | "superseded" | "draft";
  file_type: "PDF" | "Markdown";
  chunks_stored: number;
  skipped_duplicate: boolean;
  superseded_document_id: number | null;
  message: string;
}

export interface ApiRetrievedChunk {
  chunk_id: number;
  document_id: number;
  sop_name: string;
  version: string;
  section_heading: string;
  page_number: number | null;
  similarity: number;
  content: string;
}

export interface ApiCitation {
  sop_name: string;
  version: string;
  section_heading: string;
  document_id: number;
  chunk_id: number;
  page_number: number | null;
}

export interface ApiAskResponse {
  question_id: number;
  question: string;
  answer: string;
  refused: boolean;
  citations: ApiCitation[];
  chunk_ids: number[];
  retrieved_chunks: ApiRetrievedChunk[];
}

export interface ApiFeedbackResponse {
  id: number;
  question_id: number;
  rating: number;
  created_at: string;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore parse error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchDocuments(): Promise<ApiDocumentSummary[]> {
  const res = await fetch(`${API_BASE}/api/documents`, { cache: "no-store" });
  return handleResponse<ApiDocumentSummary[]>(res);
}

export async function fetchDocumentDetail(id: number): Promise<ApiDocumentDetail> {
  const res = await fetch(`${API_BASE}/api/documents/${id}`, { cache: "no-store" });
  return handleResponse<ApiDocumentDetail>(res);
}

export async function ingestDocument(params: {
  file: File;
  name: string;
  version: string;
  status: "current" | "superseded" | "draft";
  effectiveDate?: string;
  approve?: boolean;
  adminKey?: string;
}): Promise<ApiIngestResponse> {
  const formData = new FormData();
  formData.append("file", params.file);
  formData.append("name", params.name);
  formData.append("version", params.version);
  formData.append("status", params.status);
  if (params.effectiveDate) formData.append("effective_date", params.effectiveDate);
  formData.append("approve", String(Boolean(params.approve)));

  const headers: HeadersInit = {};
  if (params.adminKey) headers["X-Admin-Key"] = params.adminKey;

  const res = await fetch(`${API_BASE}/api/ingest`, {
    method: "POST",
    headers,
    body: formData,
  });
  return handleResponse<ApiIngestResponse>(res);
}

export async function approveDocument(id: number, adminKey?: string): Promise<void> {
  const headers: HeadersInit = {};
  if (adminKey) headers["X-Admin-Key"] = adminKey;
  const res = await fetch(`${API_BASE}/api/documents/${id}/approve`, {
    method: "POST",
    headers,
  });
  await handleResponse(res);
}

export async function reindexDocument(id: number, adminKey?: string): Promise<ApiIngestResponse> {
  const headers: HeadersInit = {};
  if (adminKey) headers["X-Admin-Key"] = adminKey;
  const res = await fetch(`${API_BASE}/api/documents/${id}/reindex`, {
    method: "POST",
    headers,
  });
  return handleResponse<ApiIngestResponse>(res);
}

export async function askQuestion(question: string): Promise<ApiAskResponse> {
  const res = await fetch(`${API_BASE}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  return handleResponse<ApiAskResponse>(res);
}

export async function submitFeedback(questionId: number, rating: 1 | -1): Promise<ApiFeedbackResponse> {
  const res = await fetch(`${API_BASE}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question_id: questionId, rating }),
  });
  return handleResponse<ApiFeedbackResponse>(res);
}
