"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  PackageCheck,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Truck,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/StatusBadge";
import { DashboardSummary } from "@/types/logistics";

const DELAY_COLORS = ["#0B1F3A", "#2563EB", "#0D9488", "#F59E0B", "#E11D48", "#64748B"];

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [orgName, setOrgName] = useState("LogiMind Operations");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch dashboard analytics");
      const data = await res.json();
      setSummary(data.summary);
      if (data.organizationName) setOrgName(data.organizationName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="h-7 w-64 animate-pulse rounded bg-slate-200" />
            <div className="mt-2 h-4 w-80 animate-pulse rounded bg-slate-200" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-5 w-5" />
          Unable to load operational dashboard
        </div>
        <p className="mt-1 text-sm">{error || "Unknown error"}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis } = summary;

  const kpiCards = [
    {
      label: "Total Shipments",
      value: kpis.totalShipments.toLocaleString(),
      sub: `Avg $${kpis.avgShippingCost.toLocaleString()} freight`,
      icon: Truck,
      accent: "bg-slate-100 text-[#0B1F3A]",
    },
    {
      label: "Active Shipments",
      value: kpis.activeShipments.toLocaleString(),
      sub: "In transit, out, or hold",
      icon: Clock,
      accent: "bg-blue-50 text-[#2563EB]",
    },
    {
      label: "Delivered Shipments",
      value: kpis.deliveredShipments.toLocaleString(),
      sub: "Completed POD verified",
      icon: PackageCheck,
      accent: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Delayed Shipments",
      value: kpis.delayedShipments.toLocaleString(),
      sub: "SLA slippage or hold",
      icon: AlertTriangle,
      accent: "bg-rose-50 text-rose-600",
    },
    {
      label: "Inventory Items",
      value: kpis.inventoryItems.toLocaleString(),
      sub: `${kpis.totalInventoryUnits.toLocaleString()} units ($${Math.round(
        kpis.totalInventoryValue / 1000
      )}k)`,
      icon: Boxes,
      accent: "bg-teal-50 text-[#0D9488]",
    },
    {
      label: "On-Time Delivery Rate",
      value: `${kpis.onTimeDeliveryRate}%`,
      sub: `${kpis.lowStockItemsCount} low-stock SKUs`,
      icon: TrendingUp,
      accent: "bg-blue-50 text-[#2563EB]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
            Operational Intelligence Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {orgName} — Live KPIs and charts derived directly from active shipment &amp; warehouse records.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Data
          </button>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700"
          >
            Generate AI Report
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <div className={`rounded-lg p-2 ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {card.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1: Monthly Shipment Volume & Delivered vs Delayed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Monthly Shipment Volume
              </h2>
              <p className="text-xs text-slate-500">
                Total freight movements processed per month
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.monthlyVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="total" name="Total Shipments" fill="#0B1F3A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Delivered vs. Delayed Shipments
              </h2>
              <p className="text-xs text-slate-500">
                Monthly completion reliability comparison
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.monthlyVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="delivered" name="Delivered" fill="#0D9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delayed" name="Delayed / Hold" fill="#E11D48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Performance Trend, Warehouse Distribution, Delay Causes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Delivery Performance Trends */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Delivery Performance Trend
            </h2>
            <p className="text-xs text-slate-500">
              On-time delivery % vs. SLA target
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.performanceTrend}>
                <defs>
                  <linearGradient id="otdFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748B" }} unit="%" />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <ReferenceLine
                  y={summary.performanceTrend[0]?.slaTarget || 88}
                  stroke="#0D9488"
                  strokeDasharray="4 4"
                  label={{ value: "SLA", position: "right", fontSize: 10, fill: "#0D9488" }}
                />
                <Area
                  type="monotone"
                  dataKey="onTimeRate"
                  name="On-Time %"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="url(#otdFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Warehouse Inventory Distribution */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Warehouse Inventory Distribution
            </h2>
            <p className="text-xs text-slate-500">
              Available units across distribution hubs
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.warehouseDistribution.map((w) => ({
                  ...w,
                  shortName: w.warehouse.replace(/ Distribution Center| Facility| Hub/g, ""),
                }))}
                layout="vertical"
                margin={{ left: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  width={105}
                  tick={{ fontSize: 11, fill: "#334155" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="units" name="Units in Stock" fill="#0D9488" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Causes of Delivery Delays */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Top Causes of Delivery Delays
            </h2>
            <p className="text-xs text-slate-500">
              Root-cause share across delayed shipments
            </p>
          </div>
          {summary.delayCauses.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-500">
              Zero delayed shipments recorded.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={summary.delayCauses}
                    dataKey="count"
                    nameKey="cause"
                    cx="50%"
                    cy="46%"
                    innerRadius={45}
                    outerRadius={76}
                    paddingAngle={2}
                  >
                    {summary.delayCauses.map((_, idx) => (
                      <Cell key={idx} fill={DELAY_COLORS[idx % DELAY_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid #E2E8F0",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* AI Operational Insights + Critical Alerts + Low Stock Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* AI Operational Insights */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-blue-50 p-1.5 text-[#2563EB]">
                <Sparkles className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                AI Operational Insights
              </h2>
            </div>
            <Link href="/assistant" className="text-xs font-medium text-[#2563EB] hover:underline">
              Ask AI
            </Link>
          </div>
          <div className="space-y-3">
            {summary.aiInsights.map((insight) => (
              <div
                key={insight.id}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#2563EB]">
                    {insight.category}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      insight.impact === "High"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-teal-100 text-teal-700"
                    }`}
                  >
                    {insight.impact} Impact
                  </span>
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900">
                  {insight.title}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {insight.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Critical Shipment Alerts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-rose-50 p-1.5 text-rose-600">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                Critical Shipment Alerts
              </h2>
            </div>
            <Link href="/delays" className="text-xs font-medium text-[#2563EB] hover:underline">
              Delay Analytics
            </Link>
          </div>
          {summary.criticalAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-slate-500">
              <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500" />
              No critical shipment alerts right now.
            </div>
          ) : (
            <div className="space-y-3">
              {summary.criticalAlerts.map((alert) => (
                <Link
                  key={alert.id}
                  href={`/shipments/${encodeURIComponent(alert.shipmentId)}`}
                  className="block rounded-lg border border-slate-200 p-3 transition hover:border-blue-300 hover:bg-blue-50/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {alert.title}
                    </span>
                    <StatusBadge
                      status={alert.severity === "critical" ? "Critical" : "Warning"}
                    />
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-500">
                    {alert.route}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{alert.detail}</p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Low-Stock Inventory Alerts */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-amber-50 p-1.5 text-amber-600">
                <Boxes className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                Low-Stock Inventory Alerts
              </h2>
            </div>
            <Link href="/inventory" className="text-xs font-medium text-[#2563EB] hover:underline">
              Manage Stock
            </Link>
          </div>
          {summary.lowStockAlerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-slate-500">
              <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500" />
              All SKUs above minimum safety thresholds.
            </div>
          ) : (
            <div className="space-y-2.5">
              {summary.lowStockAlerts.slice(0, 5).map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {item.productName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {item.productId} · {item.warehouseLocation}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-rose-600 tabular-nums">
                      {item.availableQuantity} / {item.minimumStockLevel}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Reorder +{item.reorderQuantity}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Shipments Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Shipments</h2>
            <p className="text-xs text-slate-500">
              Latest freight dispatches across global &amp; domestic lanes
            </p>
          </div>
          <Link
            href="/shipments"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
          >
            View All Shipments
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Shipment ID</th>
                <th className="px-5 py-3 font-semibold">Route</th>
                <th className="px-5 py-3 font-semibold">Carrier &amp; Mode</th>
                <th className="px-5 py-3 font-semibold">Expected</th>
                <th className="px-5 py-3 font-semibold">Cost</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.recentShipments.map((s) => (
                <tr key={s.shipmentId} className="transition hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-[#2563EB]">
                    <Link
                      href={`/shipments/${encodeURIComponent(s.shipmentId)}`}
                      className="hover:underline"
                    >
                      {s.shipmentId}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">
                    {s.origin} → {s.destination}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {s.carrier} · <span className="text-slate-400">{s.transportMode}</span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                    {s.expectedDeliveryDate}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-slate-800 tabular-nums">
                    ${s.totalShippingCost.toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
