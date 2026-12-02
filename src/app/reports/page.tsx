"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileBarChart2,
  Loader2,
  Printer,
  Sparkles,
  Trash2,
} from "lucide-react";
import { LogisticsReport, ReportType } from "@/types/logistics";

const REPORT_TYPES: ReportType[] = [
  "Executive Operational Summary",
  "Delivery Performance & Delay Root-Cause",
  "Warehouse Inventory & Replenishment",
  "Shipment Documentation & Compliance Audit",
];

export default function ReportsPage() {
  const [reports, setReports] = useState<LogisticsReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reportType, setReportType] = useState<ReportType>(
    "Executive Operational Summary"
  );
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reports", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load reports");
      const data = await res.json();
      const list: LogisticsReport[] = data.reports || [];
      setReports(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const generateReport = async () => {
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: reportType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Report generation failed");
      setReports((prev) => [data.report, ...prev]);
      setSelectedId(data.report.id);
      setNotice(`Generated "${data.report.title}" from live operational data.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const deleteReport = async (id: string) => {
    try {
      await fetch(`/api/reports?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setReports((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id || null);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const downloadMarkdown = (report: LogisticsReport) => {
    const blob = new Blob([report.markdownContent], {
      type: "text/markdown;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeReport = reports.find((r) => r.id === selectedId) || reports[0] || null;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
            AI-Generated Logistics Reports
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Generate executive, delay root-cause, inventory replenishment, and compliance audit reports from live datasets.
          </p>
        </div>
      </div>

      {/* Generator Bar */}
      <div className="no-print flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <label className="text-xs font-semibold text-slate-700" htmlFor="rpt-type">
            Report Template:
          </label>
          <select
            id="rpt-type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 sm:w-80"
          >
            {REPORT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={generateReport}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
        >
          {generating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Generate Live Report
        </button>
      </div>

      {notice && (
        <div className="no-print flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="no-print flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Saved Reports Sidebar */}
        <div className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Report History ({reports.length})
          </h2>
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading...</div>
          ) : reports.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No reports generated yet.
            </div>
          ) : (
            <div className="space-y-2">
              {reports.map((rpt) => (
                <div
                  key={rpt.id}
                  onClick={() => setSelectedId(rpt.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    activeReport?.id === rpt.id
                      ? "border-[#2563EB] bg-blue-50/50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileBarChart2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
                      <div className="text-xs font-semibold text-slate-900">
                        {rpt.title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteReport(rpt.id);
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete report"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {rpt.type} · {rpt.createdAt.slice(0, 10)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Report Viewer */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          {!activeReport ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-500">
              Select or generate a report to view details.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                    {activeReport.type}
                  </span>
                  <h2 className="mt-1.5 text-lg font-semibold text-[#0B1F3A]">
                    {activeReport.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Generated {activeReport.createdAt.slice(0, 16).replace("T", " ")} ·{" "}
                    {activeReport.generatedBy}
                  </p>
                </div>
                <div className="no-print flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadMarkdown(activeReport)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export .MD
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / PDF
                  </button>
                </div>
              </div>

              {/* Metrics Snapshot */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[10px] text-slate-500">Shipments</div>
                  <div className="text-sm font-semibold text-slate-900 tabular-nums">
                    {activeReport.metricsSnapshot.totalShipments}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[10px] text-slate-500">On-Time %</div>
                  <div className="text-sm font-semibold text-[#2563EB] tabular-nums">
                    {activeReport.metricsSnapshot.onTimeRate}%
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[10px] text-slate-500">Delayed</div>
                  <div className="text-sm font-semibold text-rose-600 tabular-nums">
                    {activeReport.metricsSnapshot.delayedShipments}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[10px] text-slate-500">Low Stock SKUs</div>
                  <div className="text-sm font-semibold text-amber-600 tabular-nums">
                    {activeReport.metricsSnapshot.lowStockCount}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[10px] text-slate-500">Inventory Value</div>
                  <div className="text-sm font-semibold text-teal-700 tabular-nums">
                    ${Math.round(activeReport.metricsSnapshot.totalInventoryValue / 1000)}k
                  </div>
                </div>
              </div>

              {/* Formatted Markdown Content */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5">
                <pre className="font-sans text-xs leading-relaxed whitespace-pre-wrap text-slate-800">
                  {activeReport.markdownContent}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
