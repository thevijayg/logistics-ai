"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckCircle2,
  Database,
  FileText,
  Lightbulb,
  Loader2,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { ChatMessage, DocumentCategory } from "@/types/logistics";

const SUGGESTED_PROMPTS = [
  "What are the FMCSA Hours of Service driving and rest break limits?",
  "When is an E-Way Bill mandatory and what goes in Part-A vs Part-B?",
  "What are the warehouse SOP tolerances for Medical Cold-Chain storage?",
  "Which products are running low and what is the reorder policy?",
  "Why is shipment SHP-2026-1024 delayed and what hazmat rules apply?",
];

const CATEGORIES: DocumentCategory[] = [
  "Transportation Manuals",
  "Warehouse SOPs",
  "Inventory Documentation",
  "E-way Bill Documentation",
  "Supply Chain Reports",
  "Other",
];

export default function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [kbStats, setKbStats] = useState({
    documentCount: 0,
    chunkCount: 0,
    provider: "local",
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>(
    "Transportation Manuals"
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadChat = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/chat", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load assistant session");
      const data = await res.json();
      setMessages(data.messages || []);
      if (data.kbStats) setKbStats(data.kbStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendQuery = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || sending) return;

    setError(null);
    setSending(true);
    if (!textToSend) setInput("");

    const optimisticUser: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: query,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed");
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        data.userMessage,
        data.assistantMessage,
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant error");
    } finally {
      setSending(false);
    }
  };

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setStatusNotice(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", uploadCategory);
      const res = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setStatusNotice(
        `Indexed "${data.document.name}" (${data.document.pageCount} pages, ${data.document.chunkCount} chunks). Ready to query!`
      );
      await loadChat();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const clearHistory = async () => {
    await fetch("/api/chat", { method: "DELETE" });
    setMessages([]);
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-7.5rem)] max-w-6xl flex-col gap-4">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B1F3A] text-teal-300">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              AI Logistics Knowledge Assistant (RAG)
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3.5 w-3.5 text-[#2563EB]" />
                {kbStats.documentCount} Indexed Docs
              </span>
              <span className="inline-flex items-center gap-1">
                <Database className="h-3.5 w-3.5 text-[#0D9488]" />
                {kbStats.chunkCount} Vector Chunks
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 uppercase">
                Engine: {kbStats.provider === "local" ? "Hybrid Local RAG" : `${kbStats.provider} + RAG`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
            aria-label="Document category for quick upload"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.doc,.txt,.md"
            onChange={handleQuickUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-[#2563EB] transition hover:bg-blue-100 disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Paperclip className="h-3.5 w-3.5" />
            )}
            Upload PDF / DOCX
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {statusNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Conversation Area */}
      <div className="flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading vector index &amp; conversation history...
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Ask Source-Grounded Questions Across Your Logistics Knowledge Base
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              Every response retrieves verified chunks from your indexed PDF, DOCX, and TXT manuals, distinguishes retrieved facts from AI recommendations, and cites exact page numbers.
            </p>
            <div className="mt-6 grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuery(prompt)}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "assistant" && (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B1F3A] text-teal-300">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-3xl rounded-xl p-4 text-sm ${
                    msg.role === "user"
                      ? "bg-[#2563EB] text-white"
                      : "border border-slate-200 bg-slate-50/60 text-slate-800"
                  }`}
                >
                  <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

                  {/* Structured Grounding Sections */}
                  {msg.role === "assistant" && msg.sections && (
                    <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                      {msg.sections.retrievedFacts.length > 0 && (
                        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <BookOpen className="h-3.5 w-3.5" />
                            Retrieved Document Facts (Verified)
                          </div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                            {msg.sections.retrievedFacts.map((fact, idx) => (
                              <li key={idx}>{fact}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {msg.sections.operationalContext &&
                        msg.sections.operationalContext.length > 0 && (
                          <div className="rounded-lg border border-blue-200/80 bg-blue-50/60 p-3">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                              <Database className="h-3.5 w-3.5" />
                              Live Fleet &amp; Inventory Context
                            </div>
                            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                              {msg.sections.operationalContext.map((line, idx) => (
                                <li key={idx}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                      {msg.sections.recommendations.length > 0 && (
                        <div className="rounded-lg border border-amber-200/80 bg-amber-50/60 p-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                            <Lightbulb className="h-3.5 w-3.5" />
                            AI Operational Recommendations
                          </div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                            {msg.sections.recommendations.map((rec, idx) => (
                              <li key={idx}>{rec}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Citations */}
                  {msg.role === "assistant" && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3 border-t border-slate-200 pt-3">
                      <div className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                        Source References ({msg.citations.length})
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {msg.citations.map((cit, i) => (
                          <div
                            key={`${cit.documentId}-${cit.pageNumber}-${i}`}
                            className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Link
                                href="/documents"
                                className="truncate font-semibold text-[#2563EB] hover:underline"
                              >
                                {cit.documentName}
                              </Link>
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                Page {cit.pageNumber}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {cit.category} · Relevance {(cit.score * 100).toFixed(0)}%
                            </div>
                            <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-slate-600">
                              &ldquo;{cit.excerpt}&rdquo;
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1F3A] text-teal-300">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                  Retrieving relevant document chunks &amp; verifying citations...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuery();
        }}
        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about FMCSA rules, warehouse SOPs, e-way bills, inventory, or shipment IDs..."
          className="flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
