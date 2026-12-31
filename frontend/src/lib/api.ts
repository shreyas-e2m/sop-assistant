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
  passage?: string | null;
}

export interface ApiAskResponse {
  question_id: number;
  question: string;
  answer: string;
  refused: boolean;
  response_type?: "answer" | "insufficient_info" | "clarification" | "error";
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
  const res = await fetch(`${API_BASE}/api/documents`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<ApiDocumentSummary[]>(res);
}

export async function fetchDocumentDetail(id: number): Promise<ApiDocumentDetail> {
  const res = await fetch(`${API_BASE}/api/documents/${id}`, {
    cache: "no-store",
    credentials: "include",
  });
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
    credentials: "include",
  });
  return handleResponse<ApiIngestResponse>(res);
}

export async function approveDocument(id: number, adminKey?: string): Promise<void> {
  const headers: HeadersInit = {};
  if (adminKey) headers["X-Admin-Key"] = adminKey;
  const res = await fetch(`${API_BASE}/api/documents/${id}/approve`, {
    method: "POST",
    headers,
    credentials: "include",
  });
  await handleResponse(res);
}

export async function reindexDocument(id: number, adminKey?: string): Promise<ApiIngestResponse> {
  const headers: HeadersInit = {};
  if (adminKey) headers["X-Admin-Key"] = adminKey;
  const res = await fetch(`${API_BASE}/api/documents/${id}/reindex`, {
    method: "POST",
    headers,
    credentials: "include",
  });
  return handleResponse<ApiIngestResponse>(res);
}

export async function deleteDocument(id: number, adminKey?: string): Promise<{
  document_id: number;
  name: string;
  version: string;
  deleted_chunks: number;
  file_deleted: boolean;
  message: string;
}> {
  const headers: HeadersInit = {};
  if (adminKey) headers["X-Admin-Key"] = adminKey;
  const res = await fetch(`${API_BASE}/api/documents/${id}`, {
    method: "DELETE",
    headers,
    credentials: "include",
  });
  return handleResponse(res);
}

export async function askQuestion(
  question: string,
  conversationId?: number
): Promise<ApiAskResponse & { conversation_id?: number; conversation_title?: string }> {
  const res = await fetch(`${API_BASE}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      question,
      ...(conversationId ? { conversation_id: conversationId } : {}),
    }),
  });
  return handleResponse(res);
}

export async function submitFeedback(questionId: number, rating: 1 | -1): Promise<ApiFeedbackResponse> {
  const res = await fetch(`${API_BASE}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ question_id: questionId, rating }),
  });
  return handleResponse<ApiFeedbackResponse>(res);
}

export interface ApiUser {
  id: number;
  email: string;
  name: string;
  role: "admin" | "employee";
}

export interface ApiConversationSummary {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ApiMessageOut {
  id: number;
  conversation_id: number;
  role: "user" | "assistant";
  content: string;
  citations: ApiCitation[];
  refused: boolean;
  response_type?: "answer" | "insufficient_info" | "clarification" | "error";
  question_id: number | null;
  created_at: string;
}

export interface ApiConversationDetail extends ApiConversationSummary {
  messages: ApiMessageOut[];
}

export async function login(email: string, password: string): Promise<ApiUser> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  return handleResponse<ApiUser>(res);
}

export async function logout(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  await handleResponse(res);
}

export async function fetchCurrentUser(): Promise<ApiUser | null> {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    cache: "no-store",
    credentials: "include",
  });
  if (res.status === 401) return null;
  return handleResponse<ApiUser>(res);
}

export async function fetchConversations(): Promise<ApiConversationSummary[]> {
  const res = await fetch(`${API_BASE}/api/conversations`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<ApiConversationSummary[]>(res);
}

export async function createConversation(title?: string): Promise<ApiConversationSummary> {
  const res = await fetch(`${API_BASE}/api/conversations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ title }),
  });
  return handleResponse<ApiConversationSummary>(res);
}

export async function fetchConversationDetail(id: number): Promise<ApiConversationDetail> {
  const res = await fetch(`${API_BASE}/api/conversations/${id}`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<ApiConversationDetail>(res);
}

export async function renameConversation(id: number, title: string): Promise<ApiConversationSummary> {
  const res = await fetch(`${API_BASE}/api/conversations/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ title }),
  });
  return handleResponse<ApiConversationSummary>(res);
}

export async function deleteConversation(id: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/conversations/${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  await handleResponse(res);
}
