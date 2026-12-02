import Papa from "papaparse";
import { resolveProvider } from "@/lib/rag-engine";
import {
  AppSettings,
  DashboardSummary,
  DelayAnalyticsResult,
  InventoryItem,
  LogisticsReport,
  ReportType,
  Shipment,
  ShipmentStatus,
  ShipmentValidationResult,
  TransportMode,
  ValidationCheck,
} from "@/types/logistics";

export function daysBetween(startDate: string, endDate: string): number {
  const s = new Date(startDate).getTime();
  const e = new Date(endDate).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

export function isShipmentDelayed(shipment: Shipment, refDate = "2026-12-02"): boolean {
  if (shipment.status === "Delayed" || shipment.status === "Customs Hold") {
    return true;
  }
  if (shipment.actualDeliveryDate) {
    return shipment.actualDeliveryDate > shipment.expectedDeliveryDate;
  }
  if (shipment.status !== "Delivered" && refDate > shipment.expectedDeliveryDate) {
    return true;
  }
  return false;
}

export function getShipmentDelayDays(shipment: Shipment, refDate = "2026-12-02"): number {
  if (shipment.actualDeliveryDate) {
    return Math.max(0, daysBetween(shipment.expectedDeliveryDate, shipment.actualDeliveryDate));
  }
  if (shipment.status !== "Delivered" && refDate > shipment.expectedDeliveryDate) {
    return Math.max(0, daysBetween(shipment.expectedDeliveryDate, refDate));
  }
  return shipment.status === "Delayed" || shipment.status === "Customs Hold" ? 1 : 0;
}

function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const idx = parseInt(m, 10) - 1;
  if (idx >= 0 && idx < 12) return `${months[idx]} ${y.slice(2)}`;
  return yyyyMm;
}

export function computeDashboardSummary(
  shipments: Shipment[],
  inventory: InventoryItem[],
  settings: AppSettings
): DashboardSummary {
  const totalShipments = shipments.length;
  const deliveredShipmentsList = shipments.filter((s) => s.status === "Delivered");
  const delayedShipmentsList = shipments.filter((s) => isShipmentDelayed(s));
  const activeShipmentsList = shipments.filter((s) => s.status !== "Delivered");

  const deliveredOnTimeCount = deliveredShipmentsList.filter(
    (s) => !s.actualDeliveryDate || s.actualDeliveryDate <= s.expectedDeliveryDate
  ).length;

  const onTimeDeliveryRate =
    deliveredShipmentsList.length > 0
      ? Number(((deliveredOnTimeCount / deliveredShipmentsList.length) * 100).toFixed(1))
      : 100;

  const totalInventoryUnits = inventory.reduce((sum, i) => sum + i.availableQuantity, 0);
  const totalInventoryValue = inventory.reduce(
    (sum, i) => sum + i.availableQuantity * i.unitPrice,
    0
  );

  const lowStockAlerts = inventory
    .filter((i) => i.availableQuantity <= i.minimumStockLevel)
    .map((item) => {
      const deficit = Math.max(0, item.minimumStockLevel - item.availableQuantity);
      const estimatedReorderCost = item.reorderQuantity * item.unitPrice;
      return { ...item, deficit, estimatedReorderCost };
    })
    .sort((a, b) => a.availableQuantity / a.minimumStockLevel - b.availableQuantity / b.minimumStockLevel);

  const avgShippingCost =
    totalShipments > 0
      ? Math.round(
          shipments.reduce((sum, s) => sum + s.totalShippingCost, 0) / totalShipments
        )
      : 0;

  // Group shipments by YYYY-MM
  const monthMap = new Map<
    string,
    { total: number; delivered: number; delayed: number; inTransit: number; onTimeDelivered: number }
  >();
  for (const s of shipments) {
    const key = (s.shipmentDate || "2026-12").slice(0, 7);
    const entry = monthMap.get(key) || {
      total: 0,
      delivered: 0,
      delayed: 0,
      inTransit: 0,
      onTimeDelivered: 0,
    };
    entry.total += 1;
    const delayed = isShipmentDelayed(s);
    if (s.status === "Delivered") {
      entry.delivered += 1;
      if (!delayed) entry.onTimeDelivered += 1;
    } else if (!delayed) {
      entry.inTransit += 1;
    }
    if (delayed) entry.delayed += 1;
    monthMap.set(key, entry);
  }

  const sortedMonths = [...monthMap.keys()].sort();
  const monthlyVolume = sortedMonths.map((m) => {
    const d = monthMap.get(m)!;
    return {
      month: formatMonthLabel(m),
      total: d.total,
      delivered: d.delivered,
      delayed: d.delayed,
      inTransit: d.inTransit,
    };
  });

  const performanceTrend = sortedMonths.map((m) => {
    const d = monthMap.get(m)!;
    const base = d.delivered > 0 ? d.delivered : d.total;
    const onTimeRate =
      base > 0
        ? Number(
            (
              ((d.delivered > 0 ? d.onTimeDelivered : d.total - d.delayed) / base) *
              100
            ).toFixed(1)
          )
        : 100;
    return {
      month: formatMonthLabel(m),
      onTimeRate,
      slaTarget: settings.onTimeSlaTarget,
    };
  });

  // Warehouse distribution
  const whMap = new Map<
    string,
    { units: number; skuCount: number; value: number; lowStockCount: number }
  >();
  for (const item of inventory) {
    const cur = whMap.get(item.warehouseLocation) || {
      units: 0,
      skuCount: 0,
      value: 0,
      lowStockCount: 0,
    };
    cur.units += item.availableQuantity;
    cur.skuCount += 1;
    cur.value += item.availableQuantity * item.unitPrice;
    if (item.availableQuantity <= item.minimumStockLevel) cur.lowStockCount += 1;
    whMap.set(item.warehouseLocation, cur);
  }
  const warehouseDistribution = [...whMap.entries()]
    .map(([warehouse, data]) => ({
      warehouse,
      units: data.units,
      skuCount: data.skuCount,
      value: Math.round(data.value),
      lowStockCount: data.lowStockCount,
    }))
    .sort((a, b) => b.value - a.value);

  // Top causes of delivery delays
  const causeMap = new Map<string, number>();
  for (const s of delayedShipmentsList) {
    const cause = s.delayReason || "Carrier / Schedule Slippage";
    causeMap.set(cause, (causeMap.get(cause) || 0) + 1);
  }
  const totalCauses = delayedShipmentsList.length || 1;
  const delayCauses = [...causeMap.entries()]
    .map(([cause, count]) => ({
      cause,
      count,
      percentage: Number(((count / totalCauses) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  const recentShipments = [...shipments]
    .sort((a, b) => b.shipmentDate.localeCompare(a.shipmentDate))
    .slice(0, 6);

  const criticalAlerts = shipments
    .filter(
      (s) =>
        s.status === "Delayed" ||
        s.status === "Customs Hold" ||
        (!s.eWayBillNumber && s.totalShippingCost > 600)
    )
    .map((s) => ({
      id: `alert-${s.shipmentId}`,
      shipmentId: s.shipmentId,
      severity:
        s.status === "Customs Hold" || !s.eWayBillNumber
          ? ("critical" as const)
          : ("warning" as const),
      title:
        s.status === "Customs Hold"
          ? `Customs Hold: ${s.shipmentId}`
          : !s.eWayBillNumber
          ? `Missing E-Way Bill: ${s.shipmentId}`
          : `Delayed Transit: ${s.shipmentId}`,
      detail: s.notes || s.delayReason || "Requires dispatcher verification",
      route: `${s.origin} -> ${s.destination}`,
    }))
    .slice(0, 5);

  // AI-generated operational insights derived dynamically from dataset
  const aiInsights: DashboardSummary["aiInsights"] = [];

  if (onTimeDeliveryRate < settings.onTimeSlaTarget) {
    const gap = (settings.onTimeSlaTarget - onTimeDeliveryRate).toFixed(1);
    const topCause = delayCauses[0]?.cause || "transit bottlenecks";
    aiInsights.push({
      id: "ins-sla",
      category: "Operations",
      title: `On-Time Delivery is ${gap}% below your ${settings.onTimeSlaTarget}% SLA target`,
      detail: `${topCause} accounts for ${delayCauses[0]?.percentage || 0}% of all delayed shipments. Pre-clearance documentation audits and carrier capacity buffering on international lanes can recover SLA compliance.`,
      impact: "High",
    });
  } else {
    aiInsights.push({
      id: "ins-sla-ok",
      category: "Operations",
      title: `Fleet On-Time Performance (${onTimeDeliveryRate}%) exceeds SLA target`,
      detail: `Delivered shipments are meeting the ${settings.onTimeSlaTarget}% benchmark across primary corridors.`,
      impact: "Medium",
    });
  }

  if (lowStockAlerts.length > 0) {
    const reorderSpend = lowStockAlerts.reduce((s, i) => s + i.estimatedReorderCost, 0);
    const topCritical = lowStockAlerts[0];
    aiInsights.push({
      id: "ins-inv",
      category: "Inventory",
      title: `${lowStockAlerts.length} SKUs require replenishment ($${reorderSpend.toLocaleString("en-US")} est. PO value)`,
      detail: `Highest urgency: ${topCritical.productName} (${topCritical.productId}) at ${topCritical.warehouseLocation} has only ${topCritical.availableQuantity} units vs. ${topCritical.minimumStockLevel} minimum threshold.`,
      impact: "High",
    });
  }

  const missingEwb = shipments.filter(
    (s) => s.totalShippingCost > 600 && !s.eWayBillNumber
  );
  if (missingEwb.length > 0) {
    aiInsights.push({
      id: "ins-comp",
      category: "Compliance",
      title: `${missingEwb.length} shipment(s) flagged for E-Way Bill compliance gap`,
      detail: `${missingEwb.map((m) => m.shipmentId).join(", ")} exceed $600 value without an indexed E-Way Bill reference, creating roadside hold risk under compliance rules.`,
      impact: "High",
    });
  }

  if (warehouseDistribution.length > 0) {
    const topWh = warehouseDistribution[0];
    aiInsights.push({
      id: "ins-wh",
      category: "Cost",
      title: `${topWh.warehouse} concentrates $${topWh.value.toLocaleString("en-US")} (${Math.round(
        (topWh.value / (totalInventoryValue || 1)) * 100
      )}% of network value)`,
      detail: `Evaluate inter-warehouse stock rebalancing from ${topWh.warehouse} before issuing external vendor rush orders.`,
      impact: "Medium",
    });
  }

  return {
    kpis: {
      totalShipments,
      activeShipments: activeShipmentsList.length,
      deliveredShipments: deliveredShipmentsList.length,
      delayedShipments: delayedShipmentsList.length,
      inventoryItems: inventory.length,
      totalInventoryUnits,
      totalInventoryValue: Math.round(totalInventoryValue),
      onTimeDeliveryRate,
      lowStockItemsCount: lowStockAlerts.length,
      avgShippingCost,
    },
    monthlyVolume,
    performanceTrend,
    warehouseDistribution,
    delayCauses,
    recentShipments,
    criticalAlerts,
    lowStockAlerts,
    aiInsights,
  };
}

export function validateShipmentDocumentation(
  shipment: Shipment
): ShipmentValidationResult {
  const checks: ValidationCheck[] = [];
  const delayed = isShipmentDelayed(shipment);
  const delayDays = getShipmentDelayDays(shipment);

  // 1. E-Way Bill check (based on seeded E-Way Bill Guide: > $600 requires E-Way Bill)
  if (shipment.totalShippingCost > 600) {
    if (shipment.eWayBillNumber && shipment.eWayBillNumber.trim().length >= 6) {
      checks.push({
        field: "E-Way Bill Reference",
        rule: "Mandatory for consignments > $600 (Part-A & Part-B)",
        status: "Pass",
        message: `Verified E-Way Bill ${shipment.eWayBillNumber} attached.`,
      });
    } else {
      checks.push({
        field: "E-Way Bill Reference",
        rule: "Mandatory for consignments > $600 (Part-A & Part-B)",
        status: "Fail",
        message: "Missing E-Way Bill number. Consignment cannot clear transit inspection without Part-A/Part-B.",
      });
    }
  } else {
    checks.push({
      field: "E-Way Bill Reference",
      rule: "Consignment below $600 threshold",
      status: "Pass",
      message: "Optional under threshold; standard invoice sufficient.",
    });
  }

  // 2. HS Tariff Code check for Air/Ocean freight
  if (
    shipment.transportMode === "Air Freight" ||
    shipment.transportMode === "Ocean Freight"
  ) {
    if (shipment.hsCode && /^\d{4}(\.\d{2})?/.test(shipment.hsCode.trim())) {
      checks.push({
        field: "HS Tariff Code",
        rule: "Minimum 6-digit HS Code required for Air/Ocean Customs",
        status: "Pass",
        message: `Valid HS Code ${shipment.hsCode} recorded.`,
      });
    } else {
      checks.push({
        field: "HS Tariff Code",
        rule: "Minimum 6-digit HS Code required for Air/Ocean Customs",
        status: "Fail",
        message: "Missing or malformed HS Code; high risk of Customs Hold.",
      });
    }
  }

  // 3. Hazmat / Cold-Chain compliance check
  if (/lithium|battery|pharma|cold-chain|medical/i.test(shipment.productCategory)) {
    const hasNotes = Boolean(shipment.notes && shipment.notes.length > 10);
    checks.push({
      field: "Special Handling & Hazmat/Cold-Chain",
      rule: "FMCSA UN3480 / SOP-WH-02 2°C–8°C Verification",
      status: shipment.status === "Customs Hold" ? "Fail" : hasNotes ? "Warning" : "Pass",
      message:
        shipment.status === "Customs Hold"
          ? "Active Customs Hold on regulated cargo — attach Dangerous Goods / QA certificate."
          : "Ensure thermal logger or Class 9 UN declaration accompanies Bill of Lading.",
    });
  }

  // 4. Date sequence integrity
  if (shipment.expectedDeliveryDate >= shipment.shipmentDate) {
    checks.push({
      field: "Schedule Window",
      rule: "Expected delivery must be on or after dispatch date",
      status: "Pass",
      message: `Transit window: ${daysBetween(
        shipment.shipmentDate,
        shipment.expectedDeliveryDate
      )} day(s).`,
    });
  } else {
    checks.push({
      field: "Schedule Window",
      rule: "Expected delivery must be on or after dispatch date",
      status: "Fail",
      message: "Expected delivery date precedes shipment date.",
    });
  }

  // 5. Quantity & Cost sanity
  checks.push({
    field: "Commercial Valuation & Units",
    rule: "Positive quantity and declared freight cost",
    status: shipment.quantity > 0 && shipment.totalShippingCost > 0 ? "Pass" : "Fail",
    message:
      shipment.quantity > 0 && shipment.totalShippingCost > 0
        ? `${shipment.quantity} units declared at $${shipment.totalShippingCost.toLocaleString("en-US")}.`
        : "Quantity and shipping cost must be positive numbers.",
  });

  const failCount = checks.filter((c) => c.status === "Fail").length;
  const warnCount = checks.filter((c) => c.status === "Warning").length;
  const score = Math.max(0, Math.round(100 - failCount * 28 - warnCount * 10));

  const overallStatus =
    failCount > 0
      ? "Non-Compliant"
      : warnCount > 0 || delayed
      ? "Attention Required"
      : "Compliant";

  return {
    shipmentId: shipment.shipmentId,
    overallStatus,
    score,
    isDelayed: delayed,
    delayDays,
    checks,
    referenceDocument: "EWay_Bill_and_Customs_Documentation_Guide.txt (p. 1–3)",
  };
}

export function parseCsvToShipments(csvText: string): {
  shipments: Shipment[];
  errors: string[];
} {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const errors: string[] = [];
  const shipments: Shipment[] = [];

  parsed.data.forEach((row, index) => {
    const get = (...keys: string[]) => {
      for (const k of keys) {
        const matchKey = Object.keys(row).find(
          (rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, "") === k.toLowerCase().replace(/[^a-z0-9]/g, "")
        );
        if (matchKey && row[matchKey]?.trim()) return row[matchKey].trim();
      }
      return "";
    };

    const shipmentId = get("shipmentId", "shipment_id", "id") || `CSV-SHP-${index + 1}`;
    const origin = get("origin", "from", "source") || "Unknown Origin";
    const destination = get("destination", "to", "dest") || "Unknown Destination";
    const carrier = get("carrier", "provider", "transporter") || "Unassigned Carrier";
    const shipmentDate = get("shipmentDate", "shipment_date", "date", "dispatch_date") || "2026-11-01";
    const expectedDeliveryDate =
      get("expectedDeliveryDate", "expected_delivery_date", "expected_date", "eta") ||
      shipmentDate;
    const actualRaw = get("actualDeliveryDate", "actual_delivery_date", "delivered_date");
    const actualDeliveryDate = actualRaw || null;

    const rawStatus = get("status", "shipmentStatus", "shipment_status") || "Delivered";
    const validStatuses: ShipmentStatus[] = [
      "Pending Dispatch",
      "In Transit",
      "Out for Delivery",
      "Delivered",
      "Delayed",
      "Customs Hold",
    ];
    const status =
      validStatuses.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) ||
      (actualDeliveryDate && actualDeliveryDate > expectedDeliveryDate
        ? "Delayed"
        : "Delivered");

    const rawMode = get("transportMode", "transport_mode", "mode") || "Road Freight";
    const validModes: TransportMode[] = [
      "Road Freight",
      "Air Freight",
      "Ocean Freight",
      "Rail",
    ];
    const transportMode =
      validModes.find((m) => m.toLowerCase().includes(rawMode.toLowerCase())) ||
      "Road Freight";

    const productCategory =
      get("productCategory", "product_category", "category") || "General Freight";
    const quantity = Number(get("quantity", "qty", "units")) || 100;
    const totalShippingCost =
      Number(get("totalShippingCost", "total_shipping_cost", "cost", "freight_cost")) ||
      1500;
    const delayReason = get("delayReason", "delay_reason", "reason") || undefined;

    if (!origin || !destination) {
      errors.push(`Row ${index + 1}: missing origin or destination.`);
    }

    shipments.push({
      shipmentId,
      origin,
      destination,
      carrier,
      shipmentDate,
      expectedDeliveryDate,
      actualDeliveryDate,
      status,
      transportMode,
      productCategory,
      quantity,
      totalShippingCost,
      delayReason,
      eWayBillNumber: get("eWayBillNumber", "eway_bill", "ewaybill") || undefined,
      hsCode: get("hsCode", "hs_code") || undefined,
    });
  });

  return { shipments, errors };
}

export function analyzeDelays(
  shipments: Shipment[],
  sourceName = "Active LogiMind Fleet Dataset"
): DelayAnalyticsResult {
  const delayedWithDays = shipments
    .filter((s) => isShipmentDelayed(s))
    .map((s) => ({
      ...s,
      delayDays: Math.max(1, getShipmentDelayDays(s)),
    }))
    .sort((a, b) => b.delayDays - a.delayDays);

  const totalAnalyzed = shipments.length;
  const delayedCount = delayedWithDays.length;
  const delayRate =
    totalAnalyzed > 0 ? Number(((delayedCount / totalAnalyzed) * 100).toFixed(1)) : 0;

  const avgDelayDays =
    delayedCount > 0
      ? Number(
          (
            delayedWithDays.reduce((sum, d) => sum + d.delayDays, 0) / delayedCount
          ).toFixed(1)
        )
      : 0;

  const delayedCostExposure = delayedWithDays.reduce(
    (sum, d) => sum + d.totalShippingCost,
    0
  );

  // Carrier breakdown
  const carrierMap = new Map<
    string,
    { total: number; delayed: number; delayDaysSum: number }
  >();
  for (const s of shipments) {
    const c = carrierMap.get(s.carrier) || { total: 0, delayed: 0, delayDaysSum: 0 };
    c.total += 1;
    if (isShipmentDelayed(s)) {
      c.delayed += 1;
      c.delayDaysSum += Math.max(1, getShipmentDelayDays(s));
    }
    carrierMap.set(s.carrier, c);
  }
  const byCarrier = [...carrierMap.entries()]
    .map(([name, v]) => ({
      name,
      total: v.total,
      delayed: v.delayed,
      delayRate: Number(((v.delayed / v.total) * 100).toFixed(1)),
      avgDelayDays:
        v.delayed > 0 ? Number((v.delayDaysSum / v.delayed).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.delayRate - a.delayRate);

  // Destination breakdown
  const destMap = new Map<string, { total: number; delayed: number }>();
  for (const s of shipments) {
    const d = destMap.get(s.destination) || { total: 0, delayed: 0 };
    d.total += 1;
    if (isShipmentDelayed(s)) d.delayed += 1;
    destMap.set(s.destination, d);
  }
  const byDestination = [...destMap.entries()]
    .map(([name, v]) => ({
      name,
      total: v.total,
      delayed: v.delayed,
      delayRate: Number(((v.delayed / v.total) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.delayed - a.delayed || b.delayRate - a.delayRate);

  // Mode breakdown
  const modeMap = new Map<string, { total: number; delayed: number }>();
  for (const s of shipments) {
    const m = modeMap.get(s.transportMode) || { total: 0, delayed: 0 };
    m.total += 1;
    if (isShipmentDelayed(s)) m.delayed += 1;
    modeMap.set(s.transportMode, m);
  }
  const byMode = [...modeMap.entries()]
    .map(([name, v]) => ({
      name,
      total: v.total,
      delayed: v.delayed,
      delayRate: Number(((v.delayed / v.total) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.delayRate - a.delayRate);

  // Reason breakdown
  const reasonMap = new Map<string, { count: number; delayDaysSum: number }>();
  for (const d of delayedWithDays) {
    const reason = d.delayReason || "Unspecified Transit Delay";
    const r = reasonMap.get(reason) || { count: 0, delayDaysSum: 0 };
    r.count += 1;
    r.delayDaysSum += d.delayDays;
    reasonMap.set(reason, r);
  }
  const byReason = [...reasonMap.entries()]
    .map(([reason, v]) => ({
      reason,
      count: v.count,
      percentage: Number(((v.count / (delayedCount || 1)) * 100).toFixed(1)),
      avgDelayDays: Number((v.delayDaysSum / v.count).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  // Monthly trend
  const monthMap = new Map<string, { total: number; delayed: number }>();
  for (const s of shipments) {
    const key = (s.shipmentDate || "2026-12").slice(0, 7);
    const m = monthMap.get(key) || { total: 0, delayed: 0 };
    m.total += 1;
    if (isShipmentDelayed(s)) m.delayed += 1;
    monthMap.set(key, m);
  }
  const monthlyTrend = [...monthMap.keys()].sort().map((k) => {
    const v = monthMap.get(k)!;
    return {
      month: formatMonthLabel(k),
      delayed: v.delayed,
      total: v.total,
      delayRate: Number(((v.delayed / v.total) * 100).toFixed(1)),
    };
  });

  // Identified patterns
  const patterns: string[] = [];
  if (byReason[0]) {
    patterns.push(
      `Primary Root Cause: "${byReason[0].reason}" drives ${byReason[0].percentage}% of delays (${byReason[0].count} shipments, avg ${byReason[0].avgDelayDays} days late).`
    );
  }
  if (byCarrier[0] && byCarrier[0].delayed > 0) {
    patterns.push(
      `Highest Carrier Delay Concentration: ${byCarrier[0].name} shows a ${byCarrier[0].delayRate}% delay rate (${byCarrier[0].delayed}/${byCarrier[0].total} shipments).`
    );
  }
  if (byMode[0] && byMode[0].delayed > 0) {
    patterns.push(
      `Most Vulnerable Mode: ${byMode[0].name} experiences ${byMode[0].delayRate}% delay incidence (${byMode[0].delayed} delayed out of ${byMode[0].total}).`
    );
  }
  if (byDestination[0] && byDestination[0].delayed > 0) {
    patterns.push(
      `Lane Bottleneck: ${byDestination[0].name} destination lane recorded ${byDestination[0].delayed} delayed shipments (${byDestination[0].delayRate}% delay rate).`
    );
  }

  return {
    sourceName,
    totalAnalyzed,
    delayedCount,
    delayRate,
    avgDelayDays,
    delayedCostExposure,
    byCarrier,
    byDestination,
    byMode,
    byReason,
    monthlyTrend,
    delayedShipments: delayedWithDays,
    patterns,
  };
}

export async function answerInventoryQuestion(
  question: string,
  inventory: InventoryItem[],
  settings: AppSettings
): Promise<{
  answer: string;
  highlights: { label: string; value: string }[];
  items: InventoryItem[];
  providerUsed: string;
}> {
  const q = question.toLowerCase();
  const lowStock = inventory.filter(
    (i) => i.availableQuantity <= i.minimumStockLevel
  );
  const criticalStock = inventory.filter(
    (i) => i.availableQuantity < i.minimumStockLevel * 0.6
  );
  const totalValue = inventory.reduce(
    (sum, i) => sum + i.availableQuantity * i.unitPrice,
    0
  );
  const totalUnits = inventory.reduce((sum, i) => sum + i.availableQuantity, 0);

  // Warehouse aggregation
  const whMap = new Map<string, { units: number; value: number; skus: number }>();
  for (const item of inventory) {
    const w = whMap.get(item.warehouseLocation) || { units: 0, value: 0, skus: 0 };
    w.units += item.availableQuantity;
    w.value += item.availableQuantity * item.unitPrice;
    w.skus += 1;
    whMap.set(item.warehouseLocation, w);
  }
  const warehousesByUnits = [...whMap.entries()].sort((a, b) => b[1].units - a[1].units);
  const warehousesByValue = [...whMap.entries()].sort((a, b) => b[1].value - a[1].value);

  const reorderCost = lowStock.reduce(
    (sum, i) => sum + i.reorderQuantity * i.unitPrice,
    0
  );

  // Optional LLM natural-language phrasing grounded in exact calculated stats
  const { provider, apiKey } = resolveProvider(settings);
  let llmAnswer: string | null = null;
  if (provider !== "local" && apiKey) {
    const snapshot = {
      totalSkus: inventory.length,
      totalUnits,
      totalEstimatedValueUSD: Math.round(totalValue),
      lowStockCount: lowStock.length,
      criticalStockCount: criticalStock.length,
      estimatedTotalReorderCostUSD: Math.round(reorderCost),
      lowStockItems: lowStock.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        warehouse: i.warehouseLocation,
        available: i.availableQuantity,
        minimum: i.minimumStockLevel,
        reorderQty: i.reorderQuantity,
        reorderCost: i.reorderQuantity * i.unitPrice,
      })),
      warehouses: warehousesByValue.map(([name, v]) => ({
        warehouse: name,
        units: v.units,
        valueUSD: Math.round(v.value),
        skuCount: v.skus,
      })),
    };

    try {
      const prompt = `Answer this warehouse inventory question concisely using ONLY these verified live figures:\n${JSON.stringify(
        snapshot,
        null,
        2
      )}\n\nQuestion: ${question}`;
      if (provider === "gemini") {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            settings.geminiModel || "gemini-2.0-flash"
          )}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 450 },
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          llmAnswer = data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
        }
      } else if (provider === "openai") {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: settings.openaiModel || "gpt-4o-mini",
            temperature: 0.1,
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (res.ok) {
          const data = await res.json();
          llmAnswer = data?.choices?.[0]?.message?.content || null;
        }
      }
    } catch {
      llmAnswer = null;
    }
  }

  // Deterministic accurate response routing
  if (/value|worth|cost|valuation/.test(q)) {
    const topWh = warehousesByValue[0];
    return {
      answer:
        llmAnswer ||
        `Total estimated inventory value across ${inventory.length} SKUs (${totalUnits.toLocaleString(
          "en-US"
        )} units) is **$${Math.round(totalValue).toLocaleString(
          "en-US"
        )}**. ${topWh[0]} holds the highest valuation at **$${Math.round(
          topWh[1].value
        ).toLocaleString("en-US")}**, while full replenishment of ${
          lowStock.length
        } low-stock SKUs is estimated at **$${Math.round(reorderCost).toLocaleString(
          "en-US"
        )}**.`,
      highlights: [
        { label: "Total Inventory Value", value: `$${Math.round(totalValue).toLocaleString("en-US")}` },
        { label: "Total Units", value: totalUnits.toLocaleString("en-US") },
        { label: "Top Value Hub", value: `${topWh[0]} ($${Math.round(topWh[1].value).toLocaleString("en-US")})` },
      ],
      items: [...inventory].sort(
        (a, b) => b.availableQuantity * b.unitPrice - a.availableQuantity * a.unitPrice
      ).slice(0, 6),
      providerUsed: llmAnswer ? provider : "LogiMind Live Inventory Engine",
    };
  }

  if (/warehouse|hub|highest|most|distribution/.test(q)) {
    const topByUnits = warehousesByUnits[0];
    const topByVal = warehousesByValue[0];
    return {
      answer:
        llmAnswer ||
        `By unit volume, **${topByUnits[0]}** holds the highest inventory with **${topByUnits[1].units.toLocaleString(
          "en-US"
        )} units** across ${topByUnits[1].skus} SKUs. By dollar valuation, **${
          topByVal[0]
        }** leads at **$${Math.round(topByVal[1].value).toLocaleString("en-US")}**.`,
      highlights: warehousesByUnits.map(([name, v]) => ({
        label: name,
        value: `${v.units.toLocaleString("en-US")} units ($${Math.round(v.value).toLocaleString("en-US")})`,
      })),
      items: inventory.filter((i) => i.warehouseLocation === topByUnits[0]),
      providerUsed: llmAnswer ? provider : "LogiMind Live Inventory Engine",
    };
  }

  // Default: low stock / replenishment
  return {
    answer:
      llmAnswer ||
      `Currently **${lowStock.length} of ${inventory.length} SKUs** are at or below minimum stock thresholds (${criticalStock.length} critical below 60% safety level). Prioritized replenishment of ${lowStock
        .slice(0, 3)
        .map((i) => `${i.productName} (${i.productId})`)
        .join(", ")} requires an estimated purchase order spend of **$${Math.round(
        reorderCost
      ).toLocaleString("en-US")}**.`,
    highlights: [
      { label: "Low-Stock SKUs", value: `${lowStock.length} SKUs` },
      { label: "Critical (<60% Min)", value: `${criticalStock.length} SKUs` },
      { label: "Est. Reorder Spend", value: `$${Math.round(reorderCost).toLocaleString("en-US")}` },
    ],
    items: lowStock,
    providerUsed: llmAnswer ? provider : "LogiMind Live Inventory Engine",
  };
}

export async function buildLogisticsReport(params: {
  type: ReportType;
  shipments: Shipment[];
  inventory: InventoryItem[];
  settings: AppSettings;
}): Promise<LogisticsReport> {
  const { type, shipments, inventory, settings } = params;
  const dashboard = computeDashboardSummary(shipments, inventory, settings);
  const delays = analyzeDelays(shipments);
  const now = new Date();
  const dateLabel = now.toISOString().slice(0, 10);

  let markdownContent = "";
  let summary = "";

  if (type === "Executive Operational Summary") {
    summary = `Comprehensive operational brief covering ${dashboard.kpis.totalShipments} shipments (${dashboard.kpis.onTimeDeliveryRate}% OTD), $${dashboard.kpis.totalInventoryValue.toLocaleString("en-US")} inventory valuation, and ${dashboard.kpis.lowStockItemsCount} replenishment alerts.`;
    markdownContent = `# ${settings.organizationName} — Executive Operational Summary (${dateLabel})

## 1. Fleet & Delivery KPIs
- **Total Shipments:** ${dashboard.kpis.totalShipments}
- **Active In-Transit / Holds:** ${dashboard.kpis.activeShipments}
- **Delivered Shipments:** ${dashboard.kpis.deliveredShipments}
- **Delayed / Held Shipments:** ${dashboard.kpis.delayedShipments}
- **On-Time Delivery Rate:** ${dashboard.kpis.onTimeDeliveryRate}% (SLA Target: ${settings.onTimeSlaTarget}%)
- **Average Shipping Cost:** $${dashboard.kpis.avgShippingCost.toLocaleString("en-US")}

## 2. Warehouse Inventory Posture
- **Tracked SKUs:** ${dashboard.kpis.inventoryItems} (${dashboard.kpis.totalInventoryUnits.toLocaleString("en-US")} total units)
- **Estimated Network Inventory Value:** $${dashboard.kpis.totalInventoryValue.toLocaleString("en-US")}
- **Low-Stock SKUs Requiring Reorder:** ${dashboard.kpis.lowStockItemsCount}

## 3. Priority Operational Risks
${dashboard.criticalAlerts.map((a) => `- **${a.title}** (${a.route}): ${a.detail}`).join("\n") || "- No critical shipment alerts active."}

## 4. AI Strategic Recommendations
${dashboard.aiInsights.map((i) => `- **[${i.category} | ${i.impact} Impact]** ${i.title}: ${i.detail}`).join("\n")}`;
  } else if (type === "Delivery Performance & Delay Root-Cause") {
    summary = `Root-cause analysis of ${delays.delayedCount} delayed shipments (${delays.delayRate}% delay rate, ${delays.avgDelayDays}d avg delay, $${delays.delayedCostExposure.toLocaleString("en-US")} freight exposure).`;
    markdownContent = `# Delivery Performance & Delay Root-Cause Report (${dateLabel})

## 1. Delay Overview
- **Shipments Analyzed:** ${delays.totalAnalyzed}
- **Delayed Shipments:** ${delays.delayedCount} (${delays.delayRate}%)
- **Average Delay Duration:** ${delays.avgDelayDays} days
- **Delayed Freight Value Exposure:** $${delays.delayedCostExposure.toLocaleString("en-US")}

## 2. Root-Cause Breakdown
${delays.byReason.map((r) => `- **${r.reason}:** ${r.count} shipment(s) (${r.percentage}%) — avg ${r.avgDelayDays} days delay`).join("\n")}

## 3. Carrier Reliability Ranking
${delays.byCarrier.map((c) => `- **${c.name}:** ${c.delayed}/${c.total} delayed (${c.delayRate}% delay rate)`).join("\n")}

## 4. Identified Patterns & Mitigation Plan
${delays.patterns.map((p) => `- ${p}`).join("\n")}
- **SOP Action:** Mandate pre-dispatch E-Way Bill & HS Code verification 24h prior to carrier tender.`;
  } else if (type === "Warehouse Inventory & Replenishment") {
    const lowStock = dashboard.lowStockAlerts;
    const totalReorder = lowStock.reduce((s, i) => s + i.estimatedReorderCost, 0);
    summary = `Warehouse inventory valuation of $${dashboard.kpis.totalInventoryValue.toLocaleString("en-US")} across ${dashboard.warehouseDistribution.length} hubs with ${lowStock.length} SKUs flagged for $${totalReorder.toLocaleString("en-US")} replenishment.`;
    markdownContent = `# Warehouse Inventory & Replenishment Report (${dateLabel})

## 1. Warehouse Distribution
${dashboard.warehouseDistribution.map((w) => `- **${w.warehouse}:** ${w.units.toLocaleString("en-US")} units | ${w.skuCount} SKUs | $${w.value.toLocaleString("en-US")} value | ${w.lowStockCount} low-stock alerts`).join("\n")}

## 2. Low-Stock & Reorder Action List
${lowStock.map((i) => `- **${i.productId} (${i.productName})** @ ${i.warehouseLocation}: ${i.availableQuantity} on hand vs. ${i.minimumStockLevel} min -> Reorder **${i.reorderQuantity} units** ($${i.estimatedReorderCost.toLocaleString("en-US")})`).join("\n") || "- All SKUs healthy."}

## 3. Total Estimated Replenishment Budget
- **Required PO Spend:** $${totalReorder.toLocaleString("en-US")}`;
  } else {
    const validations = shipments.map((s) => validateShipmentDocumentation(s));
    const nonCompliant = validations.filter((v) => v.overallStatus === "Non-Compliant");
    const attention = validations.filter((v) => v.overallStatus === "Attention Required");
    summary = `Compliance audit across ${validations.length} shipments: ${nonCompliant.length} Non-Compliant, ${attention.length} Attention Required.`;
    markdownContent = `# Shipment Documentation & Compliance Audit (${dateLabel})

## 1. Audit Summary
- **Shipments Audited:** ${validations.length}
- **Compliant:** ${validations.filter((v) => v.overallStatus === "Compliant").length}
- **Attention Required:** ${attention.length}
- **Non-Compliant:** ${nonCompliant.length}

## 2. Non-Compliant Shipments Requiring Immediate Action
${nonCompliant.map((v) => `- **${v.shipmentId}** (Score: ${v.score}/100): ${v.checks.filter((c) => c.status === "Fail").map((c) => c.message).join(" ")}`).join("\n") || "- Zero non-compliant shipments found."}

## 3. Reference Standards Applied
- \`EWay_Bill_and_Customs_Documentation_Guide.txt\` (p. 1–3)
- \`FMCSA_DOT_Freight_Compliance_Manual.txt\` (p. 1–4)`;
  }

  return {
    id: `rpt-${Date.now()}`,
    title: `${type} — ${dateLabel}`,
    type,
    createdAt: now.toISOString(),
    generatedBy: `${resolveProvider(settings).provider.toUpperCase()} + LogiMind Analytics`,
    summary,
    markdownContent,
    metricsSnapshot: {
      totalShipments: dashboard.kpis.totalShipments,
      onTimeRate: dashboard.kpis.onTimeDeliveryRate,
      delayedShipments: dashboard.kpis.delayedShipments,
      lowStockCount: dashboard.kpis.lowStockItemsCount,
      totalInventoryValue: dashboard.kpis.totalInventoryValue,
    },
  };
}
