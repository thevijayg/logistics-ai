import { NextResponse } from "next/server";
import { computeDashboardSummary } from "@/lib/analytics";
import { getInventory, getSettings, getShipments } from "@/lib/storage";

export async function GET() {
  try {
    const [shipments, inventory, settings] = await Promise.all([
      getShipments(),
      getInventory(),
      getSettings(),
    ]);
    const summary = computeDashboardSummary(shipments, inventory, settings);
    return NextResponse.json({ summary, organizationName: settings.organizationName, currency: settings.currency });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute dashboard" },
      { status: 500 }
    );
  }
}
