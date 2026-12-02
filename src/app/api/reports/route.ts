import { NextRequest, NextResponse } from "next/server";
import { buildLogisticsReport } from "@/lib/analytics";
import {
  getInventory,
  getReports,
  getSettings,
  getShipments,
  saveReports,
} from "@/lib/storage";
import { ReportType } from "@/types/logistics";

export async function GET() {
  try {
    const reports = await getReports();
    return NextResponse.json({ reports });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reports" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type = (body.type as ReportType) || "Executive Operational Summary";

    const [shipments, inventory, settings, existing] = await Promise.all([
      getShipments(),
      getInventory(),
      getSettings(),
      getReports(),
    ]);

    const report = await buildLogisticsReport({
      type,
      shipments,
      inventory,
      settings,
    });

    const updated = [report, ...existing];
    await saveReports(updated);
    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate report" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Report id is required" }, { status: 400 });
    }
    const reports = await getReports();
    const filtered = reports.filter((r) => r.id !== id);
    await saveReports(filtered);
    return NextResponse.json({ deleted: id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete report" },
      { status: 500 }
    );
  }
}
