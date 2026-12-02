"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  ShieldAlert,
  Truck,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { Shipment, ShipmentValidationResult } from "@/types/logistics";

export default function ShipmentDetailPage() {
  const params = useParams<{ id: string }>();
  const shipmentId = decodeURIComponent(params.id || "");
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [validation, setValidation] = useState<ShipmentValidationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/shipments/${encodeURIComponent(shipmentId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Shipment not found");
      setShipment(data.shipment);
      setValidation(data.validation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shipment");
    } finally {
      setLoading(false);
    }
  }, [shipmentId]);

  useEffect(() => {
    if (shipmentId) loadDetail();
  }, [shipmentId, loadDetail]);

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading shipment record &amp; compliance validation...
      </div>
    );
  }

  if (error || !shipment) {
    return (
      <div className="space-y-4">
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Shipments
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          {error || "Shipment not found"}
        </div>
      </div>
    );
  }

  const timelineEvents =
    shipment.events && shipment.events.length > 0
      ? shipment.events
      : [
          {
            id: "gen-1",
            timestamp: `${shipment.shipmentDate} 08:00`,
            location: shipment.origin,
            status: "Dispatched",
            description: `Tendered to ${shipment.carrier} (${shipment.transportMode}).`,
            completed: true,
          },
          {
            id: "gen-2",
            timestamp: shipment.actualDeliveryDate
              ? `${shipment.actualDeliveryDate} 14:30`
              : `${shipment.expectedDeliveryDate} (ETA)`,
            location: shipment.destination,
            status: shipment.status,
            description: shipment.delayReason
              ? `Current exception: ${shipment.delayReason}`
              : shipment.actualDeliveryDate
              ? "Delivery confirmed at destination hub."
              : "Scheduled arrival at destination facility.",
            completed: shipment.status === "Delivered",
          },
        ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/shipments"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Shipment Management
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-[#0B1F3A]">
              {shipment.shipmentId}
            </h1>
            <StatusBadge status={shipment.status} />
            {validation && <StatusBadge status={validation.overallStatus} />}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {shipment.origin} → {shipment.destination} via {shipment.carrier} ({shipment.transportMode})
          </p>
        </div>

        <Link
          href="/assistant"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Bot className="h-4 w-4 text-teal-300" />
          Ask AI About {shipment.shipmentId}
        </Link>
      </div>

      {/* Metadata Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Product &amp; Quantity</div>
          <div className="mt-1 text-sm font-semibold text-slate-900">
            {shipment.productCategory}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {shipment.quantity} units
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Total Shipping Cost</div>
          <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
            ${shipment.totalShippingCost.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            E-Way Bill: {shipment.eWayBillNumber || "Missing"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Schedule Dates</div>
          <div className="mt-1 text-xs font-medium text-slate-800 tabular-nums">
            Dispatched: {shipment.shipmentDate}
          </div>
          <div className="text-xs font-medium text-slate-800 tabular-nums">
            Expected: {shipment.expectedDeliveryDate}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            Actual: {shipment.actualDeliveryDate || "Pending"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs text-slate-500">Documentation Score</div>
          <div className="mt-1 text-lg font-semibold text-[#2563EB] tabular-nums">
            {validation ? `${validation.score} / 100` : "—"}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            HS Code: {shipment.hsCode || "N/A"}
          </div>
        </div>
      </div>

      {/* Main 2-column Timeline + Compliance Validation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Status Timeline */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Delivery History &amp; Status Timeline
            </h2>
          </div>

          <div className="relative space-y-5 pl-6 before:absolute before:top-2 before:bottom-2 before:left-2.5 before:w-px before:bg-slate-200">
            {timelineEvents.map((evt) => (
              <div key={evt.id} className="relative">
                <span
                  className={`absolute top-1 -left-6 flex h-5 w-5 items-center justify-center rounded-full border ${
                    evt.completed
                      ? "border-teal-500 bg-teal-50 text-teal-600"
                      : "border-amber-400 bg-amber-50 text-amber-600"
                  }`}
                >
                  {evt.completed ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    {evt.status}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {evt.timestamp}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[#2563EB]">
                  <MapPin className="h-3 w-3" />
                  {evt.location}
                </div>
                <p className="mt-1 text-xs text-slate-600">{evt.description}</p>
              </div>
            ))}
          </div>

          {shipment.notes && (
            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Operational Notes: </span>
              {shipment.notes}
            </div>
          )}
        </div>

        {/* Documentation Validation */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#0D9488]" />
              <h2 className="text-sm font-semibold text-slate-900">
                Shipment Documentation Validation
              </h2>
            </div>
            {validation && <StatusBadge status={validation.overallStatus} />}
          </div>

          {validation && (
            <div className="space-y-3">
              {validation.checks.map((chk, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {chk.status === "Pass" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : chk.status === "Warning" ? (
                        <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-slate-900">
                        {chk.field}
                      </span>
                    </div>
                    <StatusBadge status={chk.status} />
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-slate-500">
                    Rule: {chk.rule}
                  </div>
                  <p className="mt-1 text-xs text-slate-700">{chk.message}</p>
                </div>
              ))}

              <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
                <AlertCircle className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                <span>
                  Validated against indexed regulatory knowledge: {validation.referenceDocument}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
