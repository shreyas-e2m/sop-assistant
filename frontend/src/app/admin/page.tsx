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
import { useAuth } from "@/context/AuthContext";
import { useSOP } from "@/context/SOPContext";
import { ApiChunkDetail, fetchDocumentDetail } from "@/lib/api";
import { DocStatus, SOPDocument } from "@/types/sop";

function StatusBadge({ status }: { status: DocStatus }) {
  const styles: Record<DocStatus, string> = {
    Current: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Superseded: "bg-amber-50 text-amber-800 border-amber-200",
    Processing: "bg-indigo-50 text-indigo-700 border-indigo-200",
    Failed: "bg-rose-50 text-rose-700 border-rose-200",
  };

  const label = status === "Processing" ? "Draft" : status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "Current"
            ? "bg-emerald-500"
            : status === "Superseded"
              ? "bg-amber-500"
              : status === "Processing"
                ? "bg-indigo-500"
                : "bg-rose-500"
        }`}
      />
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

  // Upload form state
  const [showUpload, setShowUpload] = useState(false);
  const [sopName, setSopName] = useState("");
  const [version, setVersion] = useState("1.0");
  const [approveOnUpload, setApproveOnUpload] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Document viewer modal
  const [viewingDoc, setViewingDoc] = useState<SOPDocument | null>(null);
  const [viewingChunks, setViewingChunks] = useState<ApiChunkDetail[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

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
      chunks: documents.reduce((acc, d) => acc + d.chunksCount, 0),
    };
  }, [documents]);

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
      setActionMsg(`Approved ${doc.name} v${doc.version} as Current.`);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Approve failed");
    }
  };

  const handleReindex = async (doc: SOPDocument) => {
    setActionMsg(null);
    try {
      const msg = await reindexDoc(doc.id, adminKey.trim() || undefined);
      setActionMsg(msg);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Re-index failed");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionMsg(null);
    try {
      const msg = await deleteDoc(deleteTarget.id, adminKey.trim() || undefined);
      setActionMsg(msg);
      setDeleteTarget(null);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  if (loadingAuth || !user || user.role !== "admin") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Checking authorization...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            SOP Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload PDF or Markdown SOPs, manage versions, approve drafts, and
            inspect indexed chunks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void refreshDocuments()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loadingDocs ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowUpload(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Upload className="h-4 w-4" />
            Upload SOP
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Versions</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{counts.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Current Approved</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{counts.current}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Superseded</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">{counts.superseded}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Indexed Chunks</div>
          <div className="mt-1 text-2xl font-bold text-indigo-600">{counts.chunks}</div>
        </div>
      </div>

      {(docsError || uploadMsg || actionMsg) && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            docsError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {docsError || uploadMsg || actionMsg}
        </div>
      )}

      {/* Filters + Optional Admin Key */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SOPs by name or version..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <KeyRound className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="password"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder="Admin Key (if set)"
              className="rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>
          {["All", "Current", "Superseded", "Draft"].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Documents Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">SOP Name</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Chunks</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingDocs && documents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading documents from backend...
                  </td>
                </tr>
              ) : filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No SOP documents found.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        {doc.fileType === "PDF" ? (
                          <FileText className="h-4 w-4 text-rose-500" />
                        ) : (
                          <FileCode2 className="h-4 w-4 text-indigo-500" />
                        )}
                        {doc.name}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium">
                        <GitBranch className="h-3 w-3" />v{doc.version}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{doc.fileType}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">{doc.chunksCount}</td>
                    <td className="px-4 py-3 text-slate-500">{doc.uploadDate}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => void handleView(doc)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          title="View chunks"
                        >
                          <Eye className="inline h-3.5 w-3.5 mr-1" />
                          View
                        </button>
                        {doc.status !== "Current" && (
                          <button
                            onClick={() => void handleApprove(doc)}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                            title="Approve as current"
                          >
                            <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" />
                            Approve
                          </button>
                        )}
                        <button
                          onClick={() => void handleReindex(doc)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          title="Re-index document"
                        >
                          <RefreshCw className="inline h-3.5 w-3.5 mr-1" />
                          Re-index
                        </button>
                        <button
                          onClick={() => setDeleteTarget(doc)}
                          className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          title="Delete document version"
                        >
                          <Trash2 className="inline h-3.5 w-3.5 mr-1" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Upload SOP Document</h2>
              <button
                onClick={() => setShowUpload(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpload(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">SOP Name</label>
                <input
                  type="text"
                  required
                  value={sopName}
                  onChange={(e) => setSopName(e.target.value)}
                  placeholder="e.g. Client Onboarding SOP"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Version</label>
                <input
                  type="text"
                  required
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="e.g. 2.0"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  File (PDF or Markdown)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.md,.markdown"
                  required
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="mt-1 w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={approveOnUpload}
                  onChange={(e) => setApproveOnUpload(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Approve immediately as Current (supersedes prior version)
              </label>

              {uploadErr && (
                <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                  {uploadErr}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {uploading ? "Ingesting..." : "Upload & Index"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Chunks Viewer Modal */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {viewingDoc.name} (v{viewingDoc.version})
                </h2>
                <p className="text-xs text-slate-500">
                  {viewingDoc.fileType} · {viewingDoc.chunksCount} chunks
                </p>
              </div>
              <button
                onClick={() => setViewingDoc(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {loadingDetail ? (
                <p className="text-sm text-slate-500">Loading chunks...</p>
              ) : viewingChunks.length === 0 ? (
                <p className="text-sm text-slate-500">No chunks found for this document.</p>
              ) : (
                viewingChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-indigo-700">
                      <span>{chunk.section_heading}</span>
                      <span className="text-slate-400">
                        Chunk #{chunk.chunk_index + 1}
                        {chunk.page_number ? ` · Page ${chunk.page_number}` : ""}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {chunk.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Delete SOP Version</h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to permanently delete{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget.name} (v{deleteTarget.version})
              </span>
              ? This will remove only this version and its indexed chunks/embeddings.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete Version
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
