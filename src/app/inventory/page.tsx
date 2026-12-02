"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Boxes,
  DollarSign,
  Edit3,
  Loader2,
  PackagePlus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StatusBadge } from "@/components/StatusBadge";
import { InventoryItem } from "@/types/logistics";

const QUICK_AI_QUESTIONS = [
  "Which products are running low?",
  "Which warehouse has the highest inventory?",
  "Which items need replenishment?",
  "What is the estimated inventory value?",
];

const EMPTY_SKU: Partial<InventoryItem> = {
  productId: "",
  productName: "",
  category: "Industrial Sensors",
  warehouseLocation: "Chicago Central Hub",
  availableQuantity: 50,
  minimumStockLevel: 100,
  reorderQuantity: 200,
  unitPrice: 75,
};

export default function InventoryPage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState("All");
  const [healthFilter, setHealthFilter] = useState<"All" | "Low Stock" | "Healthy">("All");

  // AI Inventory Query State
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    answer: string;
    highlights: { label: string; value: string }[];
    items: InventoryItem[];
    providerUsed: string;
  } | null>(null);

  // Add/Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<InventoryItem>>(EMPTY_SKU);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/inventory", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load inventory");
      const data = await res.json();
      setInventory(data.inventory || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const warehouses = useMemo(
    () => Array.from(new Set(inventory.map((i) => i.warehouseLocation))).sort(),
    [inventory]
  );

  const getHealth = (item: InventoryItem) => {
    if (item.availableQuantity < item.minimumStockLevel * 0.6) return "Critical";
    if (item.availableQuantity <= item.minimumStockLevel) return "Low Stock";
    return "Healthy";
  };

  const filtered = useMemo(() => {
    return inventory.filter((item) => {
      const matchSearch =
        !search.trim() ||
        item.productId.toLowerCase().includes(search.toLowerCase()) ||
        item.productName.toLowerCase().includes(search.toLowerCase()) ||
        item.category.toLowerCase().includes(search.toLowerCase());
      const matchWh =
        warehouseFilter === "All" || item.warehouseLocation === warehouseFilter;
      const health = getHealth(item);
      const matchHealth =
        healthFilter === "All" ||
        (healthFilter === "Low Stock" && health !== "Healthy") ||
        (healthFilter === "Healthy" && health === "Healthy");
      return matchSearch && matchWh && matchHealth;
    });
  }, [inventory, search, warehouseFilter, healthFilter]);

  const stats = useMemo(() => {
    const totalUnits = inventory.reduce((s, i) => s + i.availableQuantity, 0);
    const totalValue = inventory.reduce(
      (s, i) => s + i.availableQuantity * i.unitPrice,
      0
    );
    const lowStockItems = inventory.filter(
      (i) => i.availableQuantity <= i.minimumStockLevel
    );
    const reorderSpend = lowStockItems.reduce(
      (s, i) => s + i.reorderQuantity * i.unitPrice,
      0
    );
    return { totalUnits, totalValue, lowStockItems, reorderSpend };
  }, [inventory]);

  const chartData = useMemo(() => {
    const map = new Map<string, { warehouse: string; units: number; valueK: number }>();
    for (const item of inventory) {
      const short = item.warehouseLocation.replace(
        / Distribution Center| Facility| Hub/g,
        ""
      );
      const cur = map.get(short) || { warehouse: short, units: 0, valueK: 0 };
      cur.units += item.availableQuantity;
      cur.valueK = Number(
        (cur.valueK + (item.availableQuantity * item.unitPrice) / 1000).toFixed(1)
      );
      map.set(short, cur);
    }
    return [...map.values()];
  }, [inventory]);

  const askInventoryAi = async (q?: string) => {
    const question = (q ?? aiQuestion).trim();
    if (!question || aiLoading) return;
    setAiLoading(true);
    if (q) setAiQuestion(q);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "query", question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed");
      setAiResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Inventory query failed");
    } finally {
      setAiLoading(false);
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_SKU,
      productId: `SKU-LG-${Math.floor(200 + Math.random() * 799)}`,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditingId(item.productId);
    setForm({ ...item });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/inventory", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save SKU");
      setModalOpen(false);
      await loadInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save SKU");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (productId: string) => {
    try {
      const res = await fetch(
        `/api/inventory?productId=${encodeURIComponent(productId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Delete failed");
      await loadInventory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
            Warehouse Inventory Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Monitor stock levels across regional hubs, detect low-stock SKUs, and query live inventory metrics with AI.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
        >
          <PackagePlus className="h-4 w-4" />
          Add Inventory SKU
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total SKUs Tracked</span>
            <Boxes className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {inventory.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {stats.totalUnits.toLocaleString()} total units
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Estimated Inventory Value</span>
            <DollarSign className="h-4 w-4 text-[#0D9488]" />
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            ${Math.round(stats.totalValue).toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Across {warehouses.length} distribution hubs
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Low-Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-rose-600 tabular-nums">
            {stats.lowStockItems.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            At or below minimum safety stock
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Recommended Reorder Spend</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            ${Math.round(stats.reorderSpend).toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            To replenish all flagged SKUs
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* AI Inventory Query + Warehouse Distribution Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* AI Inventory Query Panel */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-blue-50 p-1.5 text-[#2563EB]">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                AI Inventory Analyst
              </h2>
              <p className="text-xs text-slate-500">
                Ask natural-language questions against real-time warehouse stock
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_AI_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askInventoryAi(q)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askInventoryAi();
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Ask about low stock, warehouse value, or reorder items..."
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#2563EB] focus:outline-none"
            />
            <button
              type="submit"
              disabled={aiLoading || !aiQuestion.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {aiLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Ask
            </button>
          </form>

          {aiResult && (
            <div className="mt-4 flex-1 rounded-lg border border-blue-100 bg-blue-50/40 p-3.5 text-xs">
              <div className="text-[10px] font-semibold text-[#2563EB] uppercase">
                Answer ({aiResult.providerUsed})
              </div>
              <p className="mt-1 leading-relaxed text-slate-800 whitespace-pre-wrap">
                {aiResult.answer}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {aiResult.highlights.map((h) => (
                  <div
                    key={h.label}
                    className="rounded-md border border-slate-200 bg-white p-2"
                  >
                    <div className="text-[10px] text-slate-500">{h.label}</div>
                    <div className="text-xs font-semibold text-slate-900">{h.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Warehouse Distribution Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Warehouse Units &amp; Valuation ($k)
            </h2>
            <p className="text-xs text-slate-500">
              Stock concentration by distribution center
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="warehouse" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="units" name="Available Units" fill="#0B1F3A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="valueK" name="Value ($k)" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Reorder Suggestions Banner */}
      {stats.lowStockItems.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Automated Reorder Suggestions ({stats.lowStockItems.length} SKUs Below Minimum Level)
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {stats.lowStockItems.map((item) => (
              <div
                key={item.productId}
                className="flex items-center justify-between rounded-lg border border-amber-200 bg-white p-3 text-xs"
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate font-semibold text-slate-900">
                    {item.productName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {item.productId} · {item.warehouseLocation}
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-rose-600">
                    On hand: {item.availableQuantity} (Min: {item.minimumStockLevel})
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold text-[#2563EB]">
                    +{item.reorderQuantity} units
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    ${(item.reorderQuantity * item.unitPrice).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inventory Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU ID, product, category..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-9 text-xs focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
            >
              <option value="All">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
            {(["All", "Low Stock", "Healthy"] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHealthFilter(h)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  healthFilter === h
                    ? "bg-[#0B1F3A] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading inventory...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product ID</th>
                  <th className="px-4 py-3 font-semibold">Product Name</th>
                  <th className="px-4 py-3 font-semibold">Warehouse Location</th>
                  <th className="px-4 py-3 font-semibold">Available / Min</th>
                  <th className="px-4 py-3 font-semibold">Reorder Qty</th>
                  <th className="px-4 py-3 font-semibold">Unit Price</th>
                  <th className="px-4 py-3 font-semibold">Stock Status</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const health = getHealth(item);
                  return (
                    <tr key={item.productId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-semibold text-[#2563EB]">
                        {item.productId}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">{item.productName}</div>
                        <div className="text-[11px] text-slate-400">{item.category}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {item.warehouseLocation}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <span
                          className={`font-semibold ${
                            health !== "Healthy" ? "text-rose-600" : "text-slate-900"
                          }`}
                        >
                          {item.availableQuantity}
                        </span>{" "}
                        <span className="text-slate-400">/ {item.minimumStockLevel}</span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 tabular-nums">
                        {item.reorderQuantity}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800 tabular-nums">
                        ${item.unitPrice.toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={health} />
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 tabular-nums">
                        {item.lastUpdated}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Edit SKU"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.productId)}
                            className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Delete SKU"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                {editingId ? `Update SKU ${editingId}` : "Add New Inventory Item"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-700">Product ID</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingId)}
                  value={form.productId || ""}
                  onChange={(e) => setForm({ ...form, productId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Category</label>
                <input
                  type="text"
                  required
                  value={form.category || ""}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">Product Name</label>
                <input
                  type="text"
                  required
                  value={form.productName || ""}
                  onChange={(e) => setForm({ ...form, productName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">
                  Warehouse Location
                </label>
                <input
                  type="text"
                  required
                  value={form.warehouseLocation || ""}
                  onChange={(e) => setForm({ ...form, warehouseLocation: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Available Quantity
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.availableQuantity ?? 0}
                  onChange={(e) =>
                    setForm({ ...form, availableQuantity: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Minimum Stock Level
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.minimumStockLevel ?? 1}
                  onChange={(e) =>
                    setForm({ ...form, minimumStockLevel: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Reorder Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.reorderQuantity ?? 1}
                  onChange={(e) =>
                    setForm({ ...form, reorderQuantity: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Unit Price (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={form.unitPrice ?? 0}
                  onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : editingId ? "Save SKU" : "Add SKU"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
