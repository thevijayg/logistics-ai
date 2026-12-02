import { NextRequest, NextResponse } from "next/server";
import { analyzeDelays, parseCsvToShipments } from "@/lib/analytics";
import { getShipments, saveShipments } from "@/lib/storage";

export async function GET() {
  try {
    const shipments = await getShipments();
    const analytics = analyzeDelays(shipments, "Active LogiMind Fleet Dataset");
    return NextResponse.json({ analytics });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to compute delay analytics" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const csvText = String(body.csvText || "");
    const fileName = String(body.fileName || "Uploaded CSV Dataset");
    const mergeIntoFleet = Boolean(body.mergeIntoFleet);

    if (!csvText.trim()) {
      return NextResponse.json({ error: "CSV content is empty" }, { status: 400 });
    }

    const { shipments: parsed, errors } = parseCsvToShipments(csvText);
    if (parsed.length === 0) {
      return NextResponse.json(
        { error: "No valid shipment rows could be parsed from this CSV." },
        { status: 422 }
      );
    }

    if (mergeIntoFleet) {
      const existing = await getShipments();
      const map = new Map(existing.map((s) => [s.shipmentId, s]));
      for (const s of parsed) map.set(s.shipmentId, s);
      const merged = [...map.values()];
      await saveShipments(merged);
    }

    const analytics = analyzeDelays(parsed, fileName);
    return NextResponse.json({
      analytics,
      parsedCount: parsed.length,
      errors,
      merged: mergeIntoFleet,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze CSV" },
      { status: 500 }
    );
  }
}
