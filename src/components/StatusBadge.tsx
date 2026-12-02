import React from "react";

const STATUS_STYLES: Record<string, string> = {
  Delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Compliant: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Indexed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Processed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Pass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Healthy: "bg-emerald-50 text-emerald-700 border-emerald-200",

  "In Transit": "bg-blue-50 text-blue-700 border-blue-200",
  "Out for Delivery": "bg-teal-50 text-teal-700 border-teal-200",
  "Pending Dispatch": "bg-slate-100 text-slate-700 border-slate-200",
  Processing: "bg-blue-50 text-blue-700 border-blue-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",

  "Attention Required": "bg-amber-50 text-amber-700 border-amber-200",
  Warning: "bg-amber-50 text-amber-700 border-amber-200",
  "Low Stock": "bg-amber-50 text-amber-700 border-amber-200",

  Delayed: "bg-rose-50 text-rose-700 border-rose-200",
  "Customs Hold": "bg-rose-50 text-rose-700 border-rose-200",
  "Non-Compliant": "bg-rose-50 text-rose-700 border-rose-200",
  Critical: "bg-rose-50 text-rose-700 border-rose-200",
  Fail: "bg-rose-50 text-rose-700 border-rose-200",
  Failed: "bg-rose-50 text-rose-700 border-rose-200",
  Error: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusBadge({
  status,
  className = "",
}: {
  status: string;
  className?: string;
}) {
  const style =
    STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {status}
    </span>
  );
}
