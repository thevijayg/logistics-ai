"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
} from "lucide-react";

interface SettingsFormState {
  organizationName: string;
  aiProvider: "auto" | "gemini" | "openai" | "local";
  geminiApiKey: string;
  geminiApiKeyMasked: string;
  hasGeminiKey: boolean;
  geminiModel: string;
  openaiApiKey: string;
  openaiApiKeyMasked: string;
  hasOpenaiKey: boolean;
  openaiModel: string;
  ragTopK: number;
  ragChunkSize: number;
  onTimeSlaTarget: number;
  lowStockBufferPercent: number;
  currency: "USD" | "INR" | "EUR";
}

export default function SettingsPage() {
  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [diagnostics, setDiagnostics] = useState({
    activeProvider: "local",
    documentCount: 0,
    vectorCount: 0,
    embeddingProviders: [] as string[],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [maintaining, setMaintaining] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load settings");
      const data = await res.json();
      setForm(data.settings);
      if (data.diagnostics) setDiagnostics(data.diagnostics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      setNotice("Settings saved successfully.");
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const runMaintenance = async (action: "reindex" | "reset") => {
    setMaintaining(action);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Maintenance action failed");
      setNotice(
        action === "reindex"
          ? `Re-indexed ${data.reindexedDocuments} documents (${data.totalVectors} vector chunks).`
          : "All demo shipments, inventory, documents, and vectors restored to initial defaults."
      );
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setMaintaining(null);
    }
  };

  if (loading || !form) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading platform configuration...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
          Platform Settings &amp; AI Configuration
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Configure LLM providers, RAG chunking parameters, operational SLA thresholds, and vector index maintenance.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Diagnostics Card */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Active RAG Engine</div>
          <div className="mt-1 text-base font-semibold text-[#2563EB] uppercase">
            {diagnostics.activeProvider}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Indexed Documents</div>
          <div className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
            {diagnostics.documentCount} docs
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Stored Vector Embeddings</div>
          <div className="mt-1 text-base font-semibold text-[#0D9488] tabular-nums">
            {diagnostics.vectorCount} chunks
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* AI Provider Settings */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <KeyRound className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-slate-900">
              LLM &amp; Embedding Provider
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-700">AI Mode</label>
              <select
                value={form.aiProvider}
                onChange={(e) =>
                  setForm({
                    ...form,
                    aiProvider: e.target.value as SettingsFormState["aiProvider"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="auto">Auto (Use API Key if configured, else Local RAG)</option>
                <option value="gemini">Google Gemini API</option>
                <option value="openai">OpenAI API</option>
                <option value="local">Local Hybrid RAG Only (Offline / Zero-Key)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">
                Organization Name
              </label>
              <input
                type="text"
                value={form.organizationName}
                onChange={(e) =>
                  setForm({ ...form, organizationName: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">
                Gemini API Key{" "}
                {form.hasGeminiKey && (
                  <span className="text-emerald-600">
                    (Configured: {form.geminiApiKeyMasked || "via ENV"})
                  </span>
                )}
              </label>
              <input
                type="password"
                placeholder="Enter new Gemini API key to update..."
                value={form.geminiApiKey}
                onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">Gemini Model</label>
              <input
                type="text"
                value={form.geminiModel}
                onChange={(e) => setForm({ ...form, geminiModel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">
                OpenAI API Key{" "}
                {form.hasOpenaiKey && (
                  <span className="text-emerald-600">
                    (Configured: {form.openaiApiKeyMasked || "via ENV"})
                  </span>
                )}
              </label>
              <input
                type="password"
                placeholder="Enter new OpenAI API key to update..."
                value={form.openaiApiKey}
                onChange={(e) => setForm({ ...form, openaiApiKey: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">OpenAI Model</label>
              <input
                type="text"
                value={form.openaiModel}
                onChange={(e) => setForm({ ...form, openaiModel: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>

        {/* RAG & Operational Thresholds */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <Sliders className="h-4 w-4 text-[#0D9488]" />
            <h2 className="text-sm font-semibold text-slate-900">
              RAG Parameters &amp; Operational SLA Thresholds
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs font-medium text-slate-700">
                RAG Top-K Chunks
              </label>
              <input
                type="number"
                min={2}
                max={10}
                value={form.ragTopK}
                onChange={(e) => setForm({ ...form, ragTopK: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">
                Chunk Size (Chars)
              </label>
              <input
                type="number"
                min={300}
                max={1500}
                step={50}
                value={form.ragChunkSize}
                onChange={(e) =>
                  setForm({ ...form, ragChunkSize: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">
                On-Time SLA Target (%)
              </label>
              <input
                type="number"
                min={50}
                max={100}
                value={form.onTimeSlaTarget}
                onChange={(e) =>
                  setForm({ ...form, onTimeSlaTarget: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700">Currency</label>
              <select
                value={form.currency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    currency: e.target.value as SettingsFormState["currency"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </div>
      </form>

      {/* Vector Store & Demo Data Maintenance */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-[#0B1F3A]" />
          <h2 className="text-sm font-semibold text-slate-900">
            Knowledge Base &amp; Dataset Maintenance
          </h2>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={maintaining !== null}
            onClick={() => runMaintenance("reindex")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${maintaining === "reindex" ? "animate-spin" : ""}`}
            />
            Re-index All Documents
          </button>

          <button
            type="button"
            disabled={maintaining !== null}
            onClick={() => runMaintenance("reset")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Dataset
          </button>
        </div>
      </div>
    </div>
  );
}
