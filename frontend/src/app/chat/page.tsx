"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  FileText,
  Loader2,
  MessageSquarePlus,
  MessageSquareText,
  Pencil,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSOP } from "@/context/SOPContext";
import { Citation } from "@/types/sop";

function FormattedText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return null;
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className={line.startsWith("-") ? "pl-3" : ""}>
            {parts.map((part, idx) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={idx} className="font-semibold text-slate-900">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={idx}>{part}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

const SAMPLE_PROMPTS = [
  "What is the client onboarding SLA?",
  "What are the password complexity requirements?",
  "What is our office pet policy?",
];

export default function EmployeeChatPage() {
  const router = useRouter();
  const { user, loadingAuth } = useAuth();
  const {
    messages,
    sendQuestion,
    asking,
    submitFeedback,
    conversations,
    activeConversationId,
    loadingConversations,
    selectConversation,
    startNewChat,
    renameConv,
    deleteConv,
  } = useSOP();
  const [input, setInput] = useState("");
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loadingAuth && !user) {
      router.replace("/login");
    }
  }, [user, loadingAuth, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || asking) return;
    const q = input;
    setInput("");
    await sendQuestion(q);
  };

  const handleSaveRename = async (id: number) => {
    if (!editingTitle.trim()) return;
    await renameConv(id, editingTitle.trim());
    setEditingId(null);
  };

  if (loadingAuth || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading chat...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
      {/* Conversation History Sidebar */}
      <aside className="flex h-[75vh] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 p-3">
          <button
            type="button"
            onClick={startNewChat}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {loadingConversations && conversations.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">Loading history...</div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              No previous conversations yet.
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isEditing = editingId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700 font-medium"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-1">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleSaveRename(conv.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        autoFocus
                        className="w-full rounded border border-indigo-300 bg-white px-1.5 py-0.5 text-xs text-slate-900 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveRename(conv.id)}
                        className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                        title="Save"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void selectConversation(conv.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <MessageSquareText className="h-3.5 w-3.5 shrink-0 opacity-70" />
                        <span className="truncate">{conv.title}</span>
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(conv.id);
                            setEditingTitle(conv.title);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                          title="Rename"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteConv(conv.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Area */}
      <div className="flex h-[75vh] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                Employee SOP Assistant
              </h1>
              <p className="text-xs text-slate-500">
                Answers strictly from current approved SOPs with citations
              </p>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <BookOpen className="h-10 w-10 text-indigo-300" />
              <h2 className="mt-3 text-base font-semibold text-slate-800">
                Ask a question about company SOPs
              </h2>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                The assistant retrieves relevant sections from current approved
                SOPs using pgvector and cites every source.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SAMPLE_PROMPTS.map((q) => (
                  <button
                    key={q}
                    onClick={() => void sendQuestion(q)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white"
                    : msg.notFound
                      ? "border border-amber-200 bg-amber-50 text-slate-800"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                }`}
              >
                {msg.notFound && (
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Insufficient SOP Information
                  </div>
                )}

                {msg.role === "user" ? (
                  <p className="text-sm">{msg.content}</p>
                ) : (
                  <FormattedText text={msg.content} />
                )}

                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Sources ({msg.citations.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((cit) => (
                        <button
                          key={cit.id}
                          onClick={() => setActiveCitation(cit)}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                        >
                          <FileText className="h-3 w-3" />
                          {cit.documentName} {cit.version} · {cit.sectionHeading}
                          {cit.pageNumber ? ` (p.${cit.pageNumber})` : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {msg.role === "assistant" && msg.questionId && (
                  <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-500">
                    <span>Helpful?</span>
                    <button
                      type="button"
                      onClick={() => void submitFeedback(msg.id, msg.questionId!, "up")}
                      className={`rounded-md border px-2 py-1 transition-colors ${
                        msg.feedback === "up"
                          ? "border-emerald-300 bg-emerald-100 text-emerald-700"
                          : "border-transparent hover:bg-slate-200"
                      }`}
                      title="Thumbs up"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitFeedback(msg.id, msg.questionId!, "down")}
                      className={`rounded-md border px-2 py-1 transition-colors ${
                        msg.feedback === "down"
                          ? "border-rose-300 bg-rose-100 text-rose-700"
                          : "border-transparent hover:bg-slate-200"
                      }`}
                      title="Thumbs down"
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                    {msg.feedback && (
                      <span className="text-[11px] font-medium text-slate-600">
                        Thanks for your feedback!
                      </span>
                    )}
                  </div>
                )}
              </div>

              {msg.role === "user" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {asking && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Searching current SOPs and generating cited answer...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex items-center gap-2 border-t border-slate-200 p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about company SOPs..."
            disabled={asking}
            className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={asking || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>

      {/* Source Passage Inspector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">Source Passage</h2>
          {activeCitation && (
            <button
              onClick={() => setActiveCitation(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {activeCitation ? (
          <div className="mt-4 space-y-3">
            <div>
              <div className="text-xs font-semibold text-indigo-700">
                {activeCitation.documentName} ({activeCitation.version})
              </div>
              <div className="text-xs text-slate-500">
                {activeCitation.sectionHeading}
                {activeCitation.pageNumber ? ` · Page ${activeCitation.pageNumber}` : ""}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
              {activeCitation.passage}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-500">
            Click any citation chip in an assistant response to inspect the exact
            retrieved SOP passage here.
          </p>
        )}
      </div>
    </div>
  );
}
