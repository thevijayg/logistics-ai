import { NextRequest, NextResponse } from "next/server";
import { generateRagAnswer, resolveProvider } from "@/lib/rag-engine";
import {
  getChats,
  getDocuments,
  getInventory,
  getSettings,
  getShipments,
  getVectors,
  saveChats,
} from "@/lib/storage";
import { ChatMessage } from "@/types/logistics";

export async function GET() {
  try {
    const [messages, documents, vectors, settings] = await Promise.all([
      getChats(),
      getDocuments(),
      getVectors(),
      getSettings(),
    ]);
    const resolved = resolveProvider(settings);
    return NextResponse.json({
      messages,
      kbStats: {
        documentCount: documents.length,
        chunkCount: vectors.length,
        provider: resolved.provider,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load chat" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body.query || "").trim();
    if (!query) {
      return NextResponse.json({ error: "Query is required" }, { status: 400 });
    }

    const [chats, vectors, shipments, inventory, settings] = await Promise.all([
      getChats(),
      getVectors(),
      getShipments(),
      getInventory(),
      getSettings(),
    ]);

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      content: query,
      timestamp: new Date().toISOString(),
    };

    const assistantMsg = await generateRagAnswer({
      query,
      vectors,
      shipments,
      inventory,
      settings,
    });

    const updatedChats = [...chats, userMsg, assistantMsg];
    await saveChats(updatedChats);

    return NextResponse.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate answer" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    await saveChats([]);
    return NextResponse.json({ cleared: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to clear chat" },
      { status: 500 }
    );
  }
}
