"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  ApiConversationSummary,
  ApiDocumentSummary,
  approveDocument as apiApproveDocument,
  askQuestion as apiAskQuestion,
  deleteConversation as apiDeleteConversation,
  deleteDocument as apiDeleteDocument,
  fetchConversationDetail as apiFetchConversationDetail,
  fetchConversations as apiFetchConversations,
  fetchDocuments as apiFetchDocuments,
  ingestDocument as apiIngestDocument,
  reindexDocument as apiReindexDocument,
  renameConversation as apiRenameConversation,
  submitFeedback as apiSubmitFeedback,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ChatMessage, Citation, DocStatus, SOPDocument } from "@/types/sop";

interface SOPContextValue {
  documents: SOPDocument[];
  loadingDocs: boolean;
  docsError: string | null;
  refreshDocuments: () => Promise<void>;
  uploadDocument: (params: {
    file: File;
    name: string;
    version: string;
    status: "current" | "superseded" | "draft";
    effectiveDate?: string;
    approve?: boolean;
    adminKey?: string;
  }) => Promise<string>;
  approveDoc: (id: string, adminKey?: string) => Promise<void>;
  reindexDoc: (id: string, adminKey?: string) => Promise<string>;
  deleteDoc: (id: string, adminKey?: string) => Promise<string>;
  conversations: ApiConversationSummary[];
  activeConversationId: number | null;
  loadingConversations: boolean;
  refreshConversations: () => Promise<void>;
  selectConversation: (id: number) => Promise<void>;
  startNewChat: () => void;
  renameConv: (id: number, title: string) => Promise<void>;
  deleteConv: (id: number) => Promise<void>;
  messages: ChatMessage[];
  sendQuestion: (question: string) => Promise<void>;
  asking: boolean;
  chatError: string | null;
  submitFeedback: (messageId: string, questionId: number, feedback: "up" | "down") => Promise<void>;
}

const SOPContext = createContext<SOPContextValue | undefined>(undefined);

function mapStatus(status: ApiDocumentSummary["status"]): DocStatus {
  if (status === "current") return "Current";
  if (status === "superseded") return "Superseded";
  return "Processing";
}

function mapDoc(d: ApiDocumentSummary): SOPDocument {
  return {
    id: String(d.id),
    name: d.name,
    version: d.version,
    fileType: d.file_type,
    uploadDate: d.uploaded_at.slice(0, 10),
    status: mapStatus(d.status),
    chunksCount: d.chunks_count,
    owner: d.status === "draft" ? "Draft" : "SOP Admin",
    summary: `${d.file_type} · ${d.chunks_count} chunks · status: ${d.status}`,
    sections: [],
  };
}

export function SOPProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<SOPDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);

  const [conversations, setConversations] = useState<ApiConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [loadingConversations, setLoadingConversations] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const refreshDocuments = useCallback(async () => {
    if (!user || user.role !== "admin") {
      setDocuments([]);
      setLoadingDocs(false);
      return;
    }
    setLoadingDocs(true);
    setDocsError(null);
    try {
      const rows = await apiFetchDocuments();
      setDocuments(rows.map(mapDoc));
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoadingDocs(false);
    }
  }, [user]);

  const refreshConversations = useCallback(async () => {
    if (!user) {
      setConversations([]);
      setActiveConversationId(null);
      setMessages([]);
      return;
    }
    setLoadingConversations(true);
    try {
      const list = await apiFetchConversations();
      setConversations(list);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to load conversations");
    } finally {
      setLoadingConversations(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshDocuments();
    void refreshConversations();
  }, [refreshDocuments, refreshConversations]);

  const uploadDocument = async (params: {
    file: File;
    name: string;
    version: string;
    status: "current" | "superseded" | "draft";
    effectiveDate?: string;
    approve?: boolean;
    adminKey?: string;
  }) => {
    const res = await apiIngestDocument(params);
    await refreshDocuments();
    return res.message;
  };

  const approveDoc = async (id: string, adminKey?: string) => {
    await apiApproveDocument(Number(id), adminKey);
    await refreshDocuments();
  };

  const reindexDoc = async (id: string, adminKey?: string) => {
    const res = await apiReindexDocument(Number(id), adminKey);
    await refreshDocuments();
    return res.message;
  };

  const deleteDoc = async (id: string, adminKey?: string) => {
    const res = await apiDeleteDocument(Number(id), adminKey);
    await refreshDocuments();
    return res.message;
  };

  const selectConversation = async (id: number) => {
    setChatError(null);
    try {
      const detail = await apiFetchConversationDetail(id);
      setActiveConversationId(detail.id);
      setMessages(
        detail.messages.map((m) => ({
          id: `msg-${m.id}`,
          questionId: m.question_id ?? undefined,
          role: m.role,
          content: m.content,
          timestamp: new Date(m.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          citations: (m.citations || []).map((c, idx) => ({
            id: `cit-${m.id}-${c.chunk_id}-${idx}`,
            documentId: String(c.document_id),
            documentName: c.sop_name,
            version: `v${c.version}`,
            sectionHeading: c.section_heading,
            passage: c.passage ?? "",
            pageNumber: c.page_number ?? undefined,
          })),
          notFound: m.refused,
          responseType: m.response_type ?? (m.refused ? "insufficient_info" : "answer"),
          feedback: null,
        }))
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to load conversation");
    }
  };

  const startNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setChatError(null);
  };

  const renameConv = async (id: number, title: string) => {
    await apiRenameConversation(id, title);
    await refreshConversations();
  };

  const deleteConv = async (id: number) => {
    await apiDeleteConversation(id);
    if (activeConversationId === id) {
      startNewChat();
    }
    await refreshConversations();
  };

  const sendQuestion = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setAsking(true);
    setChatError(null);

    try {
      const res = await apiAskQuestion(trimmed, activeConversationId ?? undefined);
      if (res.conversation_id && res.conversation_id !== activeConversationId) {
        setActiveConversationId(res.conversation_id);
      }
      void refreshConversations();
      const chunkMap = new Map(res.retrieved_chunks.map((c) => [c.chunk_id, c]));

      const citations: Citation[] = res.citations.map((c, idx) => {
        const chunk = chunkMap.get(c.chunk_id);
        return {
          id: `cit-${res.question_id}-${c.chunk_id}-${idx}`,
          documentId: String(c.document_id),
          documentName: c.sop_name,
          version: `v${c.version}`,
          sectionHeading: c.section_heading,
          passage: c.passage ?? chunk?.content ?? "",
          pageNumber: c.page_number ?? undefined,
        };
      });

      const assistantMsg: ChatMessage = {
        id: `assistant-${res.question_id}`,
        questionId: res.question_id,
        role: "assistant",
        content: res.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        citations,
        notFound: res.refused,
        responseType: res.response_type ?? (res.refused ? "insufficient_info" : "answer"),
        feedback: null,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to get answer";
      setChatError(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: "Something went wrong while contacting the SOP Assistant. Please try again.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          notFound: false,
          responseType: "error",
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const submitFeedback = async (
    messageId: string,
    questionId: number,
    feedback: "up" | "down"
  ) => {
    const rating: 1 | -1 = feedback === "up" ? 1 : -1;
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback } : m))
    );
    try {
      await apiSubmitFeedback(questionId, rating);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to save feedback");
    }
  };

  return (
    <SOPContext.Provider
      value={{
        documents,
        loadingDocs,
        docsError,
        refreshDocuments,
        uploadDocument,
        approveDoc,
        reindexDoc,
        deleteDoc,
        conversations,
        activeConversationId,
        loadingConversations,
        refreshConversations,
        selectConversation,
        startNewChat,
        renameConv,
        deleteConv,
        messages,
        sendQuestion,
        asking,
        chatError,
        submitFeedback,
      }}
    >
      {children}
    </SOPContext.Provider>
  );
}

export function useSOP() {
  const ctx = useContext(SOPContext);
  if (!ctx) throw new Error("useSOP must be used within SOPProvider");
  return ctx;
}
