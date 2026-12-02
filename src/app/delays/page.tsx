"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/StatusBadge";
import { DelayAnalyticsResult } from "@/types/logistics";

const SAMPLE_CSV = `shipmentId,origin,destination,carrier,shipmentDate,expectedDeliveryDate,actualDeliveryDate,status,transportMode,productCategory,quantity,totalShippingCost,delayReason
CSV-901,Chicago IL,Dallas TX,FedEx Freight,2026-10-01,2026-10-04,2026-10-06,Delayed,Road Freight,Industrial Sensors,120,2350,Weather Disruption
CSV-902,Newark NJ,Rotterdam NL,Maersk Line,2026-10-05,2026-10-16,2026-10-20,Delayed,Ocean Freight,Automotive Components,340,8400,Port Congestion
CSV-903,Los Angeles CA,Seattle WA,J.B. Hunt,2026-10-11,2026-10-14,2026-10-14,Delivered,Road Freight,Consumer Electronics,200,1980,
CSV-904,Mumbai IN,Newark NJ,DHL Global,2026-11-02,2026-11-07,2026-11-10,Delayed,Air Freight,Pharmaceutical APIs,95,9100,Customs Inspection
CSV-905,Dallas TX,Atlanta GA,UPS Supply Chain,2026-11-09,2026-11-12,2026-11-12,Delivered,Road Freight,Packaging Materials,500,1750,
CSV-906,Chicago IL,Miami FL,DHL Global,2026-11-18,2026-11-21,2026-11-23,Delayed,Air Freight,Semiconductor Modules,140,6400,Carrier Capacity`;

export default function DelayAnalyticsPage() {
  const [analytics, setAnalytics] = useState<DelayAnalyticsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [mergeIntoFleet, setMergeIntoFleet] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadFleetDelays = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/delays", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load delay analytics");
      const data = await res.json();
      setAnalytics(data.analytics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFleetDelays();
  }, [loadFleetDelays]);

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const csvText = await file.text();
      const res = await fetch("/api/delays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
          fileName: file.name,
          mergeIntoFleet,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "CSV analysis failed");
      setAnalytics(data.analytics);
      setNotice(
        `Analyzed ${data.parsedCount} shipment rows from "${file.name}"${
          data.merged ? " and merged into active fleet dataset." : " (standalone analysis)."
        }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV upload error");
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  };

  const downloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "logimind_sample_shipments.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
            Delivery Delay Analytics &amp; CSV Intelligence
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Identify recurring carrier, corridor, and root-cause delay patterns across live fleet data or uploaded historical CSV files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Sample CSV
          </button>
          <button
            type="button"
            onClick={loadFleetDelays}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Active Fleet
          </button>
        </div>
      </div>

      {/* CSV Upload Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-[#0D9488]">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              Historical Shipment CSV Analyzer
            </div>
            <div className="text-xs text-slate-500">
              Currently viewing: <span className="font-medium text-slate-700">{analytics?.sourceName || "Loading..."}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={mergeIntoFleet}
              onChange={(e) => setMergeIntoFleet(e.target.checked)}
              className="rounded border-slate-300 text-[#2563EB]"
            />
            Import CSV rows into active fleet
          </label>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Historical CSV
          </button>
        </div>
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

      {loading || !analytics ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Computing delay pattern analytics...
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">Shipments Analyzed</div>
              <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics.totalAnalyzed}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Delayed Shipments</span>
                <AlertTriangle className="h-4 w-4 text-rose-500" />
              </div>
              <div className="mt-1 text-2xl font-semibold text-rose-600 tabular-nums">
                {analytics.delayedCount}{" "}
                <span className="text-sm font-medium text-slate-500">
                  ({analytics.delayRate}%)
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Average Delay Duration</span>
                <Clock className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
                {analytics.avgDelayDays} days
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="text-xs font-medium text-slate-500">
                Delayed Freight Cost Exposure
              </div>
              <div className="mt-1 text-2xl font-semibold text-[#0B1F3A] tabular-nums">
                ${analytics.delayedCostExposure.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Identified Patterns */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
              <Sparkles className="h-4 w-4 text-[#2563EB]" />
              Detected Delay Patterns &amp; Bottlenecks
            </div>
            <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {analytics.patterns.map((p, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-blue-100 bg-white px-3.5 py-2.5 text-xs text-slate-700"
                >
                  {p}
                </li>
              ))}
            </ul>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Delay Rate (%) by Carrier
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.byCarrier}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <YAxis unit="%" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="delayRate" name="Delay Rate %" fill="#E11D48" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Delay Root-Cause Breakdown
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.byReason} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} />
                    <YAxis
                      type="category"
                      dataKey="reason"
                      width={130}
                      tick={{ fontSize: 11, fill: "#334155" }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="count" name="Delayed Shipments" fill="#0B1F3A" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Monthly Delay Rate Trend (%)
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <YAxis unit="%" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="delayRate"
                      name="Delay Rate %"
                      stroke="#2563EB"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Delay Rate (%) by Transport Mode
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.byMode}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <YAxis unit="%" tick={{ fontSize: 11, fill: "#64748B" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="delayRate" name="Delay Rate %" fill="#0D9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Delayed Shipments Detail Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Delayed Shipments Breakdown ({analytics.delayedShipments.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Shipment ID</th>
                    <th className="px-4 py-3 font-semibold">Corridor</th>
                    <th className="px-4 py-3 font-semibold">Carrier &amp; Mode</th>
                    <th className="px-4 py-3 font-semibold">Root Cause</th>
                    <th className="px-4 py-3 font-semibold">Delay Days</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.delayedShipments.map((s) => (
                    <tr key={s.shipmentId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-semibold text-[#2563EB]">
                        {s.shipmentId.startsWith("SHP-") ? (
                          <Link
                            href={`/shipments/${encodeURIComponent(s.shipmentId)}`}
                            className="hover:underline"
                          >
                            {s.shipmentId}
                          </Link>
                        ) : (
                          s.shipmentId
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {s.origin} → {s.destination}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {s.carrier} · {s.transportMode}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">
                        {s.delayReason || "Schedule Slippage"}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-rose-600 tabular-nums">
                        +{s.delayDays}d
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={s.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
