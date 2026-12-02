import fs from "node:fs/promises";
import path from "node:path";
import { chunkDocumentPages } from "@/lib/document-parser";
import { indexChunks } from "@/lib/rag-engine";
import {
  DEFAULT_SETTINGS,
  SEED_DOCUMENTS,
  SEED_INVENTORY,
  SEED_REPORTS,
  SEED_SHIPMENTS,
} from "@/lib/seed-data";
import {
  AppSettings,
  ChatMessage,
  InventoryItem,
  LogisticsDocument,
  LogisticsReport,
  Shipment,
  VectorEntry,
} from "@/types/logistics";

const DATA_DIR = path.join(process.cwd(), "data");

const FILES = {
  shipments: path.join(DATA_DIR, "shipments.json"),
  inventory: path.join(DATA_DIR, "inventory.json"),
  documents: path.join(DATA_DIR, "documents.json"),
  vectors: path.join(DATA_DIR, "vectors.json"),
  reports: path.join(DATA_DIR, "reports.json"),
  settings: path.join(DATA_DIR, "settings.json"),
  chats: path.join(DATA_DIR, "chats.json"),
};

let initPromise: Promise<void> | null = null;

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(filePath: string, data: T): Promise<void> {
  await ensureDir();
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpPath, filePath);
}

async function seedAll(force = false): Promise<void> {
  await ensureDir();

  if (force || !(await fileExists(FILES.settings))) {
    await writeJson(FILES.settings, DEFAULT_SETTINGS);
  }
  const settings = await readJson<AppSettings>(FILES.settings, DEFAULT_SETTINGS);

  if (force || !(await fileExists(FILES.shipments))) {
    await writeJson(FILES.shipments, SEED_SHIPMENTS);
  }
  if (force || !(await fileExists(FILES.inventory))) {
    await writeJson(FILES.inventory, SEED_INVENTORY);
  }
  if (force || !(await fileExists(FILES.reports))) {
    await writeJson(FILES.reports, SEED_REPORTS);
  }
  if (force || !(await fileExists(FILES.chats))) {
    await writeJson<ChatMessage[]>(FILES.chats, []);
  }

  if (force || !(await fileExists(FILES.documents)) || !(await fileExists(FILES.vectors))) {
    const docs: LogisticsDocument[] = [];
    const allVectors: VectorEntry[] = [];

    for (const seedDoc of SEED_DOCUMENTS) {
      const rawText = seedDoc.pages
        .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
        .join("\n\n");
      const chunks = chunkDocumentPages({
        documentId: seedDoc.id,
        documentName: seedDoc.name,
        category: seedDoc.category,
        pages: seedDoc.pages,
        chunkSize: settings.ragChunkSize || 650,
      });
      const vectors = await indexChunks(chunks, settings);
      allVectors.push(...vectors);
      docs.push({
        ...seedDoc,
        rawText,
        chunkCount: chunks.length,
      });
    }

    await writeJson(FILES.documents, docs);
    await writeJson(FILES.vectors, allVectors);
  }
}

export async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = seedAll(false).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

export async function resetDemoData(): Promise<void> {
  initPromise = seedAll(true);
  await initPromise;
}

export async function getShipments(): Promise<Shipment[]> {
  await ensureInitialized();
  return readJson<Shipment[]>(FILES.shipments, SEED_SHIPMENTS);
}

export async function saveShipments(shipments: Shipment[]): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.shipments, shipments);
}

export async function getInventory(): Promise<InventoryItem[]> {
  await ensureInitialized();
  return readJson<InventoryItem[]>(FILES.inventory, SEED_INVENTORY);
}

export async function saveInventory(inventory: InventoryItem[]): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.inventory, inventory);
}

export async function getDocuments(): Promise<LogisticsDocument[]> {
  await ensureInitialized();
  return readJson<LogisticsDocument[]>(FILES.documents, []);
}

export async function saveDocuments(docs: LogisticsDocument[]): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.documents, docs);
}

export async function getVectors(): Promise<VectorEntry[]> {
  await ensureInitialized();
  return readJson<VectorEntry[]>(FILES.vectors, []);
}

export async function saveVectors(vectors: VectorEntry[]): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.vectors, vectors);
}

export async function getReports(): Promise<LogisticsReport[]> {
  await ensureInitialized();
  return readJson<LogisticsReport[]>(FILES.reports, SEED_REPORTS);
}

export async function saveReports(reports: LogisticsReport[]): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.reports, reports);
}

export async function getSettings(): Promise<AppSettings> {
  await ensureInitialized();
  const s = await readJson<AppSettings>(FILES.settings, DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...s };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.settings, settings);
}

export async function getChats(): Promise<ChatMessage[]> {
  await ensureInitialized();
  return readJson<ChatMessage[]>(FILES.chats, []);
}

export async function saveChats(chats: ChatMessage[]): Promise<void> {
  await ensureInitialized();
  await writeJson(FILES.chats, chats);
}
