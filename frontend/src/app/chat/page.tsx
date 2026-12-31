"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  FileText,
  HelpCircle,
  Info,
  Loader2,
  Menu,
  MessageSquarePlus,
  MessageSquareText,
  Pencil,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { GlassOrb } from "@/components/GlassOrb";
import { fieldClass, panelClass, primaryBtn, quietBtn } from "@/components/styles";
import { useAuth } from "@/context/AuthContext";
import { useSOP } from "@/context/SOPContext";
import { Citation } from "@/types/sop";

function FormattedText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-2 text-sm leading-relaxed text-[#F4F4F5]">
      {lines.map((line, i) => {
        if (!line.trim()) return null;
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className={line.trimStart().startsWith("-") ? "pl-3" : ""}>
            {parts.map((part, idx) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={idx} className="font-semibold text-white">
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

function formatWhen(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function EmployeeChatPage() {
  const router = useRouter();
  const { user, loadingAuth } = useAuth();
  const {
    messages,
    sendQuestion,
    asking,
    chatError,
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
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!loadingAuth && !user) {
      router.replace("/login");
    }
  }, [user, loadingAuth, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [messages, asking]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || asking) return;
    const question = input;
    setInput("");
    await sendQuestion(question);
    inputRef.current?.focus();
  };

  const handleSaveRename = async (id: number) => {
    if (!editingTitle.trim()) return;
    await renameConv(id, editingTitle.trim());
    setEditingId(null);
  };

  const handleConfirmDelete = async () => {
    if (pendingDeleteId == null) return;
    setDeletingChat(true);
    try {
      await deleteConv(pendingDeleteId);
      setPendingDeleteId(null);
    } finally {
      setDeletingChat(false);
    }
  };

  const pendingConversation = conversations.find((conversation) => conversation.id === pendingDeleteId);

  if (loadingAuth || !user) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-[#C6C6D0]" role="status">
        <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Loading chat...
      </div>
    );
  }

  const showWelcome = messages.length === 0 && !asking;
  const activeTitle =
    conversations.find((conversation) => conversation.id === activeConversationId)?.title ||
    "New conversation";

  const composer = (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={`flex items-end gap-2 ${showWelcome ? "" : "border-t border-white/10 p-3 sm:p-4"}`}
    >
      <label htmlFor="sop-question" className="sr-only">
        Ask a question about company SOPs
      </label>
      <textarea
        id="sop-question"
        ref={inputRef}
        rows={showWelcome ? 3 : 1}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder="Ask about a process, owner, timeline, or exception..."
        disabled={asking}
        className={`${fieldClass} max-h-40 min-h-12 resize-none py-3`}
      />
      <button
        type="submit"
        disabled={asking || !input.trim()}
        className={`${primaryBtn} shrink-0 px-3 sm:px-4`}
        aria-label="Send question"
      >
        {asking ? (
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Send className="h-4 w-4" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{asking ? "Asking" : "Send"}</span>
      </button>
    </form>
  );

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-0 gap-3 overflow-hidden p-3">
      {historyOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          aria-label="Close conversation history"
          onClick={() => setHistoryOpen(false)}
        />
      )}

      <aside
        className={`${panelClass} fixed inset-y-20 left-3 z-40 flex w-[min(20rem,calc(100vw-1.5rem))] min-h-0 flex-col transition-transform duration-200 motion-reduce:transition-none lg:static lg:inset-auto lg:z-auto lg:w-80 lg:translate-x-0 ${
          historyOpen ? "translate-x-0" : "-translate-x-[120%] lg:translate-x-0"
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 p-3">
          <button
            type="button"
            onClick={() => {
              startNewChat();
              setActiveCitation(null);
              setHistoryOpen(false);
            }}
            className={`${primaryBtn} flex-1`}
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            New chat
          </button>
          <button
            type="button"
            className={`${quietBtn} px-3 lg:hidden`}
            aria-label="Close conversation history"
            onClick={() => setHistoryOpen(false)}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2" aria-label="Recent conversations">
          {loadingConversations && conversations.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#B7B7C2]" role="status">
              Loading history...
            </div>
          ) : conversations.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-sm font-medium text-[#F4F4F5]">No conversations yet</p>
              <p className="mt-1 text-xs leading-relaxed text-[#B7B7C2]">
                A new chat is saved after you ask your first question.
              </p>
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isEditing = editingId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group rounded-xl px-2 py-1.5 ${
                    isActive ? "bg-white/[0.08] text-white" : "text-[#D4D4DC] hover:bg-white/[0.04]"
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <label className="sr-only" htmlFor={`rename-${conv.id}`}>
                        Conversation title
                      </label>
                      <input
                        id={`rename-${conv.id}`}
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleSaveRename(conv.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        autoFocus
                        className={`${fieldClass} py-1.5`}
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveRename(conv.id)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#86EFAC] hover:bg-white/[0.06]"
                        aria-label="Save title"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void selectConversation(conv.id);
                          setActiveCitation(null);
                          setHistoryOpen(false);
                        }}
                        aria-current={isActive ? "true" : undefined}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-left"
                      >
                        <MessageSquareText className="h-4 w-4 shrink-0 text-[#A9B8FF]" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm">{conv.title}</span>
                          <span className="block text-[11px] text-[#A1A1AA]">{formatWhen(conv.updated_at)}</span>
                        </span>
                      </button>
                      <div className="flex shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(conv.id);
                            setEditingTitle(conv.title);
                          }}
                          className="inline-flex h-11 w-10 items-center justify-center rounded-lg text-[#C6C6D0] hover:bg-white/[0.06] hover:text-white"
                          aria-label={`Rename ${conv.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(conv.id)}
                          className="inline-flex h-11 w-10 items-center justify-center rounded-lg text-[#C6C6D0] hover:bg-[#2A1519] hover:text-[#FECDD3]"
                          aria-label={`Delete ${conv.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      <section className={`${panelClass} flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden`}>
        <div className="flex items-center gap-3 border-b border-white/10 px-3 py-3 sm:px-5">
          <button
            type="button"
            className={`${quietBtn} px-3 lg:hidden`}
            aria-label="Open conversation history"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen(true)}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-[#F7F7F8]">{activeTitle}</h1>
            <p className="truncate text-xs text-[#B7B7C2]">Answers from current approved SOPs</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6" aria-busy={asking}>
          {chatError && (
            <div role="alert" className="mb-4 rounded-xl border border-[#FB7185]/40 bg-[#2A1519] px-3 py-2 text-sm text-[#FECDD3]">
              {chatError}
            </div>
          )}

          {showWelcome && (
            <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center text-center">
              <GlassOrb className="scale-90 sm:scale-100" />
              <h2 className="mt-6 text-3xl font-semibold tracking-tight text-[#F7F7F8] sm:text-4xl">
                What do you need from the SOP?
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-[#C6C6D0]">
                Ask in everyday language. Answers stay tied to the approved document, version, and section.
              </p>
              <div className="mt-6 w-full text-left">{composer}</div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SAMPLE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendQuestion(prompt)}
                    disabled={asking}
                    className="min-h-11 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-xs font-medium text-[#E4E4EA] transition hover:border-[#7C97FF]/60 hover:bg-white/[0.07] disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            {messages.map((msg) => {
              const rType = msg.responseType ?? (msg.notFound ? "insufficient_info" : "answer");
              const isBlueCard = rType === "insufficient_info" || rType === "clarification";
              const isErrorCard = rType === "error";
              return (
              <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                <article
                  className={`max-w-[min(100%,42rem)] rounded-2xl px-4 py-3 transition ${
                    msg.role === "user"
                      ? "bg-gradient-to-br from-[#2F6BFF] to-[#5A4CF5] text-white shadow-[0_10px_30px_rgba(47,107,255,0.22)]"
                      : isErrorCard
                        ? "border border-[#7F1D1D] bg-[#2B1418] text-[#FEE2E2]"
                        : isBlueCard
                          ? "border border-[#344B70] bg-[#172235] text-[#F1F5FC]"
                          : "border border-[#303030] bg-[#1D1D1D] text-[#F4F4F5]"
                  }`}
                >
                  <div className={`mb-1 text-[11px] font-medium uppercase tracking-[0.14em] ${msg.role === "user" ? "text-white/80" : isErrorCard ? "text-[#FCA5A5]/80" : isBlueCard ? "text-[#AAB8CC]" : "text-[#A1A1AA]"}`}>
                    {msg.role === "user" ? "You" : "SOP Assistant"}
                    {msg.timestamp ? ` · ${msg.timestamp}` : ""}
                  </div>
                  {msg.role === "assistant" && rType === "insufficient_info" && (
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#A9C8FF]">
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      Insufficient SOP information
                    </div>
                  )}
                  {msg.role === "assistant" && rType === "clarification" && (
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#A9C8FF]">
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Clarification needed
                    </div>
                  )}
                  {msg.role === "assistant" && rType === "error" && (
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#FCA5A5]">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      System error
                    </div>
                  )}
                  {msg.role === "user" ? (
                    <p className="text-sm leading-relaxed">{msg.content}</p>
                  ) : (
                    <FormattedText text={msg.content} />
                  )}

                  {rType !== "clarification" && msg.citations && msg.citations.length > 0 && (
                    <div className={`mt-3 border-t pt-3 ${isBlueCard ? "border-[#2D405C]" : "border-white/10"}`}>
                      <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C6C6D0]">
                        Sources ({msg.citations.length})
                      </div>
                      <div className="flex flex-col gap-2">
                        {msg.citations.map((cit) => {
                          const selected = activeCitation?.id === cit.id;
                          return (
                            <button
                              key={cit.id}
                              type="button"
                              onClick={() => setActiveCitation(cit)}
                              aria-pressed={selected}
                              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-left transition ${
                                selected
                                  ? "border-[#7C97FF] bg-[#2F6BFF]/15"
                                  : "border-white/10 bg-black/20 hover:border-[#7C97FF]/50"
                              }`}
                            >
                              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#C9D4FF]" aria-hidden="true" />
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-[#F4F4F5]">
                                  {cit.documentName} {cit.version}
                                </span>
                                <span className="block text-xs text-[#C6C6D0]">
                                  {cit.sectionHeading}
                                  {cit.pageNumber ? ` · Page ${cit.pageNumber}` : ""}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {msg.role === "assistant" && msg.questionId && (
                    <div className={`mt-3 flex flex-wrap items-center gap-2 text-xs ${isBlueCard ? "border-t border-[#2D405C] pt-3 text-[#AAB8CC]" : "text-[#C6C6D0]"}`}>
                      <span>Was this useful?</span>
                      <button
                        type="button"
                        onClick={() => void submitFeedback(msg.id, msg.questionId!, "up")}
                        aria-pressed={msg.feedback === "up"}
                        aria-label="Mark answer helpful"
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${
                          msg.feedback === "up"
                            ? "border-[#34D399]/50 bg-[#064E3B] text-[#A7F3D0]"
                            : "border-white/10 hover:bg-white/[0.06]"
                        }`}
                      >
                        <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitFeedback(msg.id, msg.questionId!, "down")}
                        aria-pressed={msg.feedback === "down"}
                        aria-label="Mark answer unhelpful"
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${
                          msg.feedback === "down"
                            ? "border-[#FB7185]/50 bg-[#4C0519] text-[#FECDD3]"
                            : "border-white/10 hover:bg-white/[0.06]"
                        }`}
                      >
                        <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {msg.feedback && <span className="text-[#E4E4EA]">Thanks for the feedback.</span>}
                    </div>
                  )}
                </article>
              </div>
              );
            })}

            {asking && (
              <div className="flex items-center gap-2 text-sm text-[#C6C6D0]" role="status">
                <Loader2 className="h-4 w-4 animate-spin text-[#9DB4FF] motion-reduce:animate-none" aria-hidden="true" />
                Searching current SOPs and writing a cited answer...
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        {!showWelcome && composer}
      </section>

      <aside
        className={`${panelClass} hidden min-h-0 w-80 shrink-0 flex-col overflow-hidden xl:flex`}
      >
        <SourcePanel citation={activeCitation} onClose={() => setActiveCitation(null)} />
      </aside>

      {activeCitation && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/60 p-3 xl:hidden" onMouseDown={() => setActiveCitation(null)}>
          <div
            className={`${panelClass} max-h-[75dvh] w-full overflow-hidden`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <SourcePanel citation={activeCitation} onClose={() => setActiveCitation(null)} />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteId != null}
        title="Delete conversation"
        description={
          pendingConversation
            ? `Delete “${pendingConversation.title}” and its saved messages? This cannot be undone.`
            : "Delete this conversation and its saved messages? This cannot be undone."
        }
        confirmLabel="Delete conversation"
        busy={deletingChat}
        onCancel={() => {
          if (!deletingChat) setPendingDeleteId(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

function SourcePanel({
  citation,
  onClose,
}: {
  citation: Citation | null;
  onClose: () => void;
}) {
  return (
    <div className="flex h-full min-h-64 flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <h2 className="text-sm font-semibold text-[#F7F7F8]">Source passage</h2>
        {citation && (
          <button type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#C6C6D0] hover:bg-white/[0.06]" aria-label="Close source passage">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {citation ? (
        <div className="space-y-3 overflow-y-auto p-4">
          <div>
            <div className="text-sm font-semibold text-[#E7ECFF]">
              {citation.documentName} ({citation.version})
            </div>
            <div className="mt-1 text-xs text-[#C6C6D0]">
              {citation.sectionHeading}
              {citation.pageNumber ? ` · Page ${citation.pageNumber}` : ""}
            </div>
          </div>
          {citation.passage ? (
            <div className="rounded-xl border border-white/10 bg-[#101010] p-3.5 text-sm leading-relaxed whitespace-pre-wrap text-[#E4E4EA]">
              {citation.passage}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 bg-[#101010] p-3.5 text-sm leading-relaxed text-[#C6C6D0]">
              This saved answer cites the document, version, and section. The retrieved passage text is available on answers from the current session.
            </p>
          )}
        </div>
      ) : (
        <p className="p-4 text-sm leading-relaxed text-[#C6C6D0]">
          Select a citation to read the document name, version, section, and retrieved passage.
        </p>
      )}
    </div>
  );
}
