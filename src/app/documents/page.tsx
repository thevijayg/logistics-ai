"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentCategory, LogisticsDocument } from "@/types/logistics";

const CATEGORIES: DocumentCategory[] = [
  "Transportation Manuals",
  "Warehouse SOPs",
  "Inventory Documentation",
  "E-way Bill Documentation",
  "Supply Chain Reports",
  "Other",
];

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<LogisticsDocument[]>([]);
  const [stats, setStats] = useState({
    totalDocuments: 0,
    indexedDocuments: 0,
    totalChunks: 0,
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory>(
    "Transportation Manuals"
  );
  const [filterCategory, setFilterCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [previewDoc, setPreviewDoc] = useState<LogisticsDocument | null>(null);
  const [reindexingId, setReindexingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/documents", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load documents");
      const data = await res.json();
      setDocuments(data.documents || []);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const uploadFile = async (file: File) => {
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", selectedCategory);

      const res = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setNotice(
        `Successfully processed "${data.document.name}" (${data.document.pageCount} pages, ${data.document.chunkCount} vector chunks). You can now query it in the AI Assistant.`
      );
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  };

  const handleDelete = async (id: string, name: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete document");
      setNotice(`Removed "${name}" and purged its embeddings from the vector index.`);
      if (previewDoc?.id === id) setPreviewDoc(null);
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleReindex = async (id: string) => {
    setReindexingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Re-index failed");
      setNotice("Document re-chunked and re-indexed successfully.");
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Re-index failed");
    } finally {
      setReindexingId(null);
    }
  };

  const filtered = documents.filter((doc) => {
    const matchCat = filterCategory === "All" || doc.category === filterCategory;
    const matchSearch =
      !searchQuery.trim() ||
      doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
            Document Intelligence &amp; Knowledge Base
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Ingest PDF, DOCX, TXT, and CSV files into the LogiMind RAG vector store for immediate AI querying.
          </p>
        </div>
        <Link
          href="/assistant"
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
        >
          <Bot className="h-4 w-4" />
          Query Knowledge Base
        </Link>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Documents</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.totalDocuments}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Indexed &amp; Searchable</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
            {stats.indexedDocuments}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Vector Embeddings Stored</div>
          <div className="mt-1 text-2xl font-semibold text-[#2563EB] tabular-nums">
            {stats.totalChunks}
          </div>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Upload Logistics Documentation
            </h2>
            <p className="text-xs text-slate-500">
              Select a document category before dropping PDF, DOCX, TXT, or CSV files.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600" htmlFor="doc-cat">
              Category:
            </label>
            <select
              id="doc-cat"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as DocumentCategory)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
            dragging
              ? "border-[#2563EB] bg-blue-50/60"
              : "border-slate-300 bg-slate-50/50 hover:border-blue-400 hover:bg-blue-50/30"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,.doc,.txt,.md,.csv"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadFile(file);
              e.target.value = "";
            }}
            className="hidden"
          />
          {uploading ? (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-[#2563EB]" />
              <p className="mt-3 text-sm font-medium text-slate-800">
                Extracting text, chunking pages &amp; generating vector embeddings...
              </p>
            </>
          ) : (
            <>
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Drag and drop a logistics document here, or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Supports PDF manuals, DOCX SOPs, TXT guides, and CSV supply chain datasets
              </p>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <Link href="/assistant" className="font-semibold underline">
            Ask AI now →
          </Link>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Documents Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-9 text-xs text-slate-800 focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto">
            {["All", ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  filterCategory === cat
                    ? "bg-[#0B1F3A] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading indexed documents...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No documents match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-semibold">Document Name</th>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 font-semibold">Format</th>
                  <th className="px-5 py-3 font-semibold">Pages / Chunks</th>
                  <th className="px-5 py-3 font-semibold">Upload Date</th>
                  <th className="px-5 py-3 font-semibold">Processing</th>
                  <th className="px-5 py-3 font-semibold">Indexing</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        {doc.format === "CSV" ? (
                          <FileSpreadsheet className="h-4 w-4 text-teal-600 shrink-0" />
                        ) : (
                          <FileText className="h-4 w-4 text-[#2563EB] shrink-0" />
                        )}
                        <span className="max-w-xs truncate">{doc.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{doc.category}</td>
                    <td className="px-5 py-3.5">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {doc.format}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                      {doc.pageCount} pg · {doc.chunkCount} chunks
                    </td>
                    <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                      {doc.uploadDate.slice(0, 10)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={doc.processingStatus} />
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={doc.indexingStatus} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Preview extracted content"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={reindexingId === doc.id}
                          onClick={() => handleReindex(doc.id)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                          title="Re-index document"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              reindexingId === doc.id ? "animate-spin" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc.id, doc.name)}
                          className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete document"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {previewDoc.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewDoc.category} · {previewDoc.pageCount} pages · {previewDoc.chunkCount} indexed chunks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {previewDoc.pages.map((page) => (
                <div
                  key={page.pageNumber}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="mb-1.5 text-[11px] font-semibold text-[#2563EB] uppercase">
                    Page {page.pageNumber}
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                    {page.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
