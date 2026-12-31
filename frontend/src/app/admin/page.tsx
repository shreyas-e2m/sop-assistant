"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  FileCode2,
  FileText,
  GitBranch,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { fieldClass, panelClass, primaryBtn, quietBtn } from "@/components/styles";
import { useAuth } from "@/context/AuthContext";
import { useSOP } from "@/context/SOPContext";
import { ApiChunkDetail, fetchDocumentDetail } from "@/lib/api";
import { DocStatus, SOPDocument } from "@/types/sop";

function StatusBadge({ status }: { status: DocStatus }) {
  const styles: Record<DocStatus, string> = {
    Current: "bg-[#052E24] text-[#A7F3D0] border-[#34D399]/40",
    Superseded: "bg-[#2A2112] text-[#FDE68A] border-[#FBBF24]/40",
    Processing: "bg-[#172033] text-[#DBE4FF] border-[#7C97FF]/40",
    Failed: "bg-[#2A1519] text-[#FECDD3] border-[#FB7185]/40",
  };
  const label = status === "Processing" ? "Draft" : status;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${styles[status]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const { user, loadingAuth } = useAuth();
  const {
    documents,
    loadingDocs,
    docsError,
    refreshDocuments,
    uploadDocument,
    approveDoc,
    reindexDoc,
    deleteDoc,
  } = useSOP();

  const [deleteTarget, setDeleteTarget] = useState<SOPDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!loadingAuth) {
      if (!user) {
        router.replace("/login");
      } else if (user.role !== "admin") {
        router.replace("/chat");
      }
    }
  }, [user, loadingAuth, router]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [adminKey, setAdminKey] = useState("");

  const [showUpload, setShowUpload] = useState(false);
  const [sopName, setSopName] = useState("");
  const [version, setVersion] = useState("1.0");
  const [approveOnUpload, setApproveOnUpload] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadNameRef = useRef<HTMLInputElement>(null);

  const [viewingDoc, setViewingDoc] = useState<SOPDocument | null>(null);
  const [viewingChunks, setViewingChunks] = useState<ApiChunkDetail[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionIsError, setActionIsError] = useState(false);

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      const matchesSearch =
        d.name.toLowerCase().includes(search.toLowerCase()) ||
        d.version.toLowerCase().includes(search.toLowerCase());
      const label = d.status === "Processing" ? "Draft" : d.status;
      const matchesStatus = statusFilter === "All" || label === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [documents, search, statusFilter]);

  const counts = useMemo(() => {
    return {
      total: documents.length,
      current: documents.filter((d) => d.status === "Current").length,
      superseded: documents.filter((d) => d.status === "Superseded").length,
      draft: documents.filter((d) => d.status === "Processing").length,
      chunks: documents.reduce((acc, d) => acc + d.chunksCount, 0),
    };
  }, [documents]);

  useEffect(() => {
    if (!showUpload && !viewingDoc) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !uploading) {
        setShowUpload(false);
        setViewingDoc(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showUpload, viewingDoc, uploading]);

  useEffect(() => {
    if (showUpload) uploadNameRef.current?.focus();
  }, [showUpload]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !sopName.trim() || !version.trim()) return;
    setUploading(true);
    setUploadErr(null);
    setUploadMsg(null);
    try {
      const msg = await uploadDocument({
        file: selectedFile,
        name: sopName.trim(),
        version: version.trim(),
        status: approveOnUpload ? "current" : "draft",
        approve: approveOnUpload,
        adminKey: adminKey.trim() || undefined,
      });
      setUploadMsg(msg);
      setActionIsError(false);
      setSopName("");
      setVersion("1.0");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setShowUpload(false);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleView = async (doc: SOPDocument) => {
    setViewingDoc(doc);
    setViewingChunks([]);
    setLoadingDetail(true);
    try {
      const detail = await fetchDocumentDetail(Number(doc.id));
      setViewingChunks(detail.chunks);
    } catch {
      setViewingChunks([]);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleApprove = async (doc: SOPDocument) => {
    setActionMsg(null);
    try {
      await approveDoc(doc.id, adminKey.trim() || undefined);
      setActionIsError(false);
      setActionMsg(`Approved ${doc.name} v${doc.version} as Current.`);
    } catch (err) {
      setActionIsError(true);
      setActionMsg(err instanceof Error ? err.message : "Approve failed");
    }
  };

  const handleReindex = async (doc: SOPDocument) => {
    setActionMsg(null);
    try {
      const msg = await reindexDoc(doc.id, adminKey.trim() || undefined);
      setActionIsError(false);
      setActionMsg(msg);
    } catch (err) {
      setActionIsError(true);
      setActionMsg(err instanceof Error ? err.message : "Re-index failed");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionMsg(null);
    try {
      const msg = await deleteDoc(deleteTarget.id, adminKey.trim() || undefined);
      setActionIsError(false);
      setActionMsg(msg);
      setDeleteTarget(null);
    } catch (err) {
      setActionIsError(true);
      setActionMsg(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  if (loadingAuth || !user || user.role !== "admin") {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-[#C6C6D0]" role="status">
        <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Checking authorization...
      </div>
    );
  }

  const notice = docsError || uploadMsg || actionMsg;
  const noticeIsError = Boolean(docsError) || actionIsError;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#F7F7F8]">SOP library</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#C6C6D0]">
            Upload PDF or Markdown procedures, approve the current version, and inspect indexed sections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void refreshDocuments()} className={quietBtn}>
            <RefreshCw className={`h-4 w-4 ${loadingDocs ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" onClick={() => setShowUpload(true)} className={primaryBtn}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload SOP
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Versions", counts.total],
          ["Current", counts.current],
          ["Superseded", counts.superseded],
          ["Draft", counts.draft],
          ["Indexed chunks", counts.chunks],
        ].map(([label, value]) => (
          <div key={String(label)} className={`${panelClass} p-4`}>
            <div className="text-xs font-medium text-[#B7B7C2]">{label}</div>
            <div className="mt-1 text-2xl font-semibold text-[#F7F7F8]">{value}</div>
          </div>
        ))}
      </div>

      {notice && (
        <div
          role={noticeIsError ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            noticeIsError
              ? "border-[#FB7185]/40 bg-[#2A1519] text-[#FECDD3]"
              : "border-[#34D399]/30 bg-[#052E24] text-[#A7F3D0]"
          }`}
        >
          {notice}
        </div>
      )}

      <div className={`${panelClass} p-3 sm:p-4`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative max-w-md flex-1">
            <label htmlFor="sop-search" className="sr-only">
              Search SOPs by name or version
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A1A1AA]" aria-hidden="true" />
            <input
              id="sop-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or version"
              className={`${fieldClass} pl-9`}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <label htmlFor="admin-key" className="sr-only">
                Admin key
              </label>
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" aria-hidden="true" />
              <input
                id="admin-key"
                type="password"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                autoComplete="off"
                placeholder="Admin key, if required"
                className={`${fieldClass} py-2 pl-9 text-xs sm:w-56`}
              />
            </div>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by status">
              {["All", "Current", "Superseded", "Draft"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={statusFilter === tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === tab
                      ? "bg-gradient-to-r from-[#2F6BFF] to-[#5A4CF5] text-white"
                      : "bg-white/[0.04] text-[#D4D4DC] hover:bg-white/[0.08]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={`${panelClass} hidden overflow-hidden md:block`}>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <caption className="sr-only">SOP document versions</caption>
            <thead className="border-b border-white/10 text-left text-xs font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
              <tr>
                <th className="px-4 py-3 font-medium">SOP name</th>
                <th className="px-4 py-3 font-medium">Version</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Chunks</th>
                <th className="px-4 py-3 font-medium">Uploaded</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loadingDocs && documents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#C6C6D0]">
                    Loading documents...
                  </td>
                </tr>
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#C6C6D0]">
                    No SOP documents match this view.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr key={doc.id} className="border-t border-white/10 hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-medium text-[#F4F4F5]">
                      <div className="flex items-center gap-2">
                        {doc.fileType === "PDF" ? (
                          <FileText className="h-4 w-4 text-[#FDA4AF]" aria-hidden="true" />
                        ) : (
                          <FileCode2 className="h-4 w-4 text-[#C9D4FF]" aria-hidden="true" />
                        )}
                        {doc.name}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#D4D4DC]">
                      <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-2 py-0.5 text-xs">
                        <GitBranch className="h-3 w-3" aria-hidden="true" />v{doc.version}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#D4D4DC]">{doc.fileType}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-[#D4D4DC]">{doc.chunksCount}</td>
                    <td className="px-4 py-3 text-[#C6C6D0]">{doc.uploadDate}</td>
                    <td className="px-4 py-3">
                      <DocActions
                        doc={doc}
                        onView={() => void handleView(doc)}
                        onApprove={() => void handleApprove(doc)}
                        onReindex={() => void handleReindex(doc)}
                        onDelete={() => setDeleteTarget(doc)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 md:hidden">
        {loadingDocs && documents.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-[#151515] px-4 py-8 text-center text-sm text-[#C6C6D0]">
            Loading documents...
          </p>
        ) : filteredDocs.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-[#151515] px-4 py-8 text-center text-sm text-[#C6C6D0]">
            No SOP documents match this view.
          </p>
        ) : (
          filteredDocs.map((doc) => (
            <article key={doc.id} className={`${panelClass} p-4`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-medium text-[#F4F4F5]">{doc.name}</h2>
                  <p className="mt-1 text-xs text-[#C6C6D0]">
                    v{doc.version} · {doc.fileType} · {doc.chunksCount} chunks · {doc.uploadDate}
                  </p>
                </div>
                <StatusBadge status={doc.status} />
              </div>
              <div className="mt-3">
                <DocActions
                  doc={doc}
                  onView={() => void handleView(doc)}
                  onApprove={() => void handleApprove(doc)}
                  onReindex={() => void handleReindex(doc)}
                  onDelete={() => setDeleteTarget(doc)}
                />
              </div>
            </article>
          ))
        )}
      </div>

      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onMouseDown={() => !uploading && setShowUpload(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-title"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#151515] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="upload-title" className="text-lg font-semibold text-[#F7F7F8]">
                Upload SOP
              </h2>
              <button type="button" onClick={() => setShowUpload(false)} disabled={uploading} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#C6C6D0] hover:bg-white/[0.06]" aria-label="Close upload dialog">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => void handleUpload(e)} className="mt-4 space-y-4">
              <div>
                <label htmlFor="sop-name" className="block text-xs font-medium text-[#D4D4DC]">SOP name</label>
                <input
                  id="sop-name"
                  ref={uploadNameRef}
                  type="text"
                  required
                  value={sopName}
                  onChange={(e) => setSopName(e.target.value)}
                  placeholder="Client Onboarding SOP"
                  className={`${fieldClass} mt-1.5`}
                />
              </div>
              <div>
                <label htmlFor="sop-version" className="block text-xs font-medium text-[#D4D4DC]">Version</label>
                <input
                  id="sop-version"
                  type="text"
                  required
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="2.0"
                  className={`${fieldClass} mt-1.5`}
                />
              </div>
              <div>
                <label htmlFor="sop-file" className="block text-xs font-medium text-[#D4D4DC]">File (PDF or Markdown)</label>
                <input
                  id="sop-file"
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.md,.markdown"
                  required
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className={`${fieldClass} mt-1.5 file:mr-3 file:rounded-lg file:border-0 file:bg-[#2F6BFF]/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#E7ECFF]`}
                />
              </div>
              <label className="flex min-h-11 items-center gap-2 text-sm text-[#E4E4EA]">
                <input
                  type="checkbox"
                  checked={approveOnUpload}
                  onChange={(e) => setApproveOnUpload(e.target.checked)}
                  className="h-4 w-4 accent-[#2F6BFF]"
                />
                Approve immediately as Current
              </label>
              {uploading && (
                <div role="status" aria-live="polite">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="iris-indeterminate h-full w-1/3 rounded-full bg-gradient-to-r from-[#2F6BFF] to-[#5A4CF5]" />
                  </div>
                  <p className="mt-2 text-xs text-[#C6C6D0]">Uploading and indexing the document...</p>
                </div>
              )}
              {uploadErr && (
                <div role="alert" className="rounded-xl border border-[#FB7185]/40 bg-[#2A1519] p-2.5 text-xs text-[#FECDD3]">
                  {uploadErr}
                </div>
              )}
              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setShowUpload(false)} disabled={uploading} className={quietBtn}>
                  Cancel
                </button>
                <button type="submit" disabled={uploading} className={primaryBtn}>
                  {uploading ? "Indexing..." : "Upload and index"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onMouseDown={() => setViewingDoc(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-title"
            className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-[#151515] shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 id="detail-title" className="text-lg font-semibold text-[#F7F7F8]">
                  {viewingDoc.name} (v{viewingDoc.version})
                </h2>
                <p className="text-xs text-[#C6C6D0]">
                  {viewingDoc.fileType} · {viewingDoc.chunksCount} chunks · {viewingDoc.status === "Processing" ? "Draft" : viewingDoc.status}
                </p>
              </div>
              <button type="button" onClick={() => setViewingDoc(null)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#C6C6D0] hover:bg-white/[0.06]" aria-label="Close document details">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {loadingDetail ? (
                <p className="text-sm text-[#C6C6D0]" role="status">Loading sections...</p>
              ) : viewingChunks.length === 0 ? (
                <p className="text-sm text-[#C6C6D0]">No indexed sections were found for this version.</p>
              ) : (
                viewingChunks.map((chunk) => (
                  <article key={chunk.id} className="rounded-xl border border-white/10 bg-[#101010] p-4">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#C9D4FF]">
                      <span>{chunk.section_heading}</span>
                      <span className="text-[#A1A1AA]">
                        Chunk {chunk.chunk_index + 1}
                        {chunk.page_number ? ` · Page ${chunk.page_number}` : ""}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#E4E4EA]">{chunk.content}</p>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        title="Delete SOP version"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name} (v${deleteTarget.version}) and its indexed chunks? Other versions stay in the library.`
            : ""
        }
        confirmLabel="Delete version"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

function DocActions({
  doc,
  onView,
  onApprove,
  onReindex,
  onDelete,
}: {
  doc: SOPDocument;
  onView: () => void;
  onApprove: () => void;
  onReindex: () => void;
  onDelete: () => void;
}) {
  const actionClass =
    "inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-[#E4E4EA] hover:bg-white/[0.06]";
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      <button type="button" onClick={onView} className={actionClass}>
        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        View
      </button>
      {doc.status !== "Current" && (
        <button type="button" onClick={onApprove} className={`${actionClass} border-[#34D399]/30 text-[#A7F3D0]`}>
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Approve
        </button>
      )}
      <button type="button" onClick={onReindex} className={actionClass}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Re-index
      </button>
      <button type="button" onClick={onDelete} className={`${actionClass} border-[#FB7185]/30 text-[#FECDD3]`}>
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        Delete
      </button>
    </div>
  );
}
