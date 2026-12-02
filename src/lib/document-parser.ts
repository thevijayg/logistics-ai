import Papa from "papaparse";
import {
  DocumentCategory,
  DocumentChunk,
  DocumentFormat,
  DocumentPage,
} from "@/types/logistics";

export function cleanExtractedText(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectFormat(fileName: string): DocumentFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".docx") || lower.endsWith(".doc")) return "DOCX";
  if (lower.endsWith(".csv")) return "CSV";
  return "TXT";
}

export async function extractDocumentContent(
  buffer: Buffer,
  fileName: string
): Promise<{
  format: DocumentFormat;
  pages: DocumentPage[];
  rawText: string;
  csvHeaders?: string[];
  csvRowCount?: number;
}> {
  const format = detectFormat(fileName);

  if (format === "PDF") {
    // Import internal lib directly to avoid pdf-parse's test file side-effect on index import
    const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
    const pdfParse = pdfParseModule.default || pdfParseModule;

    const extractedPages: DocumentPage[] = [];
    let currentPage = 0;

    const data = await pdfParse(buffer, {
      pagerender: async (pageData: {
        getTextContent: () => Promise<{ items: { str: string; hasEOL?: boolean }[] }>;
      }) => {
        currentPage += 1;
        const textContent = await pageData.getTextContent();
        let pageText = "";
        let lastY: number | null = null;
        for (const item of textContent.items as {
          str: string;
          hasEOL?: boolean;
          transform?: number[];
        }[]) {
          const y = item.transform ? item.transform[5] : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            pageText += "\n";
          }
          pageText += item.str + (item.hasEOL ? "\n" : " ");
          lastY = y;
        }
        const cleaned = cleanExtractedText(pageText);
        if (cleaned.length > 0) {
          extractedPages.push({ pageNumber: currentPage, text: cleaned });
        }
        return cleaned;
      },
    });

    const pages =
      extractedPages.length > 0
        ? extractedPages
        : [{ pageNumber: 1, text: cleanExtractedText(data.text || "") }].filter(
            (p) => p.text.length > 0
          );

    const rawText = pages
      .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
      .join("\n\n");

    return { format, pages, rawText };
  }

  if (format === "DOCX") {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    const cleaned = cleanExtractedText(result.value || "");
    const pages = splitLongTextIntoVirtualPages(cleaned, 1800);
    return {
      format,
      pages,
      rawText: cleaned,
    };
  }

  if (format === "CSV") {
    const text = buffer.toString("utf-8");
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
    });
    const headers = parsed.meta.fields || [];
    const rows = parsed.data || [];

    const summaryLines = [
      `CSV Dataset: ${fileName}`,
      `Total Rows: ${rows.length}`,
      `Columns (${headers.length}): ${headers.join(", ")}`,
      "",
      "Sample & Structured Records:",
      ...rows.slice(0, 120).map((row, idx) => {
        const pairs = headers
          .map((h) => `${h}: ${row[h] ?? ""}`)
          .filter((s) => !s.endsWith(": "))
          .join(" | ");
        return `Row ${idx + 1}: ${pairs}`;
      }),
    ];

    const cleaned = cleanExtractedText(summaryLines.join("\n"));
    const pages = splitLongTextIntoVirtualPages(cleaned, 2000);
    return {
      format,
      pages,
      rawText: text,
      csvHeaders: headers,
      csvRowCount: rows.length,
    };
  }

  // TXT / Markdown
  const text = cleanExtractedText(buffer.toString("utf-8"));
  // Support explicit [[PAGE:N]] markers if present, otherwise paginate ~1800 chars
  const pageMatches = text.split(/\[\[PAGE:(\d+)\]\]/);
  let pages: DocumentPage[] = [];
  if (pageMatches.length > 2) {
    for (let i = 1; i < pageMatches.length; i += 2) {
      const pageNum = parseInt(pageMatches[i], 10) || 1;
      const pageBody = cleanExtractedText(pageMatches[i + 1] || "");
      if (pageBody) pages.push({ pageNumber: pageNum, text: pageBody });
    }
  } else {
    pages = splitLongTextIntoVirtualPages(text, 1800);
  }

  return {
    format,
    pages,
    rawText: text,
  };
}

export function splitLongTextIntoVirtualPages(
  text: string,
  charsPerPage = 1800
): DocumentPage[] {
  if (!text.trim()) return [];
  const paragraphs = text.split(/\n\n+/);
  const pages: DocumentPage[] = [];
  let current = "";
  let pageNumber = 1;

  for (const para of paragraphs) {
    if (current.length + para.length + 2 > charsPerPage && current.length > 0) {
      pages.push({ pageNumber, text: current.trim() });
      pageNumber += 1;
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current.trim()) {
    pages.push({ pageNumber, text: current.trim() });
  }
  return pages;
}

export function chunkDocumentPages(params: {
  documentId: string;
  documentName: string;
  category: DocumentCategory;
  pages: DocumentPage[];
  chunkSize?: number;
  overlap?: number;
}): DocumentChunk[] {
  const {
    documentId,
    documentName,
    category,
    pages,
    chunkSize = 650,
    overlap = 120,
  } = params;

  const chunks: DocumentChunk[] = [];
  let globalIndex = 0;

  for (const page of pages) {
    const cleanPage = cleanExtractedText(page.text);
    if (!cleanPage) continue;

    if (cleanPage.length <= chunkSize) {
      chunks.push({
        id: `${documentId}-c${globalIndex}`,
        documentId,
        documentName,
        category,
        pageNumber: page.pageNumber,
        chunkIndex: globalIndex,
        text: cleanPage,
      });
      globalIndex += 1;
      continue;
    }

    // Sentence/clause aware sliding window chunking
    let start = 0;
    while (start < cleanPage.length) {
      let end = Math.min(start + chunkSize, cleanPage.length);
      if (end < cleanPage.length) {
        const lastBoundary = Math.max(
          cleanPage.lastIndexOf(". ", end),
          cleanPage.lastIndexOf("\n", end),
          cleanPage.lastIndexOf("; ", end)
        );
        if (lastBoundary > start + chunkSize * 0.45) {
          end = lastBoundary + 1;
        }
      }

      const slice = cleanPage.slice(start, end).trim();
      if (slice.length > 20) {
        chunks.push({
          id: `${documentId}-c${globalIndex}`,
          documentId,
          documentName,
          category,
          pageNumber: page.pageNumber,
          chunkIndex: globalIndex,
          text: slice,
        });
        globalIndex += 1;
      }

      if (end >= cleanPage.length) break;
      start = Math.max(end - overlap, start + 1);
    }
  }

  return chunks;
}
