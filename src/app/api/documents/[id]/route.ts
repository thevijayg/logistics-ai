import { NextRequest, NextResponse } from "next/server";
import { chunkDocumentPages } from "@/lib/document-parser";
import { indexChunks } from "@/lib/rag-engine";
import {
  getDocuments,
  getSettings,
  getVectors,
  saveDocuments,
  saveVectors,
} from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const docs = await getDocuments();
    const doc = docs.find((d) => d.id === id);
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json({ document: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load document" },
      { status: 500 }
    );
  }
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const [docs, vectors, settings] = await Promise.all([
      getDocuments(),
      getVectors(),
      getSettings(),
    ]);
    const idx = docs.findIndex((d) => d.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const doc = docs[idx];
    const chunks = chunkDocumentPages({
      documentId: doc.id,
      documentName: doc.name,
      category: doc.category,
      pages: doc.pages,
      chunkSize: settings.ragChunkSize || 650,
    });
    const rebuiltVectors = await indexChunks(chunks, settings);
    const remainingVectors = vectors.filter((v) => v.chunk.documentId !== id);

    docs[idx] = {
      ...doc,
      chunkCount: chunks.length,
      indexingStatus: "Indexed",
      processingStatus: "Processed",
    };

    await Promise.all([
      saveDocuments(docs),
      saveVectors([...remainingVectors, ...rebuiltVectors]),
    ]);

    return NextResponse.json({ document: docs[idx] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to re-index document" },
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
    const [docs, vectors] = await Promise.all([getDocuments(), getVectors()]);
    const filteredDocs = docs.filter((d) => d.id !== id);
    if (filteredDocs.length === docs.length) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    const filteredVectors = vectors.filter((v) => v.chunk.documentId !== id);
    await Promise.all([
      saveDocuments(filteredDocs),
      saveVectors(filteredVectors),
    ]);
    return NextResponse.json({ deleted: id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete document" },
      { status: 500 }
    );
  }
}
