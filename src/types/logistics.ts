export type ShipmentStatus =
  | "Pending Dispatch"
  | "In Transit"
  | "Out for Delivery"
  | "Delivered"
  | "Delayed"
  | "Customs Hold";

export type TransportMode =
  | "Road Freight"
  | "Air Freight"
  | "Ocean Freight"
  | "Rail";

export interface ShipmentEvent {
  id: string;
  timestamp: string;
  location: string;
  status: string;
  description: string;
  completed: boolean;
}

export interface Shipment {
  shipmentId: string;
  origin: string;
  destination: string;
  carrier: string;
  shipmentDate: string; // YYYY-MM-DD
  expectedDeliveryDate: string; // YYYY-MM-DD
  actualDeliveryDate: string | null; // YYYY-MM-DD or null
  status: ShipmentStatus;
  transportMode: TransportMode;
  productCategory: string;
  quantity: number;
  totalShippingCost: number;
  delayReason?: string;
  eWayBillNumber?: string;
  hsCode?: string;
  notes?: string;
  events?: ShipmentEvent[];
}

export interface InventoryItem {
  productId: string;
  productName: string;
  category: string;
  warehouseLocation: string;
  availableQuantity: number;
  minimumStockLevel: number;
  reorderQuantity: number;
  unitPrice: number;
  lastUpdated: string; // YYYY-MM-DD
}

export type DocumentCategory =
  | "Transportation Manuals"
  | "Warehouse SOPs"
  | "Inventory Documentation"
  | "E-way Bill Documentation"
  | "Supply Chain Reports"
  | "Other";

export type DocumentFormat = "PDF" | "DOCX" | "TXT" | "CSV";

export interface DocumentPage {
  pageNumber: number;
  text: string;
}

export interface LogisticsDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  format: DocumentFormat;
  sizeBytes: number;
  uploadDate: string; // ISO string
  processingStatus: "Processing" | "Processed" | "Failed";
  indexingStatus: "Pending" | "Indexed" | "Error";
  pageCount: number;
  chunkCount: number;
  rawText: string;
  pages: DocumentPage[];
  csvHeaders?: string[];
  csvRowCount?: number;
  errorMessage?: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentName: string;
  category: DocumentCategory;
  pageNumber: number;
  chunkIndex: number;
  text: string;
}

export interface VectorEntry {
  chunk: DocumentChunk;
  embedding: number[];
  embeddingProvider: "local" | "gemini" | "openai";
  tokens: string[];
}

export interface Citation {
  documentId: string;
  documentName: string;
  category: DocumentCategory;
  pageNumber: number;
  score: number;
  excerpt: string;
}

export interface GroundedAnswerSections {
  retrievedFacts: string[];
  operationalContext?: string[];
  recommendations: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  mode?: "local-rag" | "gemini-rag" | "openai-rag" | "insufficient-context";
  citations?: Citation[];
  sections?: GroundedAnswerSections;
  usedOperationalData?: boolean;
}

export type ReportType =
  | "Executive Operational Summary"
  | "Delivery Performance & Delay Root-Cause"
  | "Warehouse Inventory & Replenishment"
  | "Shipment Documentation & Compliance Audit";

export interface LogisticsReport {
  id: string;
  title: string;
  type: ReportType;
  createdAt: string;
  generatedBy: string;
  summary: string;
  markdownContent: string;
  metricsSnapshot: {
    totalShipments: number;
    onTimeRate: number;
    delayedShipments: number;
    lowStockCount: number;
    totalInventoryValue: number;
  };
}

export interface AppSettings {
  organizationName: string;
  aiProvider: "auto" | "gemini" | "openai" | "local";
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
  ragTopK: number;
  ragChunkSize: number;
  onTimeSlaTarget: number;
  lowStockBufferPercent: number;
  currency: "USD" | "INR" | "EUR";
}

export interface DashboardSummary {
  kpis: {
    totalShipments: number;
    activeShipments: number;
    deliveredShipments: number;
    delayedShipments: number;
    inventoryItems: number;
    totalInventoryUnits: number;
    totalInventoryValue: number;
    onTimeDeliveryRate: number;
    lowStockItemsCount: number;
    avgShippingCost: number;
  };
  monthlyVolume: {
    month: string;
    total: number;
    delivered: number;
    delayed: number;
    inTransit: number;
  }[];
  performanceTrend: {
    month: string;
    onTimeRate: number;
    slaTarget: number;
  }[];
  warehouseDistribution: {
    warehouse: string;
    units: number;
    skuCount: number;
    value: number;
    lowStockCount: number;
  }[];
  delayCauses: {
    cause: string;
    count: number;
    percentage: number;
  }[];
  recentShipments: Shipment[];
  criticalAlerts: {
    id: string;
    shipmentId: string;
    severity: "critical" | "warning";
    title: string;
    detail: string;
    route: string;
  }[];
  lowStockAlerts: (InventoryItem & { deficit: number; estimatedReorderCost: number })[];
  aiInsights: {
    id: string;
    category: "Operations" | "Inventory" | "Compliance" | "Cost";
    title: string;
    detail: string;
    impact: "High" | "Medium";
  }[];
}

export interface ValidationCheck {
  field: string;
  rule: string;
  status: "Pass" | "Warning" | "Fail";
  message: string;
}

export interface ShipmentValidationResult {
  shipmentId: string;
  overallStatus: "Compliant" | "Attention Required" | "Non-Compliant";
  score: number;
  isDelayed: boolean;
  delayDays: number;
  checks: ValidationCheck[];
  referenceDocument: string;
}

export interface DelayAnalyticsResult {
  sourceName: string;
  totalAnalyzed: number;
  delayedCount: number;
  delayRate: number;
  avgDelayDays: number;
  delayedCostExposure: number;
  byCarrier: { name: string; total: number; delayed: number; delayRate: number; avgDelayDays: number }[];
  byDestination: { name: string; total: number; delayed: number; delayRate: number }[];
  byMode: { name: string; total: number; delayed: number; delayRate: number }[];
  byReason: { reason: string; count: number; percentage: number; avgDelayDays: number }[];
  monthlyTrend: { month: string; delayed: number; total: number; delayRate: number }[];
  delayedShipments: (Shipment & { delayDays: number })[];
  patterns: string[];
}
