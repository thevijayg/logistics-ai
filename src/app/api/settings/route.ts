import { NextRequest, NextResponse } from "next/server";
import { chunkDocumentPages } from "@/lib/document-parser";
import { indexChunks, resolveProvider } from "@/lib/rag-engine";
import {
  getDocuments,
  getSettings,
  getVectors,
  resetDemoData,
  saveDocuments,
  saveSettings,
  saveVectors,
} from "@/lib/storage";
import { VectorEntry } from "@/types/logistics";

function maskKey(key: string): string {
  if (!key || key.length < 8) return key ? "••••••••" : "";
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

export async function GET() {
  try {
    const [settings, docs, vectors] = await Promise.all([
      getSettings(),
      getDocuments(),
      getVectors(),
    ]);
    const resolved = resolveProvider(settings);
    return NextResponse.json({
      settings: {
        ...settings,
        geminiApiKeyMasked: maskKey(settings.geminiApiKey),
        openaiApiKeyMasked: maskKey(settings.openaiApiKey),
        hasGeminiKey: Boolean(settings.geminiApiKey || process.env.GEMINI_API_KEY),
        hasOpenaiKey: Boolean(settings.openaiApiKey || process.env.OPENAI_API_KEY),
        geminiApiKey: "",
        openaiApiKey: "",
      },
      diagnostics: {
        activeProvider: resolved.provider,
        documentCount: docs.length,
        vectorCount: vectors.length,
        embeddingProviders: [...new Set(vectors.map((v) => v.embeddingProvider))],
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const current = await getSettings();

    const updated = {
      ...current,
      organizationName: body.organizationName ?? current.organizationName,
      aiProvider: body.aiProvider ?? current.aiProvider,
      geminiModel: body.geminiModel ?? current.geminiModel,
      openaiModel: body.openaiModel ?? current.openaiModel,
      ragTopK: body.ragTopK !== undefined ? Number(body.ragTopK) : current.ragTopK,
      ragChunkSize:
        body.ragChunkSize !== undefined
          ? Number(body.ragChunkSize)
          : current.ragChunkSize,
      onTimeSlaTarget:
        body.onTimeSlaTarget !== undefined
          ? Number(body.onTimeSlaTarget)
          : current.onTimeSlaTarget,
      lowStockBufferPercent:
        body.lowStockBufferPercent !== undefined
          ? Number(body.lowStockBufferPercent)
          : current.lowStockBufferPercent,
      currency: body.currency ?? current.currency,
      geminiApiKey:
        typeof body.geminiApiKey === "string" && body.geminiApiKey.trim()
          ? body.geminiApiKey.trim()
          : body.clearGeminiKey
          ? ""
          : current.geminiApiKey,
      openaiApiKey:
        typeof body.openaiApiKey === "string" && body.openaiApiKey.trim()
          ? body.openaiApiKey.trim()
          : body.clearOpenaiKey
          ? ""
          : current.openaiApiKey,
    };

    await saveSettings(updated);
    return NextResponse.json({ saved: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body.action === "reset") {
      await resetDemoData();
      return NextResponse.json({ reset: true });
    }

    if (body.action === "reindex") {
      const [docs, settings] = await Promise.all([getDocuments(), getSettings()]);
      const allVectors: VectorEntry[] = [];
      const updatedDocs = [];

      for (const doc of docs) {
        const chunks = chunkDocumentPages({
          documentId: doc.id,
          documentName: doc.name,
          category: doc.category,
          pages: doc.pages,
          chunkSize: settings.ragChunkSize || 650,
        });
        const vecs = await indexChunks(chunks, settings);
        allVectors.push(...vecs);
        updatedDocs.push({ ...doc, chunkCount: chunks.length, indexingStatus: "Indexed" as const });
      }

      await Promise.all([saveDocuments(updatedDocs), saveVectors(allVectors)]);
      return NextResponse.json({
        reindexedDocuments: updatedDocs.length,
        totalVectors: allVectors.length,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed" },
      { status: 500 }
    );
  }
}
