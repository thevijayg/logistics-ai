import { NextRequest, NextResponse } from "next/server";
import { answerInventoryQuestion } from "@/lib/analytics";
import { getInventory, getSettings, saveInventory } from "@/lib/storage";
import { InventoryItem } from "@/types/logistics";

export async function GET() {
  try {
    const inventory = await getInventory();
    return NextResponse.json({ inventory });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load inventory" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const inventory = await getInventory();

    if (body.action === "query" && typeof body.question === "string") {
      const settings = await getSettings();
      const result = await answerInventoryQuestion(
        body.question,
        inventory,
        settings
      );
      return NextResponse.json(result);
    }

    const productId =
      (body.productId || "").trim() ||
      `SKU-LG-${Math.floor(100 + Math.random() * 899)}`;

    if (inventory.some((i) => i.productId.toLowerCase() === productId.toLowerCase())) {
      return NextResponse.json(
        { error: `Product ID ${productId} already exists.` },
        { status: 409 }
      );
    }

    const item: InventoryItem = {
      productId,
      productName: String(body.productName || "").trim(),
      category: String(body.category || "General Cargo").trim(),
      warehouseLocation: String(body.warehouseLocation || "Chicago Central Hub").trim(),
      availableQuantity: Math.max(0, Number(body.availableQuantity) || 0),
      minimumStockLevel: Math.max(1, Number(body.minimumStockLevel) || 10),
      reorderQuantity: Math.max(1, Number(body.reorderQuantity) || 25),
      unitPrice: Math.max(0, Number(body.unitPrice) || 0),
      lastUpdated: new Date().toISOString().slice(0, 10),
    };

    if (!item.productName) {
      return NextResponse.json(
        { error: "Product Name is required." },
        { status: 400 }
      );
    }

    const updated = [item, ...inventory];
    await saveInventory(updated);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process inventory request" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const inventory = await getInventory();
    const idx = inventory.findIndex((i) => i.productId === body.productId);
    if (idx === -1) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    const updated: InventoryItem = {
      ...inventory[idx],
      ...body,
      availableQuantity:
        body.availableQuantity !== undefined
          ? Math.max(0, Number(body.availableQuantity))
          : inventory[idx].availableQuantity,
      minimumStockLevel:
        body.minimumStockLevel !== undefined
          ? Math.max(1, Number(body.minimumStockLevel))
          : inventory[idx].minimumStockLevel,
      reorderQuantity:
        body.reorderQuantity !== undefined
          ? Math.max(1, Number(body.reorderQuantity))
          : inventory[idx].reorderQuantity,
      unitPrice:
        body.unitPrice !== undefined
          ? Math.max(0, Number(body.unitPrice))
          : inventory[idx].unitPrice,
      lastUpdated: new Date().toISOString().slice(0, 10),
    };
    inventory[idx] = updated;
    await saveInventory(inventory);
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update inventory" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const productId = req.nextUrl.searchParams.get("productId");
    if (!productId) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }
    const inventory = await getInventory();
    const filtered = inventory.filter((i) => i.productId !== productId);
    if (filtered.length === inventory.length) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    await saveInventory(filtered);
    return NextResponse.json({ deleted: productId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete inventory item" },
      { status: 500 }
    );
  }
}
