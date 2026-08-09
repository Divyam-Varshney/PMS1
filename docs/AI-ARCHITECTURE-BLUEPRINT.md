# AI-First Pharmacy Platform — Architecture Blueprint

> **Version**: 1.0 | **Date**: 2026-07-31 | **Phase**: 25

## Overview

This document describes the AI architecture for the PMS (Pradeep Medical Store) pharmacy platform. The system is designed as an **AI-first application** where AI enhances every customer touchpoint — from product discovery to checkout support — while always prioritizing the platform's own data.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    CUSTOMER WEBSITE                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │ PMS      │  │ Smart    │  │ Product  │  │ AI       │   │
│  │ Assistant│  │ Search   │  │ Detail   │  │ Content  │   │
│  │ Widget   │  │ Dialog   │  │ Page     │  │ Generator│   │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘   │
│       │              │              │              │         │
└───────┼──────────────┼──────────────┼──────────────┼────────┘
        │              │              │              │
┌───────▼──────────────▼──────────────▼──────────────▼────────┐
│                    API LAYER                                 │
│  /api/health-assistant  /api/catalog/*  /api/admin/ai/*     │
└───────┬──────────────┬──────────────┬──────────────┬────────┘
        │              │              │              │
┌───────▼──────────────▼──────────────▼──────────────▼────────┐
│              CENTRAL AI SERVICE LAYER                        │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  src/lib/ai-service.ts                              │   │
│  │  • getZaiInstance() — production-safe SDK init      │   │
│  │  • aiChatCompletion() — unified chat completion     │   │
│  │  • searchProductImages() — image search             │   │
│  │  • Provider-agnostic (Z.AI / OpenAI / Gemini / etc) │   │
│  └─────────────────────┬───────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  src/lib/ai-knowledge-layer.ts                      │   │
│  │  • getAIKnowledgeContext() — catalog/store snapshot │   │
│  │  • buildAssistantSystemPrompt() — dynamic prompt    │   │
│  │  • searchCatalogProducts() — DB product search      │   │
│  │  • findAlternativeProducts() — smart alternatives   │   │
│  │  • getProductRelationships() — admin-defined rels   │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌──────────────────┐  ┌──────────────────┐                │
│  │ pharmacy-faq.ts  │  │ medical-bundles  │                │
│  │ 21-entry KB     │  │ 10 curated kits  │                │
│  └──────────────────┘  └──────────────────┘                │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  recommendation-engine.ts                           │   │
│  │  • getRelatedProducts() — scoring engine            │   │
│  │  • getFrequentlyBought() — complementary items      │   │
│  │  • getGenericAlternatives() — same generic name     │   │
│  │  • COMPLEMENTARY_MAP — 30+ pharmacy pairings        │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
        │
┌───────▼─────────────────────────────────────────────────────┐
│                    DATA LAYER                                │
│  PostgreSQL (Supabase) via Prisma ORM                       │
│  • Products, Categories, Brands, ProductImage               │
│  • ProductRelationship (admin-defined)                      │
│  • MedicineReminder, RefillReminder                         │
│  • Settings (store config, AI config, hero config)          │
│  • MedicineRequest, FAQ, Orders                             │
└─────────────────────────────────────────────────────────────┘
```

## 1. AI Knowledge Layer (`src/lib/ai-knowledge-layer.ts`)

The knowledge layer is the **single source of truth** for what the AI knows about the pharmacy. It builds a real-time context snapshot from the database and injects it into AI prompts.

### Data Sources

| Source | What it provides | Cache TTL |
|--------|-----------------|-----------|
| Product catalog | Product names, prices, stock, categories | 60s |
| Store settings | Name, location, hours, delivery info | 60s |
| Pharmacy FAQ | 21 common questions + answers | Static |
| Medical bundles | 10 curated health kits + keywords | Static |
| Product relationships | Admin-defined alternatives/complementary | 60s |
| Recommendation engine | COMPLEMENTARY_MAP (30+ pairings) | Static |

### How It Works

1. When the PMS Assistant receives a message, it calls `getAIKnowledgeContext()` to get a cached snapshot of the catalog.
2. It calls `searchCatalogProducts(query)` to find matching products in the DB.
3. If products are found, they're passed to the AI as context.
4. If no products are found, it calls `findAlternativeProducts()` to check relationships.
5. The `buildAssistantSystemPrompt()` function generates a dynamic system prompt that includes the current catalog overview, store info, and response priority.
6. The AI generates a response grounded in the verified context.

### Why This Works

- **No retraining needed**: When the catalog changes, the AI automatically knows about it on the next request (cache expires in 60s).
- **Our data first**: The system prompt explicitly tells the AI to prioritize catalog data over its own knowledge.
- **Privacy-safe**: No customer PII is included in the context. Only catalog/store data.

## 2. PMS Assistant Response Priority

The assistant follows a strict 7-step priority:

```
Customer Message
       │
       ▼
┌─ 1. FAQ Knowledge Base ──────────────────────┐
│  matchFaq(message) — instant, no AI call     │
│  → If match: return FAQ answer               │
└──────────────────────────────────────────────┘
       │ (no match)
       ▼
┌─ 2. Product Database Search ─────────────────┐
│  searchCatalogProducts(message)               │
│  → If found: return product results          │
└──────────────────────────────────────────────┘
       │ (no exact match)
       ▼
┌─ 3. Similar Products (per-word fallback) ────┐
│  searchCatalogProducts(message, perWord=true) │
│  → If found: return similar products         │
└──────────────────────────────────────────────┘
       │ (no similar)
       ▼
┌─ 4. Alternative Products (relationships) ────┐
│  findAlternativeProducts(productId)           │
│  Checks: admin relationships → same generic  │
│  → same category                             │
│  → If found: return alternatives             │
└──────────────────────────────────────────────┘
       │ (no alternatives)
       ▼
┌─ 5. Complementary Products + Bundles ────────┐
│  Check COMPLEMENTARY_MAP + MEDICAL_BUNDLES    │
│  → If relevant: return bundle/complementary  │
└──────────────────────────────────────────────┘
       │ (no match)
       ▼
┌─ 6. Medicine Request Workflow ───────────────┐
│  Guide customer to request the medicine      │
│  → action: "medicine_request"                │
│  → Show "Request This Medicine" CTA          │
└──────────────────────────────────────────────┘
       │ (general question)
       ▼
┌─ 7. General AI (with pharmacy context) ──────┐
│  AI generates response with system prompt    │
│  → action: "general_info"                    │
│  → Always recommends consulting a doctor     │
└──────────────────────────────────────────────┘
```

## 3. Product Relationships

### Prisma Model

```prisma
model ProductRelationship {
  id            String   @id @default(cuid())
  fromProductId String
  toProductId   String
  type          String   // alternative | complementary | frequently_bought_together | similar | upgrade
  note          String?  // admin note (e.g., "same active ingredient")
  displayOrder  Int      @default(0)
  isActive      Boolean  @default(true)
}
```

### Relationship Types

| Type | Description | Example |
|------|-------------|---------|
| `alternative` | Same therapeutic purpose, interchangeable | Dolo 650 ↔ Calpol 650 |
| `complementary` | Used together | Dettol → Bandages → Cotton |
| `frequently_bought_together` | Commonly purchased together | Glucometer + Test Strips + Lancets |
| `similar` | Same category, different brand | Crocin ↔ Calpol |
| `upgrade` | Premium version of the same product | Basic glucometer → Advanced model |

### Admin API

- `GET /api/admin/products/[id]/relationships` — list relationships
- `POST /api/admin/products/[id]/relationships` — create relationship
- `PATCH /api/admin/products/[id]/relationships` — update (toggle active, edit note)
- `DELETE /api/admin/products/[id]/relationships?relId=xxx` — delete

### Public API

- `GET /api/catalog/products/[slug]/relationships` — grouped by type, cached 60s

### How the AI Uses Relationships

When `findAlternativeProducts(productId)` is called:
1. **Priority 1**: Admin-defined `alternative` relationships
2. **Priority 2**: Same `genericName` (e.g., other Paracetamol products)
3. **Priority 3**: Same `categoryId` (broader fallback)

## 4. Z.ai SDK Integration Strategy

### Current Architecture (Production-Ready)

```
┌─────────────────────────────────────────┐
│  src/lib/ai-service.ts                  │
│                                         │
│  getZaiInstance()                       │
│    │                                    │
│    ├── 1. Env vars: Z_AI_BASE_URL      │
│    │             Z_AI_API_KEY           │
│    │                                    │
│    ├── 2. .z-ai-config file            │
│    │   (./, ~/, /etc/)                  │
│    │                                    │
│    └── 3. Database settings             │
│        (zai.baseUrl, zai.apiKey)        │
│                                         │
│  → new ZAI(config) — bypasses .create() │
│  → Cached for process lifetime          │
└─────────────────────────────────────────┘
```

### Why This Works in Production

- **No manual config files**: The SDK is initialized from environment variables, which are set in the Vercel/Docker dashboard.
- **Graceful failure**: If no config is found, the error message clearly explains what was tried and how to fix it.
- **Provider-agnostic**: The `aiChatCompletion()` function routes to Z.AI SDK or OpenAI-compatible APIs based on the admin config.
- **Lazy-loading**: The SDK is only loaded when an AI feature is actually used (dynamic import), saving ~13MB of RAM on startup.

### Environment Variables (Production)

```bash
Z_AI_BASE_URL=https://internal-api.z.ai/v1
Z_AI_API_KEY=your-api-key
Z_AI_CHAT_ID=optional
Z_AI_USER_ID=optional
```

## 5. AI Training & Continuous Improvement

### How the AI Improves Over Time

| Trigger | What Updates | How |
|---------|-------------|-----|
| Admin adds a product | AI knows about it within 60s | Knowledge cache expires |
| Admin updates store settings | AI knows new info within 60s | Knowledge cache expires |
| Admin adds FAQ | AI knows instantly | Static import (no cache) |
| Admin defines product relationship | AI knows within 60s | Knowledge cache expires |
| Admin adds a medical bundle | AI knows instantly | Static import (no cache) |
| Admin updates AI config | New provider takes effect immediately | Provider cache invalidated |

### No Prompt Rewriting Needed

The system prompt is **dynamically generated** by `buildAssistantSystemPrompt()`. It always reflects the current state of the catalog, store, FAQs, and bundles. When the catalog changes, the AI automatically knows about it — no prompt editing required.

## 6. AI Features Across the Platform

| Feature | Status | Where |
|---------|--------|-------|
| PMS Assistant (chatbot) | ✅ Complete | Health assistant widget |
| AI Content Generator | ✅ Complete | Admin → Product Edit |
| Search Product Images | ✅ Complete | Admin → Product Gallery |
| Smart product search | ✅ Complete | Search dialog with autocomplete |
| Product recommendations | ✅ Complete | Product detail page |
| Medical bundle suggestions | ✅ Complete | Homepage + product detail |
| FAQ instant answers | ✅ Complete | PMS Assistant |
| Medicine request workflow | ✅ Complete | PMS Assistant → manual request |
| Alternative product suggestions | ✅ Complete | PMS Assistant + product detail |
| Welcome popup | ✅ Complete | Customer layout |
| AI Marketing Content | ✅ Complete | Admin → Marketing |
| Admin-defined product relationships | ✅ Complete | Admin API + public API |
| Natural language search | 🟡 Future | Could enhance search dialog |
| Personalized recommendations | 🟡 Future | Requires customer purchase history |
| AI inventory insights | 🟡 Future | Admin dashboard enhancement |
| AI-assisted product comparison | 🟡 Future | Compare view enhancement |

## 7. Security Considerations

- **No customer PII** in AI prompts — only catalog/store data
- **Admin-only** API for managing product relationships and AI config
- **Auth required** for all AI admin features
- **Graceful degradation** — if AI fails, the app still works (FAQ answers, product search)
- **No SDK code in public storage** — the SDK is an npm package, loaded via dynamic import
- **Environment variables** for all secrets — never hardcoded

## 8. File Structure

```
src/lib/
├── ai-service.ts              # Central AI service (ZAI init, chat completion)
├── ai-knowledge-layer.ts      # Knowledge context builder + product search
├── pharmacy-faq.ts            # FAQ knowledge base (21 entries)
├── medical-bundles.ts         # Medical bundle definitions (10 kits)
├── recommendation-engine.ts   # Scoring engine + COMPLEMENTARY_MAP
└── product-info.ts            # Rich product info generator

src/app/api/
├── health-assistant/route.ts           # PMS Assistant API
├── admin/ai/
│   ├── generate-product/route.ts       # AI Content Generator
│   ├── generate-marketing/route.ts     # AI Marketing Content
│   └── search-product-images/route.ts  # Image search
├── admin/products/[id]/
│   └── relationships/route.ts          # Relationship management
└── catalog/products/[slug]/
    └── relationships/route.ts          # Public relationship API

src/components/
├── customer/health-assistant-widget.tsx  # PMS Assistant chat UI
├── customer/welcome-popup.tsx            # Welcome popup
└── shared/                               # ProductCard, etc.
```

## 9. Future Enhancements

1. **Natural language search**: "I need something for a headache" → returns Paracetamol products
2. **Personalized recommendations**: Based on purchase history and browsing behavior
3. **AI inventory insights**: Admin dashboard showing slow-moving products, stock predictions
4. **AI-assisted comparison**: "Compare these 3 products and tell me which is best for X"
5. **Voice search**: Speech-to-text integration for the PMS Assistant
6. **Multilingual support**: Hindi/English bilingual assistant
7. **Prescription OCR**: AI reads uploaded prescriptions and auto-fills the cart
8. **Drug interaction checker**: AI warns about dangerous drug combinations
