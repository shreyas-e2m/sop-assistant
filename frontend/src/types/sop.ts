export type DocStatus = "Current" | "Superseded" | "Processing" | "Failed";
export type FileType = "PDF" | "Markdown";

export interface SOPSection {
  id: string;
  heading: string;
  passage: string;
  pageNumber?: number;
}

export interface SOPDocument {
  id: string;
  name: string;
  version: string;
  fileType: FileType;
  uploadDate: string;
  status: DocStatus;
  chunksCount: number;
  owner: string;
  summary: string;
  sections: SOPSection[];
}

export interface Citation {
  id: string;
  documentId: string;
  documentName: string;
  version: string;
  sectionHeading: string;
  passage: string;
  pageNumber?: number;
  supersededNote?: string;
}

export type ResponseType = "answer" | "insufficient_info" | "clarification" | "error";

export interface ChatMessage {
  id: string;
  questionId?: number;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  citations?: Citation[];
  notFound?: boolean;
  responseType?: ResponseType;
  supersededBanner?: string;
  feedback?: "up" | "down" | null;
  scenarioLabel?: string;
}

export interface ProcessingStep {
  id: number;
  label: string;
  detail: string;
  status: "pending" | "active" | "done";
}
