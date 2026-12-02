import { NextRequest, NextResponse } from "next/server";
import { validateShipmentDocumentation } from "@/lib/analytics";
import { getShipments, saveShipments } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const decodedId = decodeURIComponent(id);
    const shipments = await getShipments();
    const shipment = shipments.find((s) => s.shipmentId === decodedId);
    if (!shipment) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }
    return NextResponse.json({
      shipment,
      validation: validateShipmentDocumentation(shipment),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load shipment" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const decodedId = decodeURIComponent(id);
    const body = await req.json();
    const shipments = await getShipments();
    const idx = shipments.findIndex((s) => s.shipmentId === decodedId);
    if (idx === -1) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }

    const prev = shipments[idx];
    const nextStatus = body.status ?? prev.status;
    const events = [...(prev.events || [])];

    if (nextStatus !== prev.status) {
      events.push({
        id: `evt-${Date.now()}`,
        timestamp: new Date().toISOString().slice(0, 16).replace("T", " "),
        location: body.destination || prev.destination,
        status: nextStatus,
        description:
          body.delayReason && (nextStatus === "Delayed" || nextStatus === "Customs Hold")
            ? `Status updated to ${nextStatus}: ${body.delayReason}`
            : `Status updated from ${prev.status} to ${nextStatus}.`,
        completed: true,
      });
    }

    const updated = {
      ...prev,
      ...body,
      shipmentId: prev.shipmentId,
      quantity: body.quantity !== undefined ? Number(body.quantity) : prev.quantity,
      totalShippingCost:
        body.totalShippingCost !== undefined
          ? Number(body.totalShippingCost)
          : prev.totalShippingCost,
      events,
    };

    shipments[idx] = updated;
    await saveShipments(shipments);
    return NextResponse.json({
      shipment: updated,
      validation: validateShipmentDocumentation(updated),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update shipment" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const decodedId = decodeURIComponent(id);
    const shipments = await getShipments();
    const filtered = shipments.filter((s) => s.shipmentId !== decodedId);
    if (filtered.length === shipments.length) {
      return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
    }
    await saveShipments(filtered);
    return NextResponse.json({ deleted: decodedId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete shipment" },
      { status: 500 }
    );
  }
}
