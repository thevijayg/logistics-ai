"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Edit3,
  Eye,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Shipment,
  ShipmentStatus,
  ShipmentValidationResult,
  TransportMode,
} from "@/types/logistics";

type EnrichedShipment = Shipment & { validation?: ShipmentValidationResult };

const STATUSES: ShipmentStatus[] = [
  "Pending Dispatch",
  "In Transit",
  "Out for Delivery",
  "Delivered",
  "Delayed",
  "Customs Hold",
];

const MODES: TransportMode[] = [
  "Road Freight",
  "Air Freight",
  "Ocean Freight",
  "Rail",
];

const EMPTY_FORM: Partial<Shipment> = {
  shipmentId: "",
  origin: "",
  destination: "",
  carrier: "FedEx Freight",
  shipmentDate: "2026-12-02",
  expectedDeliveryDate: "2026-12-06",
  actualDeliveryDate: "",
  status: "In Transit",
  transportMode: "Road Freight",
  productCategory: "Industrial Sensors",
  quantity: 100,
  totalShippingCost: 2400,
  delayReason: "",
  eWayBillNumber: "",
  hsCode: "",
  notes: "",
};

export default function ShipmentsPage() {
  const [shipments, setShipments] = useState<EnrichedShipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [destinationFilter, setDestinationFilter] = useState("All");
  const [onlyDelayed, setOnlyDelayed] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Shipment>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadShipments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/shipments", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load shipments");
      const data = await res.json();
      setShipments(data.shipments || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shipments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShipments();
  }, [loadShipments]);

  const destinations = useMemo(() => {
    return Array.from(new Set(shipments.map((s) => s.destination))).sort();
  }, [shipments]);

  const filtered = useMemo(() => {
    return shipments.filter((s) => {
      const matchSearch =
        !search.trim() ||
        s.shipmentId.toLowerCase().includes(search.toLowerCase()) ||
        s.origin.toLowerCase().includes(search.toLowerCase()) ||
        s.carrier.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === "All" || s.status === statusFilter;
      const matchDest =
        destinationFilter === "All" || s.destination === destinationFilter;
      const matchDelayed = !onlyDelayed || Boolean(s.validation?.isDelayed);
      return matchSearch && matchStatus && matchDest && matchDelayed;
    });
  }, [shipments, search, statusFilter, destinationFilter, onlyDelayed]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      shipmentId: `SHP-2026-${Math.floor(1030 + Math.random() * 8900)}`,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (s: EnrichedShipment) => {
    setEditingId(s.shipmentId);
    setForm({
      ...s,
      actualDeliveryDate: s.actualDeliveryDate || "",
      delayReason: s.delayReason || "",
      eWayBillNumber: s.eWayBillNumber || "",
      hsCode: s.hsCode || "",
      notes: s.notes || "",
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        actualDeliveryDate: form.actualDeliveryDate || null,
        quantity: Number(form.quantity),
        totalShippingCost: Number(form.totalShippingCost),
      };

      const res = editingId
        ? await fetch(`/api/shipments/${encodeURIComponent(editingId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/shipments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save shipment");

      setModalOpen(false);
      await loadShipments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/shipments/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete shipment");
      await loadShipments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const delayedTotal = shipments.filter((s) => s.validation?.isDelayed).length;
  const nonCompliantCount = shipments.filter(
    (s) => s.validation?.overallStatus === "Non-Compliant"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
            Shipment Management &amp; Validation
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Track freight corridors, manage delivery timelines, identify delayed shipments, and validate E-Way Bill compliance.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Shipment
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Tracked Shipments</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {shipments.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Delayed / SLA At-Risk</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-1 text-2xl font-semibold text-rose-600 tabular-nums">
            {delayedTotal}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Documentation Non-Compliant</span>
            <ShieldCheck className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1 text-2xl font-semibold text-amber-600 tabular-nums">
            {nonCompliantCount}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:w-72">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Shipment ID, origin, carrier..."
            className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-9 text-xs text-slate-800 focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="All">All Statuses</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={destinationFilter}
            onChange={(e) => setDestinationFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
          >
            <option value="All">All Destinations</option>
            {destinations.map((dest) => (
              <option key={dest} value={dest}>
                {dest}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyDelayed(!onlyDelayed)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              onlyDelayed
                ? "border-rose-300 bg-rose-50 text-rose-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Delayed Only ({delayedTotal})
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading shipments...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No shipments match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Shipment ID</th>
                  <th className="px-4 py-3 font-semibold">Origin → Destination</th>
                  <th className="px-4 py-3 font-semibold">Carrier / Mode</th>
                  <th className="px-4 py-3 font-semibold">Dates (Ship / ETA / Act)</th>
                  <th className="px-4 py-3 font-semibold">Qty &amp; Cost</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Doc Validation</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.shipmentId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-semibold text-[#2563EB]">
                      <Link
                        href={`/shipments/${encodeURIComponent(s.shipmentId)}`}
                        className="hover:underline"
                      >
                        {s.shipmentId}
                      </Link>
                      <div className="text-[11px] font-normal text-slate-500">
                        {s.productCategory}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-800">
                      <div className="font-medium">{s.origin}</div>
                      <div className="text-[11px] text-slate-500">→ {s.destination}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      <div>{s.carrier}</div>
                      <div className="text-[11px] text-slate-400">{s.transportMode}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                      <div>Ship: {s.shipmentDate}</div>
                      <div>ETA: {s.expectedDeliveryDate}</div>
                      <div className="text-[11px] text-slate-400">
                        Act: {s.actualDeliveryDate || "Pending"}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums">
                      <div className="font-medium text-slate-800">
                        ${s.totalShippingCost.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500">{s.quantity} units</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={s.status} />
                      {s.validation?.isDelayed && (
                        <div className="mt-1 text-[10px] font-semibold text-rose-600">
                          +{s.validation.delayDays}d delay
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {s.validation && (
                        <StatusBadge status={s.validation.overallStatus} />
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/shipments/${encodeURIComponent(s.shipmentId)}`}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="View details & timeline"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit shipment"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s.shipmentId)}
                          className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete shipment"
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                {editingId ? `Edit Shipment ${editingId}` : "Add New Shipment"}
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
                <label className="text-xs font-medium text-slate-700">Shipment ID</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingId)}
                  value={form.shipmentId || ""}
                  onChange={(e) => setForm({ ...form, shipmentId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Carrier</label>
                <input
                  type="text"
                  required
                  value={form.carrier || ""}
                  onChange={(e) => setForm({ ...form, carrier: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Origin</label>
                <input
                  type="text"
                  required
                  value={form.origin || ""}
                  onChange={(e) => setForm({ ...form, origin: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Destination</label>
                <input
                  type="text"
                  required
                  value={form.destination || ""}
                  onChange={(e) => setForm({ ...form, destination: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Shipment Date</label>
                <input
                  type="date"
                  required
                  value={form.shipmentDate || ""}
                  onChange={(e) => setForm({ ...form, shipmentDate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Expected Delivery Date</label>
                <input
                  type="date"
                  required
                  value={form.expectedDeliveryDate || ""}
                  onChange={(e) =>
                    setForm({ ...form, expectedDeliveryDate: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Actual Delivery Date (Optional)
                </label>
                <input
                  type="date"
                  value={form.actualDeliveryDate || ""}
                  onChange={(e) =>
                    setForm({ ...form, actualDeliveryDate: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Status</label>
                <select
                  value={form.status || "In Transit"}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as ShipmentStatus })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Transport Mode</label>
                <select
                  value={form.transportMode || "Road Freight"}
                  onChange={(e) =>
                    setForm({ ...form, transportMode: e.target.value as TransportMode })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  {MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Product Category</label>
                <input
                  type="text"
                  required
                  value={form.productCategory || ""}
                  onChange={(e) => setForm({ ...form, productCategory: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Quantity (Units)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.quantity ?? 1}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  Total Shipping Cost (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.totalShippingCost ?? 0}
                  onChange={(e) =>
                    setForm({ ...form, totalShippingCost: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">
                  E-Way Bill Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. EWB-88121600"
                  value={form.eWayBillNumber || ""}
                  onChange={(e) => setForm({ ...form, eWayBillNumber: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">HS Tariff Code</label>
                <input
                  type="text"
                  placeholder="e.g. 8542.31"
                  value={form.hsCode || ""}
                  onChange={(e) => setForm({ ...form, hsCode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-slate-700">
                  Delay Reason (if applicable)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Customs Inspection, Weather Disruption, Carrier Capacity"
                  value={form.delayReason || ""}
                  onChange={(e) => setForm({ ...form, delayReason: e.target.value })}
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
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Create Shipment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
