import { NextRequest, NextResponse } from "next/server";
import { chunkDocumentPages, extractDocumentContent } from "@/lib/document-parser";
import { indexChunks } from "@/lib/rag-engine";
import {
  getDocuments,
  getSettings,
  getVectors,
  saveDocuments,
  saveVectors,
} from "@/lib/storage";
import { DocumentCategory, LogisticsDocument } from "@/types/logistics";

export async function GET() {
  try {
    const [documents, vectors] = await Promise.all([getDocuments(), getVectors()]);
    return NextResponse.json({
      documents,
      stats: {
        totalDocuments: documents.length,
        indexedDocuments: documents.filter((d) => d.indexingStatus === "Indexed").length,
        totalChunks: vectors.length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load documents" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const category =
      (formData.get("category") as DocumentCategory) || "Other";

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a PDF, DOCX, TXT, or CSV file." },
        { status: 400 }
      );
    }

    const validExt = /\.(pdf|docx|doc|txt|md|csv)$/i.test(file.name);
    if (!validExt) {
      return NextResponse.json(
        { error: "Unsupported file type. Accepted formats: PDF, DOCX, TXT, CSV." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const extracted = await extractDocumentContent(buffer, file.name);
    if (extracted.pages.length === 0) {
      return NextResponse.json(
        { error: "No readable text could be extracted from this file." },
        { status: 422 }
      );
    }

    const settings = await getSettings();
    const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const chunks = chunkDocumentPages({
      documentId: docId,
      documentName: file.name,
      category,
      pages: extracted.pages,
      chunkSize: settings.ragChunkSize || 650,
    });

    const newVectors = await indexChunks(chunks, settings);

    const newDoc: LogisticsDocument = {
      id: docId,
      name: file.name,
      category,
      format: extracted.format,
      sizeBytes: file.size,
      uploadDate: new Date().toISOString(),
      processingStatus: "Processed",
      indexingStatus: "Indexed",
      pageCount: extracted.pages.length,
      chunkCount: chunks.length,
      rawText: extracted.rawText,
      pages: extracted.pages,
      csvHeaders: extracted.csvHeaders,
      csvRowCount: extracted.csvRowCount,
    };

    const [docs, vectors] = await Promise.all([getDocuments(), getVectors()]);
    await Promise.all([
      saveDocuments([newDoc, ...docs]),
      saveVectors([...vectors, ...newVectors]),
    ]);

    return NextResponse.json({ document: newDoc }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Document ingestion failed" },
      { status: 500 }
    );
  }
}
