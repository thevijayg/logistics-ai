import {
  AppSettings,
  ChatMessage,
  Citation,
  DocumentChunk,
  GroundedAnswerSections,
  InventoryItem,
  Shipment,
  VectorEntry,
} from "@/types/logistics";

const LOCAL_DIM = 384;

const STOP_WORDS = new Set([
  "the", "is", "at", "which", "on", "and", "a", "an", "of", "to", "in", "for",
  "with", "by", "or", "as", "are", "be", "that", "this", "from", "it", "what",
  "how", "when", "where", "who", "why", "can", "do", "does", "should", "must",
  "my", "our", "we", "you", "they", "their", "about", "into", "if", "any", "all",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildLocalEmbedding(text: string): number[] {
  const vec = new Float64Array(LOCAL_DIM);
  const tokens = tokenize(text);

  // Word unigrams
  for (const tok of tokens) {
    const h1 = fnv1aHash(tok, 2166136261) % LOCAL_DIM;
    const sign = (fnv1aHash(tok, 97) & 1) === 0 ? 1 : -1;
    vec[h1] += sign * 1.4;

    // Character trigrams for morphological robustness (e.g. delay/delayed/delays)
    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3; i++) {
        const tri = tok.slice(i, i + 3);
        const hTri = fnv1aHash(`tri:${tri}`, 1337) % LOCAL_DIM;
        vec[hTri] += 0.35;
      }
    }
  }

  // Word bigrams for phrase matching
  for (let i = 0; i < tokens.length - 1; i++) {
    const bi = `${tokens[i]}_${tokens[i + 1]}`;
    const hBi = fnv1aHash(bi, 7919) % LOCAL_DIM;
    vec[hBi] += 1.6;
  }

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < LOCAL_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const result: number[] = new Array(LOCAL_DIM);
  for (let i = 0; i < LOCAL_DIM; i++) result[i] = Number((vec[i] / norm).toFixed(6));
  return result;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

export function resolveProvider(settings: AppSettings): {
  provider: "gemini" | "openai" | "local";
  apiKey: string;
} {
  const geminiKey = settings.geminiApiKey || process.env.GEMINI_API_KEY || "";
  const openaiKey = settings.openaiApiKey || process.env.OPENAI_API_KEY || "";

  if (settings.aiProvider === "gemini" && geminiKey) {
    return { provider: "gemini", apiKey: geminiKey };
  }
  if (settings.aiProvider === "openai" && openaiKey) {
    return { provider: "openai", apiKey: openaiKey };
  }
  if (settings.aiProvider === "auto") {
    if (geminiKey) return { provider: "gemini", apiKey: geminiKey };
    if (openaiKey) return { provider: "openai", apiKey: openaiKey };
  }
  return { provider: "local", apiKey: "" };
}

async function fetchExternalEmbedding(
  text: string,
  provider: "gemini" | "openai",
  apiKey: string
): Promise<number[] | null> {
  try {
    if (provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "models/text-embedding-004",
            content: { parts: [{ text: text.slice(0, 6000) }] },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.embedding?.values || null;
    }

    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: text.slice(0, 6000),
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.data?.[0]?.embedding || null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function indexChunks(
  chunks: DocumentChunk[],
  settings: AppSettings
): Promise<VectorEntry[]> {
  const { provider, apiKey } = resolveProvider(settings);
  const entries: VectorEntry[] = [];

  for (const chunk of chunks) {
    let embedding: number[] | null = null;
    let usedProvider: "local" | "gemini" | "openai" = "local";

    if (provider !== "local" && apiKey) {
      embedding = await fetchExternalEmbedding(chunk.text, provider, apiKey);
      if (embedding) usedProvider = provider;
    }

    if (!embedding) {
      embedding = buildLocalEmbedding(
        `${chunk.documentName} ${chunk.category} ${chunk.text}`
      );
      usedProvider = "local";
    }

    entries.push({
      chunk,
      embedding,
      embeddingProvider: usedProvider,
      tokens: tokenize(chunk.text),
    });
  }

  return entries;
}

export interface RetrievedChunkResult {
  entry: VectorEntry;
  score: number;
}

export async function retrieveRelevantChunks(
  query: string,
  vectors: VectorEntry[],
  settings: AppSettings,
  topK?: number
): Promise<RetrievedChunkResult[]> {
  if (vectors.length === 0) return [];

  const limit = topK || settings.ragTopK || 4;
  const queryTokens = tokenize(query);
  const queryLocalVec = buildLocalEmbedding(query);

  const { provider, apiKey } = resolveProvider(settings);
  let queryExternalVec: number[] | null = null;
  const hasExternalVectors = vectors.some(
    (v) => v.embeddingProvider === provider
  );
  if (provider !== "local" && apiKey && hasExternalVectors) {
    queryExternalVec = await fetchExternalEmbedding(query, provider, apiKey);
  }

  // Compute IDF across chunks for BM25-inspired lexical weighting
  const docFreq = new Map<string, number>();
  for (const v of vectors) {
    const uniq = new Set(v.tokens);
    for (const t of uniq) {
      docFreq.set(t, (docFreq.get(t) || 0) + 1);
    }
  }
  const N = vectors.length;

  const scored: RetrievedChunkResult[] = vectors.map((entry) => {
    let denseSim = 0;
    if (queryExternalVec && entry.embeddingProvider === provider) {
      denseSim = cosineSimilarity(queryExternalVec, entry.embedding);
    } else if (entry.embeddingProvider === "local") {
      denseSim = cosineSimilarity(queryLocalVec, entry.embedding);
    } else {
      // Fallback cross-provider: compute local embedding on the fly
      denseSim = cosineSimilarity(
        queryLocalVec,
        buildLocalEmbedding(entry.chunk.text)
      );
    }

    // Lexical BM25-style score
    let lexicalScore = 0;
    const chunkTokenSet = new Set(entry.tokens);
    const lowerText = entry.chunk.text.toLowerCase();
    for (const qt of queryTokens) {
      if (chunkTokenSet.has(qt)) {
        const df = docFreq.get(qt) || 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        lexicalScore += idf;
      } else if (lowerText.includes(qt)) {
        lexicalScore += 0.4;
      }
    }
    const normalizedLexical =
      queryTokens.length > 0
        ? Math.min(1, lexicalScore / (queryTokens.length * 2.1))
        : 0;

    // Metadata match boost (e.g., user mentions e-way bill, FMCSA, warehouse SOP)
    const metaText =
      `${entry.chunk.documentName} ${entry.chunk.category}`.toLowerCase();
    let metaBoost = 0;
    for (const qt of queryTokens) {
      if (metaText.includes(qt)) metaBoost += 0.08;
    }

    const combined =
      denseSim * 0.45 + normalizedLexical * 0.45 + Math.min(0.15, metaBoost);

    return {
      entry,
      score: Number(Math.min(0.99, Math.max(0, combined)).toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

function buildOperationalContext(
  query: string,
  shipments: Shipment[],
  inventory: InventoryItem[]
): { contextLines: string[]; matchedShipmentIds: string[] } {
  const q = query.toLowerCase();
  const contextLines: string[] = [];
  const matchedShipmentIds: string[] = [];

  // Check if user mentioned a specific shipment ID
  const idMatches = query.match(/SHP-\d{4}-\d{3,5}/gi) || [];
  for (const id of idMatches) {
    const found = shipments.find(
      (s) => s.shipmentId.toLowerCase() === id.toLowerCase()
    );
    if (found) {
      matchedShipmentIds.push(found.shipmentId);
      contextLines.push(
        `Shipment ${found.shipmentId}: ${found.origin} -> ${found.destination} via ${found.carrier} (${found.transportMode}), Status: ${found.status}, Expected: ${found.expectedDeliveryDate}, Actual: ${found.actualDeliveryDate || "Pending"}, Cost: $${found.totalShippingCost}${
          found.delayReason ? `, Delay Reason: ${found.delayReason}` : ""
        }${found.eWayBillNumber ? `, E-Way Bill: ${found.eWayBillNumber}` : ", E-Way Bill: MISSING"}.`
      );
    }
  }

  // Operational keyword detection
  const touchesDelay =
    /delay|late|hold|customs|sla|on-time|performance|shipment/i.test(q);
  const touchesInventory =
    /inventory|stock|warehouse|reorder|replenish|sku|value|low/i.test(q);

  if (touchesDelay && matchedShipmentIds.length === 0) {
    const delayed = shipments.filter(
      (s) =>
        s.status === "Delayed" ||
        s.status === "Customs Hold" ||
        (s.actualDeliveryDate && s.actualDeliveryDate > s.expectedDeliveryDate)
    );
    const active = shipments.filter(
      (s) => s.status !== "Delivered"
    );
    contextLines.push(
      `Live Fleet Summary: ${shipments.length} total shipments, ${active.length} active, ${delayed.length} delayed/held shipments.`
    );
    if (delayed.length > 0) {
      const topReasons = new Map<string, number>();
      for (const d of delayed) {
        const r = d.delayReason || "Unspecified";
        topReasons.set(r, (topReasons.get(r) || 0) + 1);
      }
      const reasonSummary = [...topReasons.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} (${v})`)
        .join(", ");
      contextLines.push(`Active/Historical Delay Causes: ${reasonSummary}.`);
    }
  }

  if (touchesInventory) {
    const lowStock = inventory.filter(
      (i) => i.availableQuantity <= i.minimumStockLevel
    );
    const totalVal = inventory.reduce(
      (sum, i) => sum + i.availableQuantity * i.unitPrice,
      0
    );
    contextLines.push(
      `Live Warehouse Inventory: ${inventory.length} SKUs tracked across hubs with total estimated value of $${totalVal.toLocaleString("en-US", { maximumFractionDigits: 0 })}. ${lowStock.length} SKUs are at or below minimum stock levels (${lowStock
        .slice(0, 4)
        .map((i) => `${i.productId}: ${i.availableQuantity}/${i.minimumStockLevel}`)
        .join("; ")}).`
    );
  }

  return { contextLines, matchedShipmentIds };
}

async function callExternalLLM(params: {
  provider: "gemini" | "openai";
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<string | null> {
  const { provider, apiKey, model, systemPrompt, userPrompt } = params;

  try {
    if (provider === "gemini") {
      const chosenModel = model || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          chosenModel
        )}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1100,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
    }

    if (provider === "openai") {
      const chosenModel = model || "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: chosenModel,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || null;
    }
  } catch {
    return null;
  }
  return null;
}

function extractBestSentences(text: string, queryTokens: string[], max = 2): string[] {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);
  if (sentences.length === 0) return [text.slice(0, 260)];

  const scored = sentences.map((s) => {
    const lower = s.toLowerCase();
    let hits = 0;
    for (const qt of queryTokens) {
      if (lower.includes(qt)) hits += 1;
    }
    return { s, hits };
  });
  scored.sort((a, b) => b.hits - a.hits);
  return scored.slice(0, max).map((x) => x.s);
}

export async function generateRagAnswer(params: {
  query: string;
  vectors: VectorEntry[];
  shipments: Shipment[];
  inventory: InventoryItem[];
  settings: AppSettings;
}): Promise<ChatMessage> {
  const { query, vectors, shipments, inventory, settings } = params;
  const retrieved = await retrieveRelevantChunks(query, vectors, settings);

  // Relevance threshold to prevent hallucinating answers when KB lacks coverage
  const MIN_SCORE_THRESHOLD = 0.16;
  const strongChunks = retrieved.filter((r) => r.score >= MIN_SCORE_THRESHOLD);
  const { contextLines } = buildOperationalContext(query, shipments, inventory);

  const citations: Citation[] = strongChunks.map((r) => ({
    documentId: r.entry.chunk.documentId,
    documentName: r.entry.chunk.documentName,
    category: r.entry.chunk.category,
    pageNumber: r.entry.chunk.pageNumber,
    score: r.score,
    excerpt:
      r.entry.chunk.text.length > 280
        ? `${r.entry.chunk.text.slice(0, 277)}...`
        : r.entry.chunk.text,
  }));

  if (strongChunks.length === 0 && contextLines.length === 0) {
    return {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "assistant",
      timestamp: new Date().toISOString(),
      mode: "insufficient-context",
      usedOperationalData: false,
      citations: [],
      content:
        "I could not find verified information in your uploaded logistics knowledge base or live operational records to answer this question accurately. To prevent fabricating regulatory or operational guidance, I have not guessed an answer.\n\nPlease upload the relevant SOP, carrier tariff, customs regulation, or manual (PDF, DOCX, or TXT) in **Document Intelligence**, and I will index it immediately for grounded retrieval.",
      sections: {
        retrievedFacts: [
          "No matching document chunks met the minimum grounding confidence threshold (0.16) in the current vector index.",
        ],
        recommendations: [
          "Upload the relevant regulation or SOP under Document Intelligence and re-ask your question.",
          "Try specific logistics terms such as 'FMCSA hours of service', 'e-way bill Part-B', 'cold-chain temperature', or a Shipment ID like 'SHP-2026-1024'.",
        ],
      },
    };
  }

  const { provider, apiKey } = resolveProvider(settings);

  if (provider !== "local" && apiKey) {
    const contextBlock = strongChunks
      .map(
        (r, i) =>
          `[Source ${i + 1}: ${r.entry.chunk.documentName} | Category: ${r.entry.chunk.category} | Page ${r.entry.chunk.pageNumber}]\n${r.entry.chunk.text}`
      )
      .join("\n\n");

    const opBlock =
      contextLines.length > 0
        ? `\nLIVE OPERATIONAL DATA:\n${contextLines.join("\n")}`
        : "";

    const systemPrompt = `You are LogiMind, an enterprise AI logistics knowledge and decision assistant.
STRICT GROUNDING RULES:
1. Never fabricate regulatory rules, thresholds, legal limits, or document facts.
2. Only state facts directly supported by the provided RETRIEVED SOURCES or LIVE OPERATIONAL DATA.
3. If a detail is missing from the sources, explicitly state that it is not covered in the indexed documents.
4. Always cite sources inline using [DocumentName, p. X].
5. Return ONLY valid JSON with this exact schema:
{
  "summary": "Concise direct answer paragraph with inline citations",
  "retrievedFacts": ["Fact 1 [Doc, p. X]", "Fact 2 [Doc, p. Y]"],
  "operationalContext": ["Optional live fleet/inventory insight if applicable"],
  "recommendations": ["Actionable operational recommendation clearly labeled as AI recommendation"]
}`;

    const userPrompt = `QUESTION: ${query}\n\nRETRIEVED SOURCES:\n${
      contextBlock || "None matched."
    }${opBlock}`;

    const model =
      provider === "gemini" ? settings.geminiModel : settings.openaiModel;
    const llmRaw = await callExternalLLM({
      provider,
      apiKey,
      model,
      systemPrompt,
      userPrompt,
    });

    if (llmRaw) {
      try {
        const parsed = JSON.parse(llmRaw) as {
          summary?: string;
          retrievedFacts?: string[];
          operationalContext?: string[];
          recommendations?: string[];
        };
        const sections: GroundedAnswerSections = {
          retrievedFacts: Array.isArray(parsed.retrievedFacts)
            ? parsed.retrievedFacts
            : [],
          operationalContext: Array.isArray(parsed.operationalContext)
            ? parsed.operationalContext
            : contextLines,
          recommendations: Array.isArray(parsed.recommendations)
            ? parsed.recommendations
            : [],
        };

        return {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: "assistant",
          timestamp: new Date().toISOString(),
          mode: provider === "gemini" ? "gemini-rag" : "openai-rag",
          citations,
          usedOperationalData: contextLines.length > 0,
          content: parsed.summary || sections.retrievedFacts.join(" "),
          sections,
        };
      } catch {
        // Fall through to deterministic grounded synthesis
      }
    }
  }

  // Deterministic, 100% source-grounded synthesis (no API key required)
  const queryTokens = tokenize(query);
  const retrievedFacts: string[] = [];

  for (const r of strongChunks.slice(0, 3)) {
    const best = extractBestSentences(r.entry.chunk.text, queryTokens, 2);
    for (const sentence of best) {
      retrievedFacts.push(
        `${sentence} [${r.entry.chunk.documentName}, p. ${r.entry.chunk.pageNumber}]`
      );
    }
  }

  const recommendations: string[] = [];
  if (strongChunks.some((c) => c.entry.chunk.category === "E-way Bill Documentation")) {
    recommendations.push(
      "Verify both Part-A (Invoice/HS Code) and Part-B (Vehicle/Transporter ID) before dispatch to avoid roadside transit penalties or customs holds."
    );
  }
  if (strongChunks.some((c) => c.entry.chunk.category === "Warehouse SOPs")) {
    recommendations.push(
      "Log any dock variance or thermal excursion immediately in the WMS and enforce the 24-hour Quarantine Zone Q-1 SOP."
    );
  }
  if (strongChunks.some((c) => c.entry.chunk.category === "Transportation Manuals")) {
    recommendations.push(
      "Confirm ELD remaining drive hours and hazmat UN/placard alignment prior to assigning long-haul legs."
    );
  }
  if (contextLines.length > 0 && recommendations.length === 0) {
    recommendations.push(
      "Cross-reference active delayed shipments and low-stock SKUs in the Dashboard or Delay Analytics view to prioritize corrective dispatch."
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Review the cited source excerpts below to confirm exact operational thresholds for your active lane or warehouse."
    );
  }

  const leadAnswer =
    retrievedFacts.length > 0
      ? `Based on ${citations.length} indexed source reference(s) from your logistics knowledge base:\n\n${retrievedFacts[0]}`
      : `Based on your live operational dataset:\n\n${contextLines.join(" ")}`;

  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role: "assistant",
    timestamp: new Date().toISOString(),
    mode: "local-rag",
    citations,
    usedOperationalData: contextLines.length > 0,
    content: leadAnswer,
    sections: {
      retrievedFacts,
      operationalContext: contextLines.length > 0 ? contextLines : undefined,
      recommendations,
    },
  };
}
