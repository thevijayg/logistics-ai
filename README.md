# LogiMind – AI Logistics Knowledge and Decision Assistant

Enterprise SaaS logistics intelligence platform combining source-grounded Retrieval-Augmented Generation (RAG), shipment documentation validation, warehouse inventory analytics, and CSV delay pattern identification.

## Modules
1. **Dashboard (`/`)** — Live KPI cards, monthly shipment volume, delivered vs. delayed comparison, SLA performance trend, warehouse distribution, delay causes, critical alerts, low-stock alerts, and AI insights derived directly from live datasets.
2. **AI Logistics Assistant (`/assistant`)** — Hybrid Vector + BM25 RAG pipeline over uploaded PDF, DOCX, TXT, and CSV files with page-level citations, clear separation of retrieved facts vs. operational data vs. AI recommendations, and strict anti-hallucination guardrails.
3. **Document Intelligence (`/documents`)** — Drag-and-drop ingestion, categorization, page/chunk inspection, re-indexing, and deletion with vector store cleanup.
4. **Shipment Management (`/shipments` & `/shipments/[id]`)** — Full shipment CRUD, search/filtering, automated E-Way Bill & customs validation, and delivery status timelines.
5. **Inventory Management (`/inventory`)** — Multi-warehouse SKU management, low-stock & reorder recommendations, distribution charts, and AI Inventory Analyst Q&A.
6. **Delay Analytics (`/delays`)** — Root-cause, carrier, mode, and monthly delay pattern analysis on active fleet data or uploaded historical CSV files.
7. **Reports (`/reports`)** — Dynamic AI-generated operational, delay, inventory, and compliance reports with Markdown export and print-ready PDF output.
8. **Settings (`/settings`)** — Optional Gemini / OpenAI API configuration, RAG parameters, SLA targets, document re-indexing, and demo dataset reset.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
