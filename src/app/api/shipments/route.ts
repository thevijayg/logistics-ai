import { NextRequest, NextResponse } from "next/server";
import { parseCsvToShipments, validateShipmentDocumentation } from "@/lib/analytics";
import { getShipments, saveShipments } from "@/lib/storage";
import { Shipment } from "@/types/logistics";

export async function GET() {
  try {
    const shipments = await getShipments();
    const enriched = shipments.map((s) => ({
      ...s,
      validation: validateShipmentDocumentation(s),
    }));
    return NextResponse.json({ shipments: enriched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load shipments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const existing = await getShipments();

    // Optional CSV bulk import
    if (body.csvText && typeof body.csvText === "string") {
      const { shipments: parsed, errors } = parseCsvToShipments(body.csvText);
      const map = new Map(existing.map((s) => [s.shipmentId, s]));
      for (const s of parsed) {
        map.set(s.shipmentId, s);
      }
      const merged = [...map.values()];
      await saveShipments(merged);
      return NextResponse.json({
        importedCount: parsed.length,
        errors,
        totalShipments: merged.length,
      });
    }

    const shipmentId =
      (body.shipmentId || "").trim() ||
      `SHP-2026-${Math.floor(1030 + Math.random() * 8900)}`;

    if (existing.some((s) => s.shipmentId.toLowerCase() === shipmentId.toLowerCase())) {
      return NextResponse.json(
        { error: `Shipment ID ${shipmentId} already exists.` },
        { status: 409 }
      );
    }

    const newShipment: Shipment = {
      shipmentId,
      origin: String(body.origin || "").trim(),
      destination: String(body.destination || "").trim(),
      carrier: String(body.carrier || "").trim(),
      shipmentDate: String(body.shipmentDate || new Date().toISOString().slice(0, 10)),
      expectedDeliveryDate: String(
        body.expectedDeliveryDate || new Date().toISOString().slice(0, 10)
      ),
      actualDeliveryDate: body.actualDeliveryDate ? String(body.actualDeliveryDate) : null,
      status: body.status || "Pending Dispatch",
      transportMode: body.transportMode || "Road Freight",
      productCategory: String(body.productCategory || "General Freight").trim(),
      quantity: Number(body.quantity) || 1,
      totalShippingCost: Number(body.totalShippingCost) || 0,
      delayReason: body.delayReason ? String(body.delayReason).trim() : undefined,
      eWayBillNumber: body.eWayBillNumber ? String(body.eWayBillNumber).trim() : undefined,
      hsCode: body.hsCode ? String(body.hsCode).trim() : undefined,
      notes: body.notes ? String(body.notes).trim() : undefined,
      events: [
        {
          id: `evt-${Date.now()}`,
          timestamp: new Date().toISOString().slice(0, 16).replace("T", " "),
          location: String(body.origin || "Origin Hub"),
          status: body.status || "Pending Dispatch",
          description: "Shipment record created in LogiMind.",
          completed: true,
        },
      ],
    };

    if (!newShipment.origin || !newShipment.destination || !newShipment.carrier) {
      return NextResponse.json(
        { error: "Origin, Destination, and Carrier are required." },
        { status: 400 }
      );
    }

    const updated = [newShipment, ...existing];
    await saveShipments(updated);
    return NextResponse.json(
      { shipment: newShipment, validation: validateShipmentDocumentation(newShipment) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create shipment" },
      { status: 500 }
    );
  }
}
