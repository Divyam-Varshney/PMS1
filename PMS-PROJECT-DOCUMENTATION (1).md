# PMS 2.0 — Engineering Blueprint

> **Pradeep Medical Store** — Online pharmacy platform
> Customer Android app + Admin web panel + one shared backend
> **Guiding rules:** correct money maths · works without AI · two payment methods only (COD, PhonePe) · near-zero running cost · no paid dependency without written approval
>
> Document revision: v3 (restructured) · Last reviewed: 10 December 2026

---

## Table of Contents

**Part I — Foundations**
1. [Product Overview](#1-product-overview)
2. [Cost & Technology Policy (Free Stack)](#2-cost--technology-policy-free-stack)
3. [System Architecture](#3-system-architecture)

**Part II — Commerce Domain**
4. [Data Model](#4-data-model)
5. [Authentication](#5-authentication)
6. [Discount & Pricing System](#6-discount--pricing-system)
7. [Checkout & Payments (COD + PhonePe)](#7-checkout--payments-cod--phonepe)
8. [Order Lifecycle, Stock & Loyalty](#8-order-lifecycle-stock--loyalty)
9. [Catalog](#9-catalog)
10. [Prescriptions & Manual Requests](#10-prescriptions--manual-requests)
11. [Delivery](#11-delivery)

**Part III — Admin & Intelligence**
12. [Admin Dashboard Analytics](#12-admin-dashboard-analytics)
13. [Optional AI Layer](#13-optional-ai-layer)
14. [Admin Panel](#14-admin-panel)

**Part IV — Platform**
15. [Notifications](#15-notifications)
16. [File Storage](#16-file-storage)
17. [Customer Mobile App](#17-customer-mobile-app)
18. [API Specification](#18-api-specification)
19. [Security](#19-security)
20. [Performance](#20-performance)
21. [Testing & Quality Gates](#21-testing--quality-gates)
22. [Deployment & Operations (Free Tier)](#22-deployment--operations-free-tier)
23. [Implementation Roadmap](#23-implementation-roadmap)

**Appendices**
- [A. Environment Variables](#appendix-a-environment-variables)
- [B. Repository Structure](#appendix-b-repository-structure)
- [C. Defect Register: v2 Blueprint → Fix](#appendix-c-defect-register-v2-blueprint--fix)
- [D. Decisions That Need Your Approval](#appendix-d-decisions-that-need-your-approval)

---

## What Changed in This Revision (Summary)

| Area | Before (v2 blueprint) | Now |
|------|----------------------|-----|
| Discounts | Steps described loosely; voucher scope, deals and per-customer limits undefined; tax added on top of MRP; race conditions on voucher/stock | One pure, integer-paise pricing function with a defined order of operations, hard floors, allocation rules, atomic voucher/stock claims, golden test cases (§6) |
| Dashboard | KPI queries + one AI call | Three layers: SQL aggregates (always on) → statistical forecasts/alerts in app code → optional AI narrative. AI outage changes nothing essential (§12–13) |
| Checkout | COD / UPI / Razorpay / manual UPI | **COD + PhonePe only.** New `Payment` table, webhook + status-API verification, expiry/reconciliation jobs, idempotency key (§7) |
| Cost | Vercel, Twilio/MSG91, Razorpay, Z.AI SDK, multi-cloud storage SDKs | Self-hosted free-tier stack; every service checked against its current free plan (§2). Items that still cost money are listed explicitly in [Appendix D](#appendix-d-decisions-that-need-your-approval) |
| Schema | Several invalid `onDelete: SetNull` on required fields, redundant `sellingPrice`, JSON stored as text | Corrected relations, derived prices, native `String[]`/`Json`, new analytics + payment tables (§4) |

---

# PART I — FOUNDATIONS

## 1. Product Overview

### 1.1 What we are building

An online pharmacy for a store in Mathura, India. Customers browse, upload prescriptions, order and track deliveries in an Android app. Staff run the business from a web admin panel. Both clients use one backend.

| Component | Platform | Technology | Users |
|-----------|----------|-----------|-------|
| Customer app | Android (APK first, Play Store optional) | React Native (Expo) | Customers |
| Admin panel | Web | Next.js (App Router) | Admins, managers |
| Backend API | Self-hosted Node (Next.js route handlers) | TypeScript + Prisma | Both clients |
| Database | PostgreSQL | Self-hosted (primary) or Neon free (alternative) | Shared |

### 1.2 Core business flow

```
Browse → Cart (live priced quote) → Checkout → COD  ─────────────┐
                                          └──→ PhonePe (pay) ─┐   │
                                                              ▼   ▼
                         Admin confirms → Packs → Out for delivery → Delivered
                                                              │
                              COD cash recorded / PhonePe already paid
                                                              ▼
                                      Loyalty points awarded → reorder
```

### 1.3 Engineering principles

1. **Money is integers.** All calculations run in paise (`bigint`/`number` integers). `Decimal(10,2)` in the database; conversion only at the boundary.
2. **One pricing function.** Cart view, voucher check, checkout and admin order edit all call `priceCart()`. Nothing recomputes prices elsewhere.
3. **Server is the authority.** Clients display numbers; they never submit prices, totals or discounts.
4. **Every claim of a scarce resource is atomic** (stock, voucher uses, loyalty points) — a conditional `UPDATE … WHERE` inside a transaction, never read-then-write.
5. **AI is optional.** If every AI key is deleted, every screen still renders and every number is still correct.
6. **Free-tier first.** No service is adopted until its free plan, limits and hidden costs are checked (§2).
7. **Fail loudly and safely.** Every route is wrapped; failures go to `ErrorLog`; users see a clear message, never a stack trace.

---

## 2. Cost & Technology Policy (Free Stack)

### 2.1 Approval gate

No paid dependency, subscription, usage-billed API or credit-card-required service is added without your prior written approval. Before anything is added, the PR must contain this checklist:

```
[ ] Free plan exists and is permanent (not a trial)
[ ] Commercial use is allowed on the free plan
[ ] Usage limits written down, with expected usage vs. limit
[ ] What happens at the limit (throttle / block / auto-bill)? Auto-bill = rejected
[ ] Card on file required? If yes → needs approval
[ ] Open-source or self-hostable alternative considered
[ ] Switching cost if the free plan changes (adapter interface exists?)
```

### 2.2 Verified findings (reviewed December 2026)

| Concern | Finding | Decision |
|---------|---------|----------|
| **Hosting — Vercel** | Vercel's Hobby plan is restricted to **non-commercial, personal use**; commercial use requires Pro. A pharmacy shop is commercial. | ❌ **Do not use Vercel Hobby.** Self-host (§22). |
| **Hosting — Oracle Cloud Always Free** | Always Free Arm VM allowance was **cut from 4 OCPU/24 GB to 2 OCPU/12 GB** (effective 15 Jun 2026). Idle Always-Free instances (p95 CPU < 20 % over 7 days) **may be reclaimed**. | ✅ Primary host, sized for 2 OCPU / 12 GB. Mitigations in §22. Allowance can change again — keep the stack portable (Docker). |
| **Database — Neon** | Free plan: 100 projects, **1 GB storage/project**, 100 CU-hours/project/month, **scale-to-zero after 5 min (cannot be disabled)**, no overage billing on Free (writes fail at 1 GB). | ✅ Supported alternative. Cold starts add latency; fine for admin, noticeable for checkout. |
| **Database — self-hosted PostgreSQL** | Open source; limited only by VM disk. | ✅ **Primary**, with nightly dumps to R2. |
| **Object storage — Cloudflare R2** | Free: 10 GB-month storage, 1 M Class A ops, 10 M Class B ops per month, **zero egress fees**. Free tier applies to Standard storage only. | ✅ Primary. Confirm at sign-up whether a card is required (not verified). |
| **Payments — PhonePe PG** | No setup or annual-maintenance fee advertised. **Transaction fees apply**: standard plan advertised at ~1.95–1.99 %, "free" only under a limited-period offer (T&C). Third-party reporting says a **0.4 % UPI MDR above ₹2,000 started 15 Oct 2026** — confirm with PhonePe before go-live. Business KYC onboarding required. | ⚠️ You chose PhonePe, so it stays. It is the **one unavoidable per-order cost**. COD costs nothing. Budget accordingly. |
| **SMS OTP** | Firebase phone auth is **never free** (needs Blaze + billing account). Twilio/MSG91 are paid; India also needs DLT registration. | ❌ **Removed from the default design.** Customer login uses phone + PIN (§5). SMS OTP stays as an optional, off-by-default adapter you can enable after approval. |
| **AI — Gemini API (Google AI Studio)** | Free tier exists, **no card**, but limits are reduced from time to time and shown only inside AI Studio; community-reported figures vary (hundreds to ~1,000 requests/day depending on model). Preview models are paid-only. | ✅ Optional, low-volume use only (§13). Never on a user-facing critical path. |
| **Mobile builds — Expo EAS** | Free plan = limited, **low-priority** builds per month; free accounts **cannot incur overage charges**; quota resets monthly. Local builds are a supported fallback. | ✅ Use EAS free; fall back to local Gradle build. |
| **Push — FCM / Expo Push** | No per-message charge (not re-verified in this review). | ✅ |
| **Play Store listing** | One-time developer registration fee (about US$25; not re-verified). | ⚠️ Optional. Distribute APK directly until you approve this. |
| **Domain name** | A real domain costs money (small, yearly). A free subdomain works for testing but looks untrustworthy for payments. | ⚠️ Needs your approval (Appendix D). |

> **Confidence legend used in this document:** ✅ checked against current vendor/primary sources during this review · ⚠️ widely documented but not re-checked, or depends on terms you must confirm at sign-up.

### 2.3 Final stack

**Customer app (Android)** — all open source, no runtime fees

```
React Native 0.76+ / Expo SDK 52+     TypeScript 5
Expo Router · Zustand 5 · TanStack Query 5 · NativeWind 4 · Lucide RN
expo-secure-store · expo-camera · expo-image-picker · expo-location
expo-notifications (FCM) · expo-web-browser (PhonePe redirect) · AsyncStorage
Build: EAS Build (free, low priority) or local Gradle → APK/AAB
```

**Admin panel (web)**

```
Next.js 15/16 (App Router) · TypeScript strict · Tailwind CSS 4 · shadcn/ui
TanStack Query 5 · Zustand 5 · Recharts · jsPDF + autoTable (invoice, lazy)
CSS-only animation
```

**Backend**

```
Node 22 LTS · Next.js route handlers · Prisma ORM 6 · PostgreSQL 16
Validation: Zod (all request bodies)            Money: decimal.js (bundled with Prisma)
Auth: JWT (jose) + scrypt (node:crypto)         Email: Nodemailer + any SMTP
Storage: Cloudflare R2 via aws4fetch (tiny, S3-compatible; replaces the 13 MB AWS SDK)
Payments: PhonePe REST API via fetch (no SDK dependency)
AI (optional): OpenAI-compatible HTTP client via fetch (no vendor SDK)
Scheduler: system cron / node-cron inside the container
Reverse proxy + HTTPS: Caddy (automatic Let's Encrypt)
```

### 2.4 Removed from the project

| Removed | Reason |
|---------|--------|
| Razorpay, manual UPI/QR, generic "UPI/Card" methods, `PaymentMethod` table | Only COD + PhonePe are allowed |
| Twilio / MSG91 (default path) | Paid per SMS |
| Z.AI SDK, AI image search, AI image generation | Not a stable free service; LLMs fabricate image URLs; unnecessary |
| Supabase / Azure / AWS S3 storage adapters, AWS SDK | Complexity and bundle weight for no benefit; R2 + local disk is enough |
| Web-push `PushSubscription` table | Customer client is a native app; FCM token lives in `DeviceRegistration` |
| Vercel-specific features (`okCached`, edge CDN assumptions) | Replaced by in-process cache + optional free Cloudflare proxy |

---

## 3. System Architecture

```
┌──────────────────────────┐     ┌────────────────────────────┐
│ CUSTOMER ANDROID APP     │     │ ADMIN WEB PANEL            │
│ Bearer JWT (SecureStore) │     │ httpOnly cookie            │
└────────────┬─────────────┘     └─────────────┬──────────────┘
             │ HTTPS                           │ HTTPS
             ▼                                 ▼
        ┌──────────────── Caddy (TLS, gzip) ────────────────┐
        │                                                    │
        │   Next.js app  (single container)                  │
        │   ┌──────────────────────────────────────────┐    │
        │   │ Route handlers: auth → validate → logic   │    │
        │   │   → DB → side-effects → { ok, data }      │    │
        │   └──────────────────────────────────────────┘    │
        │   Domain modules (pure, unit-tested):              │
        │    pricing/ (priceCart)   payments/ (cod, phonepe) │
        │    analytics/ (sql, stats, alerts)                 │
        │    ai/ (optional, circuit-breaker)                 │
        │   Scheduler: payment reconcile · expiry · rollups  │
        └───────┬───────────────┬──────────────┬────────────┘
                ▼               ▼              ▼
        PostgreSQL         Cloudflare R2     External (all optional / free)
        (VM disk or Neon)  (images, backups) PhonePe · FCM · SMTP · Gemini
```

### 3.1 Request pipeline

```
1. Authenticate      verifyCustomer(req) | verifyAdmin(req) + permission check
2. Validate          Zod schema → typed body (reject unknown fields)
3. Rate-limit        DB-backed counters (login, checkout, voucher attempts)
4. Business logic    pure functions (pricing, state machines) + one transaction
5. Side effects      push / email / analytics rollup — AFTER commit, best effort
6. Respond           { ok: true, data } | { ok: false, error: { code, message } }
All wrapped in withApi(handler) → try/catch → ErrorLog → safe JSON error
```

### 3.2 Module boundaries (enforced by folder + lint rule)

| Module | May import | Must not import |
|--------|-----------|-----------------|
| `pricing/` | `money`, types | Prisma, fetch, anything with I/O |
| `payments/` | `money`, Prisma, `fetch` | `ai/`, `analytics/` |
| `analytics/sql`, `analytics/stats` | Prisma, `money` | `ai/` |
| `ai/` | `analytics` (read-only results) | write access to orders, products, payments |

The last row is the safety guarantee behind "AI is optional": AI code can only read finished aggregates and write to `AiInsight`.

---
# PART II — COMMERCE DOMAIN

## 4. Data Model

### 4.1 Design rules

1. Money columns are `Decimal(10,2)`; the application converts to integer paise (`toPaise()`), calculates, and converts back.
2. Records that must survive for legal/accounting reasons (orders, prescriptions, payments) use `onDelete: Restrict`. People are deactivated or anonymised, never hard-deleted.
3. Prices shown to customers are **derived**, not stored. `Product.sellingPrice` from the previous blueprint is removed because it could drift from `mrp` and `baseDiscountPct`.
4. Lists use native `String[]`, structured data uses `Json` — not JSON-in-text.
5. Every foreign key has an index. Enumerated values are Prisma `enum`s so invalid states cannot be stored.
6. Phone numbers are stored in E.164 (`+919876543210`) after normalisation.
7. Business days are calculated in **Asia/Kolkata**; timestamps are stored in UTC.

### 4.2 Model map (43 models)

| Domain | Models |
|--------|--------|
| Identity | Customer, Admin, Address, Otp, RateLimit |
| Catalog | Category, Brand, Product, ProductImage, Banner |
| Commerce | Cart, CartItem, Order, OrderItem, OrderStatusHistory, OrderNote, **Payment** |
| Promotions | Voucher, VoucherUsage, Deal, Campaign, NewsletterSubscriber |
| Health | Prescription, ManualRequest, MedicineReminder, RefillReminder |
| Engagement | Review, WishlistItem, StockSubscription, LoyaltyTransaction |
| Notifications | NotificationTemplate, AppNotifTemplate, AppNotifLog, AppNotifPreference, DeviceRegistration, AdminNotification |
| Operations | DeliveryZone, Setting, ErrorLog, JobRun |
| Analytics | **DailySalesSummary, DailyProductSales, AiInsight** |

Removed vs. the earlier blueprint: `PaymentMethod`, `PushSubscription`. Added: `Payment`, `Banner` (the old "Offers & Banners" screen had no table), `RateLimit`, `JobRun`, and the three analytics tables.

### 4.3 Prisma schema

```prisma
generator client { provider = "prisma-client-js" }

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

// ───────────────────────────── ENUMS ─────────────────────────────
enum OrderStatus   { pending_payment pending confirmed packed out_for_delivery delivered cancelled }
enum PaymentMethod { cod phonepe }
enum PaymentStatus { created pending paid failed expired refund_pending refunded refund_failed cod_due cod_collected }
enum VoucherType   { flat percentage free_delivery }
enum VoucherScope  { cart product category brand }
enum ProductStatus { active draft hidden archived }
enum AdminRole     { super_admin admin manager }
enum LoyaltyType   { earn redeem clawback restore }

// ───────────────────────────── IDENTITY ─────────────────────────────
model Customer {
  id              String   @id @default(cuid())
  name            String   @db.VarChar(255)
  phone           String   @unique @db.VarChar(20)      // E.164, primary identifier
  email           String?  @db.VarChar(255)
  pinHash         String?  @db.VarChar(255)             // scrypt "salt:hash" (PIN mode)
  tokenVersion    Int      @default(0)                  // bump on PIN change/logout-all → old JWTs die
  isPhoneVerified Boolean  @default(false)
  isActive        Boolean  @default(true)
  loyaltyPoints   Int      @default(0)
  ordersCount     Int      @default(0)                  // delivered orders (for first-order vouchers)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  addresses       Address[]
  cart            Cart?
  orders          Order[]
  wishlist        WishlistItem[]
  reviews         Review[]
  prescriptions   Prescription[]
  manualRequests  ManualRequest[]
  loyaltyTxns     LoyaltyTransaction[]
  devices         DeviceRegistration[]
  notifLogs       AppNotifLog[]
  notifPref       AppNotifPreference?
  stockSubs       StockSubscription[]
  reminders       MedicineReminder[]
  refillReminders RefillReminder[]
  otps            Otp[]
  voucherUsages   VoucherUsage[]

  @@index([isActive])
}

model Admin {
  id           String    @id @default(cuid())
  name         String    @db.VarChar(255)
  email        String    @unique @db.VarChar(255)
  phone        String?   @db.VarChar(20)
  passwordHash String    @db.VarChar(500)
  role         AdminRole @default(admin)
  permissions  String[]                                  // empty + super_admin = all
  isActive     Boolean   @default(true)
  lastLoginAt  DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  notifications AdminNotification[]
  orderNotes    OrderNote[]
}

model Address {
  id         String  @id @default(cuid())
  customerId String
  label      String  @db.VarChar(50)
  line1      String  @db.VarChar(255)
  line2      String? @db.VarChar(255)
  city       String  @db.VarChar(100)
  district   String? @db.VarChar(100)
  state      String? @db.VarChar(100)
  pincode    String  @db.VarChar(10)
  locality   String? @db.VarChar(100)
  phone      String? @db.VarChar(20)
  lat        Decimal? @db.Decimal(9, 6)
  lng        Decimal? @db.Decimal(9, 6)
  isDefault  Boolean @default(false)

  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  orders   Order[]

  @@index([customerId])
  @@index([pincode])
}

// Optional SMS-OTP mode and email-OTP PIN recovery
model Otp {
  id         String   @id @default(cuid())
  customerId String?
  target     String   @db.VarChar(255)       // phone (sms) or email
  channel    String   @db.VarChar(10)        // sms | email
  codeHash   String   @db.VarChar(255)       // never store OTP plaintext
  purpose    String   @db.VarChar(20)        // login | register | reset_pin
  expiresAt  DateTime
  attempts   Int      @default(0)
  used       Boolean  @default(false)
  createdAt  DateTime @default(now())

  customer Customer? @relation(fields: [customerId], references: [id], onDelete: Cascade)
  @@index([target, createdAt])
}

// Generic fixed-window limiter (no Redis needed)
model RateLimit {
  key         String   @id @db.VarChar(200)  // e.g. "login:ip:1.2.3.4", "voucher:cust:abc"
  count       Int      @default(0)
  windowStart DateTime @default(now())
  @@index([windowStart])
}

// ───────────────────────────── CATALOG ─────────────────────────────
model Category {
  id           String   @id @default(cuid())
  name         String   @db.VarChar(255)
  slug         String   @unique @db.VarChar(255)
  description  String?
  image        String?  @db.VarChar(500)
  parentId     String?
  displayOrder Int      @default(0)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  parent   Category?  @relation("CategoryTree", fields: [parentId], references: [id], onDelete: SetNull)
  children Category[] @relation("CategoryTree")
  products Product[]
  @@index([parentId])
  @@index([isActive])
}

model Brand {
  id                   String   @id @default(cuid())
  name                 String   @db.VarChar(255)
  slug                 String   @unique @db.VarChar(255)
  description          String?
  logo                 String?  @db.VarChar(500)
  displayMode          String   @default("both") @db.VarChar(20)
  displayOrder         Int      @default(0)
  isFeaturedOnHomepage Boolean  @default(false)
  isActive             Boolean  @default(true)
  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt

  products Product[]
  @@index([isActive, isFeaturedOnHomepage])
}

model Product {
  id               String        @id @default(cuid())
  name             String        @db.VarChar(255)
  slug             String        @unique @db.VarChar(255)
  sku              String?       @db.VarChar(100)
  shortDescription String?       @db.VarChar(500)
  description      String?
  composition      String?       @db.VarChar(255)
  genericName      String?       @db.VarChar(255)
  manufacturer     String?       @db.VarChar(255)
  hsnCode          String?       @db.VarChar(20)
  prescriptionRequired Boolean   @default(false)
  isGeneric        Boolean       @default(false)
  brandId          String?
  categoryId       String?
  unit             String?       @db.VarChar(50)
  packSize         String?       @db.VarChar(100)

  // ── Pricing (selling price is DERIVED: mrp × (1 − discount)) ──
  mrp              Decimal       @db.Decimal(10, 2)     // tax-inclusive, as printed on pack
  baseDiscountPct  Decimal       @default(0) @db.Decimal(5, 2)
  maxDiscountPct   Decimal       @default(0) @db.Decimal(5, 2)   // hard ceiling, ≥ base
  costPrice        Decimal?      @db.Decimal(10, 2)     // tax-inclusive purchase cost
  taxPct           Decimal       @default(0) @db.Decimal(5, 2)   // GST rate included in MRP

  stock             Int          @default(0)
  lowStockThreshold Int          @default(10)
  primaryImage      String?      @db.VarChar(500)
  displayOrder      Int          @default(0)
  isFeatured        Boolean      @default(false)
  isBestSeller      Boolean      @default(false)
  isTrending        Boolean      @default(false)
  status            ProductStatus @default(active)
  avgRating         Decimal      @default(0) @db.Decimal(3, 2)
  reviewCount       Int          @default(0)
  createdAt         DateTime     @default(now())
  updatedAt         DateTime     @updatedAt

  brand      Brand?    @relation(fields: [brandId], references: [id], onDelete: SetNull)
  category   Category? @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  images     ProductImage[]
  cartItems  CartItem[]
  orderItems OrderItem[]
  wishlist   WishlistItem[]
  reviews    Review[]
  deals      Deal[]
  dailySales DailyProductSales[]
  stockSubs  StockSubscription[]
  refillReminders RefillReminder[]

  @@index([status])
  @@index([categoryId, status])
  @@index([brandId, status])
  @@index([isFeatured])
  @@index([createdAt])
  // DB CHECK constraints added in migration SQL (Prisma cannot express them):
  //  CHECK (mrp > 0)  CHECK (stock >= 0)
  //  CHECK (base_discount_pct >= 0 AND base_discount_pct <= max_discount_pct AND max_discount_pct <= 100)
  //  CHECK (cost_price IS NULL OR cost_price >= 0)
}

model ProductImage {
  id           String  @id @default(cuid())
  productId    String
  imagePath    String  @db.VarChar(500)
  altText      String? @db.VarChar(255)
  displayOrder Int     @default(0)
  isPrimary    Boolean @default(false)
  hash         String? @db.VarChar(64)       // SHA-256, duplicate detection
  createdAt    DateTime @default(now())

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@index([productId])
}

model Banner {
  id           String   @id @default(cuid())
  title        String   @db.VarChar(255)
  image        String   @db.VarChar(500)
  linkType     String?  @db.VarChar(20)      // product | category | brand | url
  linkValue    String?  @db.VarChar(500)
  displayOrder Int      @default(0)
  startsAt     DateTime?
  endsAt       DateTime?
  isActive     Boolean  @default(true)
  @@index([isActive, displayOrder])
}

// ───────────────────────────── COMMERCE ─────────────────────────────
model Cart {
  id          String   @id @default(cuid())
  customerId  String   @unique
  voucherCode String?  @db.VarChar(50)
  updatedAt   DateTime @updatedAt

  customer Customer   @relation(fields: [customerId], references: [id], onDelete: Cascade)
  items    CartItem[]
}

model CartItem {
  id        String @id @default(cuid())
  cartId    String
  productId String
  qty       Int    @default(1)                 // CHECK (qty BETWEEN 1 AND 99) in SQL

  cart    Cart    @relation(fields: [cartId], references: [id], onDelete: Cascade)
  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@unique([cartId, productId])
  @@index([productId])
}

model Order {
  id             String        @id @default(cuid())
  orderNumber    String        @unique @db.VarChar(50)        // PMS-YYMM-NNNNNN (DB sequence)
  idempotencyKey String?       @db.VarChar(100)
  customerId     String
  addressId      String?

  // Shipping snapshot
  shipName String @db.VarChar(255)
  shipPhone String @db.VarChar(20)
  shipLine1 String @db.VarChar(255)
  shipLine2 String? @db.VarChar(255)
  shipCity String @db.VarChar(100)
  shipDistrict String? @db.VarChar(100)
  shipState String? @db.VarChar(100)
  shipPincode String @db.VarChar(10)
  shipLocality String? @db.VarChar(100)

  // Pricing snapshot (all tax-inclusive unless named otherwise)
  mrpTotal         Decimal @db.Decimal(10, 2)   // Σ mrp × qty
  productDiscount  Decimal @default(0) @db.Decimal(10, 2)   // base/deal/upgrade discount
  voucherDiscount  Decimal @default(0) @db.Decimal(10, 2)
  itemsNet         Decimal @db.Decimal(10, 2)   // mrpTotal − productDiscount − voucherDiscount
  deliveryCharge   Decimal @default(0) @db.Decimal(10, 2)
  loyaltyDiscount  Decimal @default(0) @db.Decimal(10, 2)   // points used as tender
  roundOff         Decimal @default(0) @db.Decimal(10, 2)
  grandTotal       Decimal @db.Decimal(10, 2)   // itemsNet + delivery − loyalty + roundOff
  taxableTotal     Decimal @default(0) @db.Decimal(10, 2)   // informational (invoice)
  taxTotal         Decimal @default(0) @db.Decimal(10, 2)   // informational: already inside itemsNet

  voucherCode           String? @db.VarChar(50)
  loyaltyPointsRedeemed Int     @default(0)
  loyaltyPointsEarned   Int     @default(0)

  status         OrderStatus   @default(pending)
  paymentMethod  PaymentMethod
  source         String        @default("app") @db.VarChar(20)   // app | admin | prescription
  customerNote   String?
  estimatedDelivery DateTime?
  confirmedAt    DateTime?
  deliveredAt    DateTime?
  cancelledAt    DateTime?
  cancelReason   String?
  stockReleased  Boolean       @default(false)   // idempotency flag for restore
  rxRequired     Boolean       @default(false)   // contains prescription-only items
  rxVerifiedAt   DateTime?                       // pharmacist sign-off; order cannot be confirmed before this when rxRequired
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt

  customer Customer @relation(fields: [customerId], references: [id], onDelete: Restrict)
  address  Address? @relation(fields: [addressId], references: [id], onDelete: SetNull)
  items    OrderItem[]
  history  OrderStatusHistory[]
  adminNotes OrderNote[]
  payments Payment[]
  voucherUsage VoucherUsage?

  @@unique([customerId, idempotencyKey])
  @@index([customerId, createdAt])
  @@index([status, createdAt])
  @@index([createdAt])
  @@index([deliveredAt])
}

model OrderItem {
  id             String  @id @default(cuid())
  orderId        String
  productId      String?
  name           String  @db.VarChar(255)       // snapshots
  hsnCode        String? @db.VarChar(20)
  qty            Int
  mrp            Decimal @db.Decimal(10, 2)     // unit
  unitPrice      Decimal @db.Decimal(10, 2)     // unit price after product discount (before voucher)
  discountPct    Decimal @db.Decimal(5, 2)      // effective product discount %
  voucherShare   Decimal @default(0) @db.Decimal(10, 2)   // voucher discount allocated to this line (total, not per unit)
  lineNet        Decimal @db.Decimal(10, 2)     // unitPrice × qty − voucherShare
  taxPct         Decimal @db.Decimal(5, 2)
  taxableAmount  Decimal @db.Decimal(10, 2)
  taxAmount      Decimal @db.Decimal(10, 2)
  costPrice      Decimal? @db.Decimal(10, 2)    // unit cost snapshot for profit

  order   Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  product Product? @relation(fields: [productId], references: [id], onDelete: SetNull)
  @@index([orderId])
  @@index([productId])
}

model OrderStatusHistory {
  id        String      @id @default(cuid())
  orderId   String
  status    OrderStatus
  note      String?
  createdBy String      @default("system") @db.VarChar(80)
  createdAt DateTime    @default(now())
  order Order @relation(fields: [orderId], references: [id], onDelete: Cascade)
  @@index([orderId])
}

model OrderNote {
  id        String   @id @default(cuid())
  orderId   String
  adminId   String?
  note      String
  createdAt DateTime @default(now())
  order Order  @relation(fields: [orderId], references: [id], onDelete: Cascade)
  admin Admin? @relation(fields: [adminId], references: [id], onDelete: SetNull)
  @@index([orderId])
}

/// One row per payment ATTEMPT (an order can have several PhonePe attempts)
model Payment {
  id               String        @id @default(cuid())
  orderId          String
  method           PaymentMethod
  status           PaymentStatus @default(created)
  amount           Decimal       @db.Decimal(10, 2)
  merchantOrderId  String?       @unique @db.VarChar(64)   // PhonePe: unique per attempt
  providerOrderId  String?       @db.VarChar(100)          // PhonePe orderId
  providerTxnId    String?       @db.VarChar(100)
  failureCode      String?       @db.VarChar(100)
  rawResponse      Json?                                    // last provider payload (no secrets)
  expiresAt        DateTime?
  paidAt           DateTime?
  collectedBy      String?       @db.VarChar(80)           // COD: admin who recorded cash
  refundMerchantId String?       @unique @db.VarChar(64)
  refundedAmount   Decimal       @default(0) @db.Decimal(10, 2)
  createdAt        DateTime      @default(now())
  updatedAt        DateTime      @updatedAt

  order Order @relation(fields: [orderId], references: [id], onDelete: Restrict)
  @@index([orderId])
  @@index([status, expiresAt])
}

// ───────────────────────────── PROMOTIONS ─────────────────────────────
model Voucher {
  id                 String       @id @default(cuid())
  code               String       @unique @db.VarChar(50)      // stored UPPERCASE, trimmed
  description        String?
  type               VoucherType
  value              Decimal      @default(0) @db.Decimal(10, 2)   // ₹ for flat, % for percentage, unused for free_delivery
  minSubtotal        Decimal      @default(0) @db.Decimal(10, 2)   // on ELIGIBLE lines, after product discounts
  maxDiscount        Decimal?     @db.Decimal(10, 2)               // cap (percentage type)
  scope              VoucherScope @default(cart)
  scopeIds           String[]                                       // product/category/brand ids when scope ≠ cart
  maxUses            Int          @default(0)                       // 0 = unlimited (total)
  maxUsesPerCustomer Int          @default(1)                       // 0 = unlimited
  firstOrderOnly     Boolean      @default(false)
  usedCount          Int          @default(0)
  startsAt           DateTime
  endsAt             DateTime?
  isActive           Boolean      @default(true)
  createdAt          DateTime     @default(now())
  updatedAt          DateTime     @updatedAt

  usages VoucherUsage[]
  @@index([isActive, startsAt, endsAt])
  // CHECK (type <> 'percentage' OR (value > 0 AND value <= 100))
  // CHECK (type <> 'flat' OR value > 0)
}

model VoucherUsage {
  id             String    @id @default(cuid())
  voucherId      String
  orderId        String    @unique
  customerId     String
  discountAmount Decimal   @db.Decimal(10, 2)
  releasedAt     DateTime?                // set when the order is cancelled/expired → use returned
  createdAt      DateTime  @default(now())

  voucher  Voucher  @relation(fields: [voucherId], references: [id], onDelete: Restrict)
  order    Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Restrict)
  @@index([voucherId, customerId])
}

/// Time-boxed product discount. Replaces (never stacks with) baseDiscountPct while active.
model Deal {
  id           String   @id @default(cuid())
  productId    String
  discountPct  Decimal  @db.Decimal(5, 2)     // validated ≤ product.maxDiscountPct at save time
  startsAt     DateTime
  endsAt       DateTime
  isActive     Boolean  @default(true)
  displayLabel String?  @db.VarChar(100)
  createdAt    DateTime @default(now())
  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@index([productId, isActive, startsAt, endsAt])
}

model Campaign {
  id          String    @id @default(cuid())
  name        String    @db.VarChar(255)
  slug        String    @unique @db.VarChar(255)
  description String?
  type        String    @db.VarChar(50)
  startsAt    DateTime
  endsAt      DateTime?
  isActive    Boolean   @default(true)
  createdAt   DateTime  @default(now())
}

model NewsletterSubscriber {
  id             String    @id @default(cuid())
  email          String    @unique @db.VarChar(255)
  name           String?   @db.VarChar(255)
  isActive       Boolean   @default(true)
  subscribedAt   DateTime  @default(now())
  unsubscribedAt DateTime?
}

// ───────────────────────────── HEALTH ─────────────────────────────
model Prescription {
  id           String   @id @default(cuid())
  customerId   String
  images       String[]                        // private R2 object keys
  notes        String?
  status       String   @default("pending") @db.VarChar(20)  // pending | verified | rejected | completed
  verifiedBy   String?  @db.VarChar(80)
  verifiedAt   DateTime?
  rejectReason String?
  orderId      String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Restrict)
  @@index([customerId])
  @@index([status, createdAt])
}

model ManualRequest {
  id           String   @id @default(cuid())
  customerId   String
  medicineName String   @db.VarChar(255)
  composition  String?  @db.VarChar(255)
  quantity     String?  @db.VarChar(100)
  notes        String?
  status       String   @default("pending") @db.VarChar(20)  // pending | completed | unavailable
  orderId      String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Restrict)
  @@index([customerId])
  @@index([status, createdAt])
}

model MedicineReminder {
  id               String    @id @default(cuid())
  customerId       String
  productName      String    @db.VarChar(255)
  dosage           String    @db.VarChar(100)
  frequency        String    @db.VarChar(50)
  times            String[]                       // ["08:00","20:00"] (IST)
  isActive         Boolean   @default(true)
  lastReminderSent DateTime?
  createdAt        DateTime  @default(now())
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  @@index([customerId])
}

model RefillReminder {
  id            String    @id @default(cuid())
  customerId    String
  productId     String
  intervalDays  Int
  lastOrderDate DateTime?
  isActive      Boolean   @default(true)
  createdAt     DateTime  @default(now())
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  product  Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@index([customerId])
}

// ───────────────────────────── ENGAGEMENT ─────────────────────────────
model Review {
  id         String   @id @default(cuid())
  productId  String
  customerId String?
  rating     Int                                  // CHECK 1..5
  title      String?  @db.VarChar(255)
  body       String?
  status     String   @default("pending") @db.VarChar(20)   // pending | approved | rejected
  modSource  String?  @db.VarChar(20)             // rules | ai | admin
  modNote    String?
  createdAt  DateTime @default(now())
  product  Product   @relation(fields: [productId], references: [id], onDelete: Cascade)
  customer Customer? @relation(fields: [customerId], references: [id], onDelete: SetNull)
  @@unique([productId, customerId])
  @@index([status, createdAt])
}

model WishlistItem {
  id         String   @id @default(cuid())
  customerId String
  productId  String
  createdAt  DateTime @default(now())
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  product  Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@unique([customerId, productId])
}

model StockSubscription {
  id         String    @id @default(cuid())
  customerId String
  productId  String
  notifiedAt DateTime?
  createdAt  DateTime  @default(now())
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  product  Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@unique([customerId, productId])
}

model LoyaltyTransaction {
  id          String      @id @default(cuid())
  customerId  String
  type        LoyaltyType
  points      Int                                 // + earn/restore, − redeem/clawback
  orderId     String?     @db.VarChar(50)
  description String      @db.VarChar(255)
  createdAt   DateTime    @default(now())
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  @@unique([orderId, type])                        // idempotency: one earn, one redeem, one clawback, one restore per order
  @@index([customerId, createdAt])
}

// ───────────────────────────── NOTIFICATIONS ─────────────────────────────
model NotificationTemplate {
  id        String  @id @default(cuid())
  key       String  @unique @db.VarChar(100)
  channel   String  @db.VarChar(10)               // email | push | in_app | sms
  subject   String? @db.VarChar(255)
  body      String
  variables String[]
  isActive  Boolean @default(true)
}

model AppNotifTemplate {
  id            String  @id @default(cuid())
  key           String  @unique @db.VarChar(100)
  title         String  @db.VarChar(255)
  body          String
  category      String  @default("general") @db.VarChar(50)
  isActive      Boolean @default(true)
  triggerEvent  String? @db.VarChar(50)
  logs AppNotifLog[]
}

model AppNotifLog {
  id          String    @id @default(cuid())
  customerId  String
  templateId  String?
  title       String    @db.VarChar(255)
  body        String
  status      String    @default("sent") @db.VarChar(20)   // sent | delivered | read | clicked
  sentAt      DateTime  @default(now())
  readAt      DateTime?
  customer Customer         @relation(fields: [customerId], references: [id], onDelete: Cascade)
  template AppNotifTemplate? @relation(fields: [templateId], references: [id], onDelete: SetNull)
  @@index([customerId, sentAt])
}

model AppNotifPreference {
  id                String  @id @default(cuid())
  customerId        String  @unique
  orderUpdates      Boolean @default(true)
  promotions        Boolean @default(true)
  backInStock       Boolean @default(true)
  priceDrops        Boolean @default(false)
  medicineReminders Boolean @default(true)
  reviewRequests    Boolean @default(true)
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
}

model DeviceRegistration {
  id         String   @id @default(cuid())
  customerId String
  deviceId   String   @unique @db.VarChar(100)
  platform   String   @db.VarChar(20)
  fcmToken   String?  @db.VarChar(500)
  isActive   Boolean  @default(true)
  lastSeenAt DateTime @default(now())
  customer Customer @relation(fields: [customerId], references: [id], onDelete: Cascade)
  @@index([customerId])
}

model AdminNotification {
  id        String    @id @default(cuid())
  adminId   String?
  type      String    @db.VarChar(50)      // new_order, low_stock, payment_failed, ...
  title     String    @db.VarChar(255)
  message   String
  severity  String    @default("info") @db.VarChar(20)
  isRead    Boolean   @default(false)
  link      String?   @db.VarChar(500)
  dedupeKey String?   @db.VarChar(120)     // prevents alert spam (e.g. "low_stock:<productId>:2026-12-10")
  createdAt DateTime  @default(now())
  admin Admin? @relation(fields: [adminId], references: [id], onDelete: Cascade)
  @@unique([dedupeKey])
  @@index([adminId, isRead])
}

// ───────────────────────────── OPERATIONS ─────────────────────────────
model DeliveryZone {
  id                    String   @id @default(cuid())
  name                  String   @db.VarChar(255)
  localities            String[]
  pincodes              String[]
  deliveryFee           Decimal  @db.Decimal(10, 2)
  freeDeliveryThreshold Decimal  @default(0) @db.Decimal(10, 2)   // 0 = never free
  minOrderValue         Decimal  @default(0) @db.Decimal(10, 2)
  codAllowed            Boolean  @default(true)
  estimatedMinutes      Int      @default(120)
  isActive              Boolean  @default(true)
  displayOrder          Int      @default(0)
  @@index([isActive])
}

model Setting {
  key       String   @id @db.VarChar(100)
  value     Json
  category  String   @db.VarChar(50)
  updatedAt DateTime @updatedAt
}

model ErrorLog {
  id         String   @id @default(cuid())
  at         DateTime @default(now())
  severity   String   @default("error") @db.VarChar(20)
  module     String?  @db.VarChar(100)
  endpoint   String?  @db.VarChar(500)
  method     String?  @db.VarChar(10)
  message    String
  stack      String?
  statusCode Int?
  resolved   Boolean  @default(false)
  @@index([severity, at])
  @@index([module])
}

/// Scheduler bookkeeping + single-runner lock
model JobRun {
  id         String    @id @default(cuid())
  job        String    @db.VarChar(80)
  startedAt  DateTime  @default(now())
  finishedAt DateTime?
  ok         Boolean?
  detail     Json?
  @@index([job, startedAt])
}

// ───────────────────────────── ANALYTICS (pre-aggregated) ─────────────────────────────
/// One row per IST calendar day. Rebuilt nightly; patched incrementally on order events.
model DailySalesSummary {
  day              DateTime @id @db.Date               // IST date
  ordersPlaced     Int      @default(0)                // all non-draft orders created that day
  ordersDelivered  Int      @default(0)                // delivered that day
  ordersCancelled  Int      @default(0)
  unitsDelivered   Int      @default(0)
  gmv              Decimal  @default(0) @db.Decimal(12, 2)   // Σ grandTotal of orders placed (non-cancelled)
  revenue          Decimal  @default(0) @db.Decimal(12, 2)   // Σ grandTotal of orders DELIVERED that day
  netSales         Decimal  @default(0) @db.Decimal(12, 2)   // Σ taxableTotal delivered (ex-GST, ex-delivery)
  taxCollected     Decimal  @default(0) @db.Decimal(12, 2)
  deliveryIncome   Decimal  @default(0) @db.Decimal(12, 2)
  productDiscount  Decimal  @default(0) @db.Decimal(12, 2)
  voucherDiscount  Decimal  @default(0) @db.Decimal(12, 2)
  loyaltyRedeemed  Decimal  @default(0) @db.Decimal(12, 2)
  cogs             Decimal  @default(0) @db.Decimal(12, 2)   // Σ ex-tax cost × qty (items with cost only)
  costCoveredSales Decimal  @default(0) @db.Decimal(12, 2)   // net sales of items that HAD a cost → profit coverage %
  codOrders        Int      @default(0)
  phonepeOrders    Int      @default(0)
  phonepeFailed    Int      @default(0)
  phonepeCollected Decimal  @default(0) @db.Decimal(12, 2)   // Σ paid PhonePe amount (for estimated gateway fees)
  newCustomers     Int      @default(0)
  repeatCustomers  Int      @default(0)                // distinct customers with ≥1 prior delivered order
  avgDeliveryMins  Int?
  computedAt       DateTime @default(now())
}

model DailyProductSales {
  day        DateTime @db.Date
  productId  String
  units      Int      @default(0)
  netSales   Decimal  @default(0) @db.Decimal(12, 2)  // ex-GST
  cogs       Decimal  @default(0) @db.Decimal(12, 2)
  discount   Decimal  @default(0) @db.Decimal(12, 2)
  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  @@id([day, productId])
  @@index([productId, day])
}

/// Cached AI (or rule-based) insight text — see §13
model AiInsight {
  id         String   @id @default(cuid())
  kind       String   @db.VarChar(40)       // daily_summary | weekly_summary | product_copy | marketing_copy
  periodKey  String   @db.VarChar(40)       // "2026-12-09", "2026-W50", product id…
  source     String   @db.VarChar(10)       // ai | rules
  inputHash  String   @db.VarChar(64)       // SHA-256 of the facts sent → skip duplicate calls
  content    Json
  model      String?  @db.VarChar(80)
  createdAt  DateTime @default(now())
  @@unique([kind, periodKey, source])
  @@index([kind, createdAt])
}
```

### 4.4 Required SQL beyond Prisma

```sql
-- Order numbers: gap-free enough, collision-free, no race
CREATE SEQUENCE order_number_seq START 1;
-- generateOrderNumber() = 'PMS-' || to_char(now() AT TIME ZONE 'Asia/Kolkata','YYMM') || '-' || lpad(nextval('order_number_seq')::text, 6, '0')

-- Partial index: the hot "open orders" query
CREATE INDEX orders_open_idx ON "Order"(status, "createdAt") WHERE status IN ('pending_payment','pending','confirmed','packed','out_for_delivery');

-- Exactly one PhonePe attempt can be live per order
CREATE UNIQUE INDEX payment_one_live_attempt ON "Payment"("orderId") WHERE method = 'phonepe' AND status IN ('created','pending');

-- Case-insensitive search on product names/composition
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX product_search_trgm ON "Product" USING gin ((name || ' ' || coalesce(composition,'') || ' ' || coalesce("genericName",'')) gin_trgm_ops);
```

`pg_trgm` is a bundled PostgreSQL extension (free) and replaces five-field `contains` scans.

---

## 5. Authentication

### 5.1 Why this changed

The previous design relied on SMS OTP through Twilio/MSG91. SMS is the one recurring per-user cost that grows with usage, and Firebase phone auth is also paid (§2.2). So the default is **zero-cost phone + PIN**, with SMS OTP kept as a drop-in adapter.

### 5.2 Customer auth (default: phone + PIN)

```
REGISTER   POST /api/auth/register  { phone, name, pin, address{...}, email? }
           → normalise phone to E.164 → reject if exists → scrypt(pin) → create Customer
           → return { token, customer }
LOGIN      POST /api/auth/login     { phone, pin }
           → constant-time compare → issue JWT
RESET PIN  POST /api/auth/reset-pin/request { phone }  → email OTP if customer has an email (free SMTP)
           POST /api/auth/reset-pin/confirm { phone, code, newPin }
           No email on file → admin resets from Customers screen after phone verification by call
CHANGE PIN POST /api/auth/change-pin (Bearer) { oldPin, newPin }
```

**PIN policy:** 6 digits; reject trivial ones (`000000`, `123456`, repeated/sequential); hashed with scrypt (16-byte salt, N=2^15); never logged.

**Throttling (DB `RateLimit`):** 5 failed logins per phone per 15 min and 20 per IP per hour → 15-minute lockout. Registration: 5 per IP per hour.

**Honest trade-off:** a PIN proves the person knows a secret, not that they own the phone number. Mitigations that cost nothing: COD orders are confirmed by the store calling the number (§7.8), delivery hands over to a person at the address, and per-phone/IP limits block enumeration. If fake registrations become a problem, enable SMS OTP (below) — that needs your approval.

### 5.3 Optional: SMS OTP adapter (off by default)

```typescript
interface OtpSender { send(phoneE164: string, code: string): Promise<void> }
// Setting auth.mode = "pin" (default) | "pin_plus_otp"
// Implementations: Msg91Sender, TwilioSender — each behind the approval gate (§2.1)
```

When enabled: registration and PIN reset require an OTP (6 digits, hashed in `Otp.codeHash`, 10-minute expiry, 5 attempts, 5 sends/hour/number). Login stays PIN-only so recurring logins cost nothing.

### 5.4 Tokens

| | Customer | Admin |
|--|----------|-------|
| Credential | Phone + PIN | Email + password |
| Token | JWT (HS256, `jose`), 30 days, rotated on PIN change (`tokenVersion` claim checked against a 30 s in-process cache) | JWT in `httpOnly; Secure; SameSite=Lax` cookie, 7 days (30 with "remember") |
| Storage | `expo-secure-store` | Cookie only |
| Transport | `Authorization: Bearer` | Cookie |

Admin passwords: scrypt with 16-byte salt, minimum 10 characters. Admin login: 5 attempts / 5 min / IP. Every admin route calls `requirePermission(key)`.

### 5.5 Permissions

```typescript
export const PERMISSIONS = [
  "dashboard", "analytics", "products", "brands", "categories",
  "orders", "payments", "prescriptions", "manual-requests", "customers", "reviews",
  "offers", "deals", "vouchers", "campaigns", "ai-tools", "newsletter", "app-notifications",
  "delivery-zones", "reports", "notification-templates", "settings", "admins", "error-logs",
] as const;
// super_admin → all. admin → listed keys. manager → default subset: orders, prescriptions, customers, products(read)
// "payments" gates refunds and COD cash recording; "analytics" gates profit/cost figures.
```

Profit, cost and margin fields are visible only with the `analytics` permission; they are stripped server-side for other roles.

---
## 6. Discount & Pricing System

This is the heart of the money logic. It is specified as **one pure function** so it can be tested exhaustively and reused everywhere.

### 6.1 Vocabulary

| Term | Meaning |
|------|---------|
| **MRP** | Printed maximum retail price, **GST-inclusive** (Indian law). Prices are never "MRP + tax". |
| **Product discount** | Discount configured on the product (`baseDiscountPct`), a running **Deal**, or the **cart-threshold upgrade**. Changes the unit price. |
| **Floor price** | Lowest allowed unit price = price at `maxDiscountPct` (and not below cost, if cost-floor is on). |
| **Headroom** | How much more discount a line can take before hitting its floor: `lineTotal − floorUnit × qty`. |
| **Voucher** | Code-based extra discount (flat, percentage, free delivery). Limited by headroom. |
| **Loyalty points** | A **payment tender** (1 point = ₹1), not a price discount. Capped per order. |
| **Paise / bps** | Integer money (₹1 = 100 paise) and integer percentages (1 % = 100 bps). No floating point anywhere in pricing. |

### 6.2 Discount types and how they combine

| # | Type | Where configured | Effect | Stacks with |
|---|------|------------------|--------|-------------|
| 1 | **Base discount** | Product (`baseDiscountPct`) | Lowers unit price | — (baseline) |
| 2 | **Deal** | Admin → Deals | While active, **replaces** base discount if higher. Never adds to it. | Upgrade (still ≤ max) and voucher |
| 3 | **Cart-threshold upgrade** | Setting `pricing.upgradeThreshold` | When pre-upgrade subtotal ≥ threshold, lines below their max are raised to `maxDiscountPct` | Voucher (but headroom is then 0) |
| 4 | **Voucher** | Admin → Vouchers | Flat / percentage / free-delivery; one per order | Everything above, bounded by headroom |
| 5 | **Loyalty redemption** | Customer choice | Reduces amount payable; not tax-affecting | Everything |

**Hard ceilings, in priority order**

1. `unitPrice ≥ floorUnit` always (`floorUnit` = price at `maxDiscountPct`). A product with `maxDiscountPct = 0` is sold at MRP.
2. If `pricing.enforceCostFloor = true` (default) and `costPrice` is known: `floorUnit = max(floorUnit, costPrice)` — the shop never sells below cost.
3. Voucher discount ≤ total headroom of eligible lines.
4. Loyalty tender ≤ `pricing.loyaltyMaxPct` of items net (default 20 %, validated 0–50 %).

> **Consequence to be aware of:** because ceiling 1 is a hard rule, a percentage voucher gives **nothing** on a product already at its maximum discount. This is by design (margin protection). The admin voucher screen shows a live preview of how many catalog products currently have headroom, so a voucher is never launched blind (§6.8).

### 6.3 Rounding rules (one place, never improvised)

| Quantity | Rule |
|----------|------|
| Unit price after discount | `ceil(mrp × (10000 − bps) / 10000)` — store-favourable, guarantees the discount never exceeds the configured percentage |
| Percentage voucher | `floor(base × bps / 10000)` |
| Voucher allocation across lines | Largest-remainder method so shares sum **exactly** to the voucher discount; ties broken by cart line order |
| Taxable value (GST extraction) | `round-half-up(lineNet × 10000 / (10000 + taxBps))`; `tax = lineNet − taxable` |
| Grand total | Round-half-up to the nearest ₹1; difference stored in `roundOff` (|roundOff| ≤ ₹0.50) |
| Loyalty cap | `floor` points |

### 6.4 The pricing function

```typescript
// src/lib/pricing/price-cart.ts   — PURE: no Prisma, no fetch, no Date.now()
export type Paise = number;                 // integer
export type Bps   = number;                 // integer, 100 bps = 1 %

export interface LineInput {
  productId: string; name: string; qty: number;             // 1..99
  mrp: Paise; taxBps: Bps;
  baseBps: Bps; maxBps: Bps;                                  // baseBps ≤ maxBps
  dealBps?: Bps;                                              // active deal at `now`, resolved by caller
  costPrice?: Paise;                                          // tax-inclusive, optional
  categoryId?: string; brandId?: string;
  available: boolean; stock: number;                          // from DB
}

export interface VoucherInput {
  code: string; type: "flat" | "percentage" | "free_delivery";
  value: Paise | Bps;                                         // paise for flat, bps for percentage
  minSubtotal: Paise; maxDiscount?: Paise;
  scope: "cart" | "product" | "category" | "brand"; scopeIds: string[];
  // pre-evaluated by the caller from DB state:
  state: "ok" | "not_found" | "inactive" | "not_started" | "expired" | "exhausted"
       | "customer_limit" | "first_order_only";
}

export interface PricingInput {
  lines: LineInput[];
  settings: {
    upgradeThreshold: Paise;           // 0 = feature off
    enforceCostFloor: boolean;
    loyaltyMaxBps: Bps;                // e.g. 2000 = 20 %
    pointValue: Paise;                 // 100
    roundTo: Paise;                    // 100
  };
  voucher?: VoucherInput;
  loyalty: { requestedPoints: number; balance: number };
  delivery: { matched: boolean; fee: Paise; freeThreshold: Paise; minOrder: Paise };
  mode: "quote" | "checkout";          // checkout: stock/availability problems are blocking errors
}

export interface PricedLine {
  productId: string; name: string; qty: number; mrp: Paise;
  discountBps: Bps; unitPrice: Paise; floorUnit: Paise;
  lineMrp: Paise; lineProduct: Paise;          // unitPrice × qty
  voucherShare: Paise; lineNet: Paise;
  taxBps: Bps; taxable: Paise; tax: Paise;
  costPrice?: Paise; source: "base" | "deal" | "upgrade";
}

export interface PricingResult {
  lines: PricedLine[];
  mrpTotal: Paise; productDiscount: Paise; voucherDiscount: Paise;
  itemsNet: Paise; deliveryCharge: Paise; loyaltyPointsUsed: number; loyaltyDiscount: Paise;
  roundOff: Paise; grandTotal: Paise; taxableTotal: Paise; taxTotal: Paise;
  upgrade: { enabled: boolean; unlocked: boolean; remainingToUnlock: Paise };
  voucher?: { code: string; applied: boolean; discount: Paise; capped: boolean };
  messages: { level: "info" | "warn"; code: string; text: string }[];
  errors:   { code: string; text: string; productId?: string }[];   // non-empty ⇒ cannot check out
}

export function priceCart(input: PricingInput): PricingResult { /* §6.5 */ }
```

The caller (`quoteCart()` for the app, `checkout()` for orders) loads rows, resolves deals for "now", evaluates voucher state, and passes plain numbers in. `priceCart` never touches the clock or database, so the same input always yields the same output.

### 6.5 Algorithm (order of operations is part of the contract)

```
STEP 0  VALIDATE LINES
        qty must be an integer 1..99; duplicates merged by productId.
        unavailable (draft/hidden/archived)  → error PRODUCT_UNAVAILABLE   (quote: warn + exclude)
        stock < qty                          → error INSUFFICIENT_STOCK    (quote: warn)
        baseBps > maxBps or mrp ≤ 0          → error BAD_PRODUCT_CONFIG (also logged; admin alert)

STEP 1  PRODUCT DISCOUNT
        effBps   = min(max(baseBps, dealBps ?? 0), maxBps)
        floorUnit= ceilDiv(mrp × (10000 − maxBps), 10000)
        if enforceCostFloor and costPrice and costPrice ≤ mrp: floorUnit = max(floorUnit, costPrice)
        unitPrice= max(ceilDiv(mrp × (10000 − effBps), 10000), floorUnit)
        source   = "deal" if dealBps > baseBps else "base"

STEP 2  CART-THRESHOLD UPGRADE   (evaluated ONCE, on the pre-upgrade subtotal)
        subtotal₁ = Σ unitPrice × qty
        if upgradeThreshold > 0:
            if subtotal₁ ≥ upgradeThreshold → for every line with effBps < maxBps:
                   effBps = maxBps; unitPrice = floorUnit_at_max; source = "upgrade"
            else remainingToUnlock = upgradeThreshold − subtotal₁   (shown as a nudge in the app)
        No re-test after upgrading → no oscillation when the upgrade lowers the subtotal.

STEP 3  VOUCHER   (at most one; checked top-to-bottom, first failure wins)
        state ≠ ok                                   → map to error code (§6.6), voucher not applied
        eligible = lines matching scope (cart = all; product/category/brand by scopeIds)
        eligible empty                               → VOUCHER_NO_ELIGIBLE_ITEMS
        base = Σ lineProduct over eligible
        base < minSubtotal                           → VOUCHER_MIN_SUBTOTAL (message includes ₹ still needed)
        raw  = flat: min(value, base)
               percentage: min(floor(base × value / 10000), maxDiscount ?? ∞)
               free_delivery: 0 (handled in STEP 5)
        headroomᵢ = lineProductᵢ − floorUnitᵢ × qtyᵢ   (≥ 0)
        discount  = min(raw, Σ headroomᵢ)            capped = discount < raw
        type ≠ free_delivery and discount = 0        → VOUCHER_NO_HEADROOM
        voucherShareᵢ = largest-remainder split of discount, weights = headroomᵢ
                        ⇒ Σ shareᵢ = discount exactly and shareᵢ ≤ headroomᵢ for every line

STEP 4  ITEMS NET
        lineNetᵢ = lineProductᵢ − voucherShareᵢ
        itemsNet = Σ lineNetᵢ

STEP 5  DELIVERY
        delivery.matched = false (checkout)          → error DELIVERY_UNAVAILABLE
        itemsNet < minOrder                           → error MIN_ORDER_NOT_MET
        fee = 0 if voucher.type = free_delivery (applied)
                 or (freeThreshold > 0 and itemsNet ≥ freeThreshold)
              else delivery.fee
        The free-delivery threshold is tested on itemsNet (after product + voucher discounts, before loyalty).

STEP 6  LOYALTY (tender)
        capPoints = floor(itemsNet × loyaltyMaxBps / 10000 / pointValue)
        used      = min(requestedPoints, balance, capPoints, floor(itemsNet / pointValue))
        loyaltyDiscount = used × pointValue           (points never pay for delivery)

STEP 7  GST EXTRACTION (informational; prices already include GST)
        taxableᵢ = roundHalfUp(lineNetᵢ × 10000 / (10000 + taxBpsᵢ));  taxᵢ = lineNetᵢ − taxableᵢ

STEP 8  TOTAL
        pre        = itemsNet + deliveryCharge − loyaltyDiscount
        grandTotal = roundHalfUp(pre / roundTo) × roundTo
        roundOff   = grandTotal − pre
        mode = checkout and errors.length > 0 → caller must abort
```

**Why GST is extracted, not added.** MRP on Indian medicine packs already includes GST. The earlier formula (`… + taxTotal`) added tax on top of an inclusive price, over-charging customers. Now `grandTotal` never adds tax; the tax split exists for the invoice and for the analytics "net sales (ex-GST)" figure.

### 6.6 Voucher validation (server-side, in this order)

| Check | Error code | Message shown |
|-------|-----------|---------------|
| Code normalised (`trim().toUpperCase()`), lookup | `VOUCHER_INVALID` | "This code isn't valid." (same text for unknown **and** inactive, to prevent code probing) |
| `startsAt ≤ now` | `VOUCHER_NOT_STARTED` | "This offer starts on {date}." |
| `endsAt` null or > now | `VOUCHER_EXPIRED` | "This offer has expired." |
| `maxUses = 0` or `usedCount < maxUses` | `VOUCHER_EXHAUSTED` | "This offer is fully redeemed." |
| Customer's non-released uses < `maxUsesPerCustomer` (0 = unlimited) | `VOUCHER_CUSTOMER_LIMIT` | "You've already used this offer." |
| `firstOrderOnly` → customer `ordersCount = 0` and no open order | `VOUCHER_FIRST_ORDER_ONLY` | "Valid on your first order only." |
| Eligible items exist | `VOUCHER_NO_ELIGIBLE_ITEMS` | "This offer doesn't apply to items in your cart." |
| Eligible subtotal ≥ `minSubtotal` | `VOUCHER_MIN_SUBTOTAL` | "Add ₹{x} more of eligible items to use this offer." |
| Headroom > 0 | `VOUCHER_NO_HEADROOM` | "Items in your cart are already at their lowest price." |

Attempts to `POST /api/cart/voucher` are rate-limited to 10 per 10 minutes per customer.

A voucher stays attached to the cart (`Cart.voucherCode`) but is **re-validated on every cart read and at checkout**. If it has become invalid (expired, items removed), the response removes it and returns a `warn` message — the customer is never charged against a stale discount.

### 6.7 Atomic redemption (no oversell, no double use)

At checkout, **inside the order transaction**, after re-pricing:

```sql
-- 1) Claim a global use. 0 rows updated ⇒ exhausted/expired/disabled → abort checkout with VOUCHER_EXHAUSTED
UPDATE "Voucher"
   SET "usedCount" = "usedCount" + 1
 WHERE id = $1 AND "isActive"
   AND "startsAt" <= now() AND ("endsAt" IS NULL OR "endsAt" > now())
   AND ("maxUses" = 0 OR "usedCount" < "maxUses");

-- 2) Serialise the per-customer check (two taps at once cannot both pass)
SELECT pg_advisory_xact_lock(hashtext($voucherId || ':' || $customerId));
SELECT count(*) FROM "VoucherUsage"
 WHERE "voucherId" = $1 AND "customerId" = $2 AND "releasedAt" IS NULL;   -- must be < maxUsesPerCustomer (if > 0)

-- 3) Record the use (orderId is UNIQUE → one voucher per order)
INSERT INTO "VoucherUsage"(...) VALUES (...);
```

Any failure rolls the whole checkout back — stock, points and voucher stay untouched.

**Release.** When an order is cancelled, or a PhonePe payment expires/fails permanently (§7.6): set `VoucherUsage.releasedAt = now()` **only if it is null**, then `UPDATE Voucher SET usedCount = usedCount − 1 WHERE usedCount > 0`. The null-check makes release idempotent.

### 6.8 Admin-side guard rails

| Screen | Validation |
|--------|-----------|
| **Product** | `0 ≤ base ≤ max ≤ 100`; `mrp > 0`; if cost known and `cost > price at base discount` → red warning "selling below cost"; if `cost > price at max discount` → warning "max discount unreachable (cost floor)". Same rules as DB `CHECK`s. |
| **Deal** | `discountPct ≤ product.maxDiscountPct` (hard reject); `endsAt > startsAt`; no overlapping active deal for the same product. |
| **Voucher** | Code `^[A-Z0-9_-]{4,20}$`, unique; percentage `0 < v ≤ 100` and `maxDiscount` recommended; flat `v > 0`; `endsAt > startsAt`; scope ids must exist; `maxUsesPerCustomer` default 1. **Live preview** (`POST /api/admin/vouchers/preview`): runs `priceCart` on the 20 most-bought baskets and reports average effective discount, share of baskets where it applies, and how many catalog products have zero headroom. |
| **Settings** | `upgradeThreshold ≥ 0`; `loyaltyMaxPct` 0–50 %; `pointValue` fixed at ₹1 unless changed with a migration note. |
| **Bulk price import** | Rejected rows listed with reasons; nothing partially applied. |

### 6.9 Worked example (golden test #1)

Settings: upgrade threshold ₹600, loyalty cap 20 %, delivery zone fee ₹30 with free delivery from ₹500, customer has 120 points and asks to use 100.

| Product | MRP | GST | Base / Max | Qty |
|---------|-----|-----|-----------|-----|
| A | ₹100 | 12 % | 10 % / 20 % | 2 |
| B | ₹250 | 5 % | 5 % / 15 % | 1 |
| C | ₹80 | 0 % | 0 % / 0 % | 1 |

Voucher `WELCOME10`: 10 % off, min ₹300, cap ₹40, cart scope.

| Step | Calculation | Result |
|------|------------|--------|
| 1 Product discount | A: 100×0.90 = ₹90 → ×2 = ₹180 · B: ₹237.50 · C: ₹80 | Subtotal₁ **₹497.50**; MRP total ₹530; product discount ₹32.50 |
| 2 Upgrade | 497.50 < 600 → not unlocked; nudge "Add ₹102.50 more" | unchanged |
| 3 Voucher | base 497.50 ≥ 300 ✓ · raw = min(49.75, cap 40) = ₹40 · headroom: A (₹90→₹80)×2 = ₹20, B (₹237.50→₹212.50) = ₹25, C = ₹0 → total ₹45 ≥ 40 | Discount **₹40.00** (not capped by headroom). Largest-remainder split on weights 20:25 → A ₹17.78, B ₹22.22 (sums to ₹40.00) |
| 4 Items net | A 180−17.78 = 162.22 · B 237.50−22.22 = 215.28 · C 80 | **₹457.50** |
| 5 Delivery | 457.50 < 500 → fee applies | **₹30** |
| 6 Loyalty | cap = floor(457.50 × 20 % ÷ ₹1) = 91 points; min(100, 120, 91) | **91 points = ₹91** |
| 7 GST (inside price) | A: 162.22 ÷ 1.12 = 144.84 → tax 17.38 · B: 215.28 ÷ 1.05 = 205.03 → tax 10.25 · C: 0 | Taxable ₹429.87 · tax ₹27.63 |
| 8 Total | 457.50 + 30 − 91 = 396.50 → round to ₹397 | **Grand total ₹397.00**, roundOff +₹0.50 |

COD amount to collect = ₹397. PhonePe amount = 39,700 paise. Points earned on delivery: `floor((457.50 − 91) ÷ 10)` = **36**.

### 6.10 Test plan for pricing (must pass before merge)

**Property tests** (`fast-check`, 10,000 random carts each):

| # | Invariant |
|---|-----------|
| P1 | For every line, `unitPrice ≥ floorUnit` and `unitPrice ≤ mrp` |
| P2 | `Σ voucherShare = voucherDiscount` and `voucherShareᵢ ≤ headroomᵢ` |
| P3 | `itemsNet = mrpTotal − productDiscount − voucherDiscount` |
| P4 | `grandTotal = itemsNet + delivery − loyaltyDiscount + roundOff`, `|roundOff| ≤ roundTo/2` |
| P5 | `taxableᵢ + taxᵢ = lineNetᵢ` for every line |
| P6 | `loyaltyDiscount ≤ loyaltyMaxBps × itemsNet` and never pays delivery |
| P7 | No negative amount anywhere; `grandTotal > 0` whenever `itemsNet > 0` |
| P8 | `maxBps = 0` ⇒ unitPrice = mrp and voucherShare = 0 |
| P9 | Same input ⇒ identical output (determinism); input order of lines does not change totals |
| P10 | With `enforceCostFloor`, `unitPrice ≥ costPrice` whenever `costPrice ≤ mrp` |

**Golden cases** (table-driven, exact paise):

| Case | Expected |
|------|----------|
| §6.9 example | ₹397.00 / 36 points |
| Upgrade unlocked (subtotal₁ ≥ threshold) | Lines go to max; voucher → `VOUCHER_NO_HEADROOM` |
| Flat voucher larger than eligible subtotal | Discount = eligible subtotal, never negative |
| Percentage voucher hitting `maxDiscount` | Capped; `capped = false` unless headroom binds |
| Headroom smaller than voucher | Discount = total headroom, `capped = true`, warn message |
| Product-scoped voucher, cart has no such product | `VOUCHER_NO_ELIGIBLE_ITEMS` |
| Category voucher with `minSubtotal` on eligible lines only | Ineligible lines don't count toward the minimum |
| Free-delivery voucher | `deliveryCharge = 0`, `voucherDiscount = 0` |
| Deal 25 % while base 10 %, max 20 % | Effective 20 % (clamped) |
| Cost floor above max-discount price | Price held at cost |
| Loyalty requested > balance / > cap | Clamped; message explains |
| Delivery zone unmatched | quote: warn · checkout: `DELIVERY_UNAVAILABLE` |
| Item out of stock | quote: warn · checkout: `INSUFFICIENT_STOCK` |
| Rounding .49 / .50 / .51 paise | Down / up / up; roundOff sign correct |

**Concurrency tests** (against a real test Postgres): 50 parallel checkouts on a voucher with `maxUses = 10` → exactly 10 succeed; 2 simultaneous checkouts by one customer on a `maxUsesPerCustomer = 1` voucher → exactly 1 succeeds; stock = 5 with 10 parallel buyers of qty 1 → exactly 5 succeed, stock ends at 0, never negative.

### 6.11 Admin order edits

When staff change an order's items (e.g. remove an unavailable medicine) before dispatch, the order is re-priced by `priceCart` with product prices frozen at order time (snapshot), the voucher kept if still valid (usage and minimum-subtotal checks waived because the store caused the change), loyalty clamped to the new cap, and the difference handled by payment method: COD → new amount due; PhonePe-paid → partial refund via §7.7. Every edit writes an `OrderStatusHistory` note and an `OrderNote`.

---
## 7. Checkout & Payments (COD + PhonePe)

### 7.1 Scope and rules

- **Exactly two payment methods exist:** `cod` and `phonepe`. Nothing else is accepted by the API, shown in the app, or stored (enum-enforced). Razorpay, manual UPI/QR, generic UPI/Card and the `PaymentMethod` table are deleted.
- Checkout is **one screen, three blocks**: Address → Review (voucher, points, totals) → Payment method → **Place order**.
- The server re-prices everything; the client only sends *choices* (address, method, points, voucher is already on the cart).
- Checkout is **idempotent**: a repeated request never creates a second order.

### 7.2 The two methods

| | **Cash on Delivery** | **PhonePe Payment Gateway** |
|--|---------------------|----------------------------|
| Cost to the shop | None | Gateway fee per successful payment (§2.2) |
| Initial order status | `pending` | `pending_payment` → `pending` once paid |
| Initial payment status | `cod_due` | `created` → `pending` → `paid` |
| Stock | Reserved immediately | Reserved immediately, **released after 30 min** if unpaid |
| Allowed when | Zone `codAllowed`, total ≤ `checkout.codMaxAmount` (default ₹5,000), customer not COD-restricted | Always (amount ≥ ₹1) |
| Verification | Store confirms by phone (optional setting) | Server-side status check + webhook (§7.6) |
| Money recorded | Staff records cash at delivery | Provider transaction id stored |

### 7.3 Customer flow

```
Cart (priced quote shown)  →  Checkout screen
   • pick/add address (delivery zone matched live; COD availability shown)
   • voucher already applied or entered; points slider (max shown)
   • totals from the SAME quote endpoint
   • choose COD or PhonePe → Place order
         │
         ├─ COD     → "Order placed" screen (order number, ETA)
         └─ PhonePe → order created (pending_payment) → open PhonePe checkout
                      → return to app → app polls order until status is final
                        (paid → "Order placed" · failed/expired → "Payment failed — Retry / Switch to COD")
```

### 7.4 API contract

```
GET  /api/checkout/quote?addressId=&points=
     → { pricing: PricingResult (money in paise), methods: { cod: {allowed, reason?}, phonepe: {allowed} } }

POST /api/checkout
     Headers: Authorization: Bearer …,  Idempotency-Key: <uuid>   (required)
     Body:    { addressId, paymentMethod: "cod"|"phonepe", points?: number, expectedTotal?: number /*paise*/ }
     200 →    { orderId, orderNumber, status, grandTotal, payment: { method, status, redirectUrl? } }
     409 PRICE_CHANGED   → { pricing } (totals moved since the quote; UI refreshes and asks to confirm again)
     422 {errors[]}      → INSUFFICIENT_STOCK / VOUCHER_* / DELIVERY_UNAVAILABLE / MIN_ORDER_NOT_MET / COD_NOT_ALLOWED
     Repeating the same Idempotency-Key returns the SAME order (200), never a new one.

POST /api/orders/:id/pay          → new PhonePe attempt for an unpaid order (retry); returns { redirectUrl }
GET  /api/orders/:id              → order + payment status (used for polling; triggers a status check if pending > 20 s)
POST /api/orders/:id/cancel       → customer cancel (allowed until `packed`); refund handled automatically
```

The Idempotency-Key is a UUID created when the checkout screen opens and replaced only after a definitive success or failure. Together with `@@unique([customerId, idempotencyKey])` it also covers the "request succeeded but the response was lost" case, which the old "cart is empty the second time" approach could not.

### 7.5 Order-creation transaction

```typescript
export async function placeOrder(customerId: string, body: CheckoutBody, key: string) {
  // 0. Idempotency — return the existing order if this key was already used
  const existing = await db.order.findUnique({ where: { customerId_idempotencyKey: { customerId, idempotencyKey: key } } });
  if (existing) return toResponse(existing);

  const order = await db.$transaction(async (tx) => {
    // 1. Serialise this customer's checkouts
    await tx.$queryRaw`SELECT id FROM "Cart" WHERE "customerId" = ${customerId} FOR UPDATE`;
    const cart = await loadCart(tx, customerId);                      // items + product rows
    if (!cart.items.length) throw new AppError("CART_EMPTY", 422);

    // 2. Lock product rows in a fixed order (prevents deadlocks, makes stock check authoritative)
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ANY(${ids}) ORDER BY id FOR UPDATE`;

    // 3. Load everything priceCart needs: fresh product rows, active deals, voucher + its state,
    //    customer (points, ordersCount), delivery zone for the address, settings
    const input = await buildPricingInput(tx, cart, body, "checkout");

    // 4. Price. Any blocking error aborts with 422 (nothing has been written yet)
    const pricing = priceCart(input);
    if (pricing.errors.length) throw new AppError("CHECKOUT_BLOCKED", 422, pricing.errors);
    if (body.expectedTotal != null && body.expectedTotal !== pricing.grandTotal)
      throw new AppError("PRICE_CHANGED", 409, pricing);
    assertMethodAllowed(body.paymentMethod, pricing, zone, customer);   // COD rules

    // 5. Claim scarce resources — each is a conditional UPDATE, so a lost race fails cleanly
    for (const l of pricing.lines) {
      const n = await tx.$executeRaw`UPDATE "Product" SET stock = stock - ${l.qty}
                                      WHERE id = ${l.productId} AND stock >= ${l.qty}`;
      if (n === 0) throw new AppError("INSUFFICIENT_STOCK", 422, { productId: l.productId });
    }
    if (pricing.voucher?.applied) await claimVoucher(tx, pricing.voucher.code, customerId);   // §6.7
    if (pricing.loyaltyPointsUsed > 0) {
      const n = await tx.$executeRaw`UPDATE "Customer" SET "loyaltyPoints" = "loyaltyPoints" - ${pricing.loyaltyPointsUsed}
                                      WHERE id = ${customerId} AND "loyaltyPoints" >= ${pricing.loyaltyPointsUsed}`;
      if (n === 0) throw new AppError("INSUFFICIENT_POINTS", 422);
    }

    // 6. Write the order (snapshot of address, prices, tax) + first payment row + history + voucher/points ledger
    const created = await tx.order.create({ data: buildOrderData(customerId, key, body, pricing, cart) });
    await tx.payment.create({ data: initialPayment(created, body.paymentMethod) });  // cod → cod_due | phonepe → created (+expiresAt = now+30m)

    // 7. Empty the cart (and its voucher)
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { voucherCode: null } });
    return created;
  }, { isolationLevel: "ReadCommitted", timeout: 10_000 });

  // ── After commit (best-effort, never blocks or rolls back the order) ──
  after(() => notifyNewOrder(order));          // admin alert + customer push/in-app
  after(() => rollups.onOrderPlaced(order));   // patch DailySalesSummary
  if (body.paymentMethod === "phonepe") return startPhonePePayment(order);   // §7.6 (HTTP call, outside the DB tx)
  return toResponse(order);
}
```

Concurrency notes: the product `FOR UPDATE` lock plus the `AND stock >= qty` guard means two buyers can never both take the last unit; `pg_advisory_xact_lock` (inside `claimVoucher`) serialises per-customer voucher limits; `UNIQUE(customerId, idempotencyKey)` closes the duplicate-request window.

### 7.6 PhonePe integration

**Integration style:** PhonePe *Standard Checkout* (hosted page — UPI, cards, net banking — handled by PhonePe, so the shop needs no card-data compliance work). Implemented with plain `fetch`; no SDK dependency. Credentials: `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION`, webhook username/password, environment (`sandbox`/`production`).

> Endpoint paths below match PhonePe's developer documentation reviewed in this revision (OAuth token, create payment, order status, refund, refund status). Field-level details (exact request/response keys, sandbox base URL, webhook header format) must be re-checked against the live docs at integration time and covered by sandbox tests — PhonePe revises its APIs.

| Purpose | Method & path (relative to PhonePe base) |
|---------|------------------------------------------|
| Get access token | `POST /apis/identity-manager/v1/oauth/token` (client-credentials; cache until ~60 s before expiry) |
| Create payment | `POST /apis/pg/checkout/v2/pay` → returns provider `orderId`, `state`, `redirectUrl` |
| Order status | `GET /apis/pg/checkout/v2/order/{merchantOrderId}/status` |
| Refund | `POST /apis/pg/payments/v2/refund` |
| Refund status | `GET /apis/pg/payments/v2/refund/{merchantRefundId}/status` |

**Create payment (after the order transaction commits)**

```
merchantOrderId = `${orderNumber}-A${attemptNo}`        // unique per attempt, ≤ 63 chars, [A-Za-z0-9_-]
amount          = grandTotal in PAISE (integer)         // taken from the stored order, never from the client
expireAfter     = 1800 s (matches Payment.expiresAt)
redirect URL    = https://<api-domain>/pay/return?o=<orderNumber>   (landing page that deep-links to the app)
→ Payment: status created → pending, providerOrderId + redirectUrl stored
→ App opens redirectUrl with expo-web-browser; on return it polls GET /api/orders/:id
```

If the create call fails or times out, the order stays `pending_payment` with the payment in `created`; the app shows **Pay now / Switch to COD**. Nothing is lost and nothing is double-charged (see "one live attempt" index, §4.4).

**Three independent ways a payment becomes final — all converge on one function**

```
confirmPayment(merchantOrderId):
   1. GET order status from PhonePe  (ALWAYS — never trust the webhook body or the redirect alone)
   2. Check merchantOrderId belongs to our Payment row and provider amount == Payment.amount (paise)
        mismatch → mark failed, flag `amount_mismatch`, critical admin alert, do NOT mark paid
   3. state COMPLETED:
        UPDATE "Payment" SET status='paid', paidAt=now(), providerTxnId=…
         WHERE id=… AND status IN ('created','pending')          -- exactly-once guard
        if rows = 1: UPDATE "Order" SET status='pending'
                       WHERE id=… AND status='pending_payment'   -- then history + notifications
        if the order is already cancelled/expired → full automatic refund + admin alert `late_payment`
      state FAILED:    Payment → failed (store failureCode); order remains pending_payment for retry until expiry
      state PENDING:   leave as is
```

| Trigger | Detail |
|---------|--------|
| **Webhook** `POST /api/payments/phonepe/webhook` | Verify the `Authorization` header (hash of the webhook username:password configured in the PhonePe dashboard); on success call `confirmPayment()` using only the `merchantOrderId` from the body. Always reply 200 quickly; a forged or replayed webhook can at worst trigger a harmless status lookup. |
| **App poll** | `GET /api/orders/:id` with a payment pending > 20 s runs `confirmPayment()` (rate-limited to once / 10 s per order). |
| **Reconciliation job** (every 5 min) | For every `pending` PhonePe payment older than 2 min: `confirmPayment()`. Covers lost webhooks and customers who closed the app. |

**Expiry job** (every 5 min): for `pending_payment` orders past `expiresAt` → run `confirmPayment()` once more; if still unpaid: Payment → `expired`; order → `cancelled` (reason "Payment not completed"); in one transaction restore stock, release voucher, restore points. Never expire a payment the provider reports as completed.

**Retry:** `POST /api/orders/:id/pay` is allowed while the order is `pending_payment` and unexpired. It creates attempt `A2`, `A3`… (new `merchantOrderId`, same order, same locked prices). If an earlier attempt is still live, that attempt's `redirectUrl` is reused.

### 7.7 Refunds (PhonePe orders only)

| Trigger | Amount |
|---------|--------|
| Order cancelled after payment | Full `Payment.amount` |
| Staff remove items / reduce total (§6.11) | Difference |
| Late payment on a cancelled order | Full |

Flow: `Payment.status = refund_pending` → `POST /payments/v2/refund` with a unique `merchantRefundId` (stored in `refundMerchantId`) → job polls refund status → `refunded` or `refund_failed` (critical admin alert for manual action in the PhonePe dashboard). Refunds need the `payments` permission when triggered manually; automatic ones are logged with `createdBy = system`. COD orders have nothing to refund (cash was never collected before delivery).

### 7.8 COD specifics

1. **Eligibility** is evaluated at quote time and re-checked in the transaction: zone allows COD · total ≤ `checkout.codMaxAmount` · customer has fewer than `checkout.codMaxCancelled90d` (default 3) COD orders that were cancelled after confirmation in the last 90 days.
2. **Confirmation call** (setting `checkout.codRequireCall`, default **on for a customer's first order**): the order stays `pending` and shows a "Call customer" action; staff confirm or cancel after speaking to them. This replaces OTP verification for new numbers (§5.2).
3. **Cash collection:** when staff mark the order `delivered`, the screen asks for the collected amount (pre-filled with `grandTotal`). `Payment.status → cod_collected`, `collectedBy` recorded. A difference is saved with a mandatory note and appears in the Reports → "Cash variance" view.
4. COD orders add no gateway fee, so the dashboard shows payment-method margin impact (§12).

### 7.9 State machines

```
ORDER      pending_payment ──paid──▶ pending ──confirm──▶ confirmed ──▶ packed ──▶ out_for_delivery ──▶ delivered
                │  (PhonePe only)       │                    │            │               │
                └──expired/failed───────┴────────────────────┴────────────┴───────────────┴──▶ cancelled
           (COD orders start at `pending`.  Customer self-cancel until `packed`.  `delivered` is final.)

PAYMENT    cod_due ──delivered──▶ cod_collected
           created ──▶ pending ──▶ paid ──cancel/edit──▶ refund_pending ──▶ refunded | refund_failed
                          └──▶ failed | expired
```

Every transition is a guarded update (`WHERE id = ? AND status = <expected>`); a stale or duplicate click changes nothing and returns `409 INVALID_TRANSITION`.

### 7.10 Error handling matrix

| Situation | Behaviour |
|-----------|----------|
| Stock ran out between cart and checkout | 422 `INSUFFICIENT_STOCK` with product id; app highlights the line, offers to reduce quantity |
| Voucher became invalid | 422 with the specific `VOUCHER_*` code; voucher removed from cart |
| Totals changed since quote | 409 `PRICE_CHANGED` with new pricing; user confirms again |
| Address outside delivery zones | 422 `DELIVERY_UNAVAILABLE` |
| Double tap / retry with same key | Same order returned |
| PhonePe create call fails | Order saved as `pending_payment`; **Pay now / Switch to COD** shown (switching to COD uses `POST /api/orders/:id/switch-to-cod` if the zone and amount allow; the payment row is voided in one transaction) |
| Customer closes app mid-payment | Reconciliation job resolves it within ~5 min; push notification sent |
| Webhook missed / duplicated / forged | Reconciliation + status-API confirmation; exactly-once SQL guards |
| Amount mismatch from provider | Never marked paid; critical alert |
| Provider outage | Checkout screen hides PhonePe after 3 consecutive create failures in 5 min (circuit breaker) and shows "Online payment is temporarily unavailable — COD still works" |
| Refund fails | `refund_failed` + critical alert + retry button in order detail |
| DB transaction timeout / deadlock | Retried once automatically; otherwise 503 with the same idempotency key safe to resend |
| Unexpected exception | Logged to `ErrorLog` (module `checkout`); user sees a plain message and a reference id |

### 7.11 Testing the payment flow

| Layer | Tests |
|-------|-------|
| Unit | State-machine transitions (valid/invalid), `confirmPayment` branches with mocked PhonePe responses, amount-mismatch path |
| Integration (real Postgres, mocked PhonePe) | Idempotent checkout; parallel stock/voucher races; webhook + poll + reconcile racing on one payment → exactly one `paid` transition; expiry vs late payment; refund idempotency |
| Sandbox (PhonePe test environment) | Success, failure, pending-then-success, user-cancelled, expired; webhook delivery; refund |
| Manual UAT | Real-phone pass on a low-value order before go-live; COD full cycle including cash variance |

---

## 8. Order Lifecycle, Stock & Loyalty

### 8.1 Status transitions and their side effects

| Transition | Who | Side effects (all in one DB transaction unless noted) |
|-----------|-----|------------------------------------------------------|
| → `pending_payment` | system | Stock reserved, voucher claimed, points deducted (done at order creation, §7.5) |
| `pending_payment` → `pending` | payment confirmed | History row; admin "new order" alert; customer push |
| `pending` → `confirmed` | staff | Blocked if `rxRequired` and `rxVerifiedAt` is null; history; customer push |
| `confirmed` → `packed` → `out_for_delivery` | staff | History; customer push (+ optional "driver details" note) |
| → `delivered` | staff | `deliveredAt`; COD cash recorded; **loyalty earn**; `Customer.ordersCount++`; prescription → completed; rollups patched; review request scheduled for +3 days |
| → `cancelled` | staff / customer / system | `cancelledAt`, reason; **restore stock** (guard `stockReleased`); **release voucher** (§6.7); **restore redeemed points**; refund if PhonePe-paid (§7.7); back-in-stock check |

Admin endpoint: `PUT /api/admin/orders/:id/status { to, note?, collectedAmount? }`. Allowed transitions are listed in §7.9; anything else returns `409`.

### 8.2 Stock

- Stock is decremented when the order is created (both methods), so two customers cannot buy the same last strip.
- Restored exactly once on cancellation/expiry (`Order.stockReleased` flag + `UPDATE … SET stock = stock + qty`).
- After commit: if `stock ≤ lowStockThreshold` create one `low_stock` admin notification per product per day (`dedupeKey`); if stock goes from 0 to >0 (admin edit or restore), notify `StockSubscription` rows.
- Manual stock edits write an audit note (who, from, to).

### 8.3 Loyalty

| Rule | Value (configurable under Settings → Loyalty) |
|------|------------------------------------------------|
| Earn | 1 point per ₹10 of **(itemsNet − loyalty tender)**, floor, awarded on delivery — never on delivery fee, never on the part paid with points |
| Redeem | 1 point = ₹1, only against items, max 20 % of itemsNet per order, optional minimum balance (`loyalty.minRedeem`, default 0) |
| Expiry | None (keeps the ledger simple; can be added later) |
| Clawback | Super-admin "return after delivery": removes the earned points, clamped at the current balance; the actual amount removed is recorded |
| Idempotency | `UNIQUE(orderId, type)` on `LoyaltyTransaction` — a duplicate award, restore or clawback is physically impossible |

```typescript
awardOrderPoints(orderId)     // delivered → insert earn (ignore if unique violation) → balance += points
restoreRedeemedPoints(orderId)// cancelled before delivery → type "restore"
clawbackOrderPoints(orderId)  // return after delivery       → type "clawback", clamped ≥ 0
```

---

## 9. Catalog

### 9.1 Product fields (essentials)

| Field | Notes |
|-------|-------|
| `name`, `slug`, `sku`, `composition`, `genericName`, `manufacturer`, `hsnCode` | Search fields: name, composition, generic name, manufacturer, short description |
| `prescriptionRequired` | Rx badge; triggers the prescription rule (§10) |
| `mrp`, `baseDiscountPct`, `maxDiscountPct`, `costPrice`, `taxPct` | **Selling price is computed** by `unitPriceFor(product, activeDeal)` using the same rounding as §6.3; the API returns `sellingPrice`, `discountPct`, `dealLabel` |
| `stock`, `lowStockThreshold` | Out of stock: shown, not purchasable, "Notify me" |
| `status` | `active` visible/purchasable · `draft`/`hidden` invisible · `archived` soft-deleted (kept for order history) |

### 9.2 Search and listing

```
GET /api/catalog/products?query=&categoryId=&brandId=&sort=&page=&limit=
```

- **Search:** PostgreSQL trigram index over name + composition + generic name (`pg_trgm`, §4.4); handles typos ("paracetmol") and partial words.
- **Sort:** `popular` (units sold in the last 30 days from `DailyProductSales`, falling back to `reviewCount`), `price_asc`, `price_desc`, `newest`, `rating`.
- **Pagination:** `limit` default 30, max 100; cursor pagination for infinite scroll in the app.
- Products with `status ≠ active` never leak into public endpoints (single shared query builder).

### 9.3 Images

`Product.primaryImage` is a denormalised cache of the primary `ProductImage`. Upload pipeline (§16): validate type/size → hash (duplicate check) → resize to WebP (max 1200 px) → R2 → save path. Missing image → branded letter placeholder.

---

## 10. Prescriptions & Manual Requests

```
Customer photographs prescription (app camera/gallery, up to 5 images)
   → private R2 upload → Prescription(pending) → admin alert
Pharmacist reviews (signed, short-lived image URLs; never public)
   ├─ Verified → pharmacist builds an order from it (source = "prescription") or tells the customer which items to add
   └─ Rejected → reason required → customer notified
Delivered → Prescription = completed
```

**Prescription-only items in a normal cart:** checkout is allowed, the order gets `rxRequired = true`, stays `pending`, and **cannot be confirmed until a pharmacist verifies** (`rxVerifiedAt`) — either by linking a verified prescription or by recording that one was checked at delivery per store policy. The customer sees "Pharmacist review required" instead of a normal confirmation.

**Manual requests** ("find me this medicine"): pending → completed (converted to an order) or unavailable (customer notified).

Retention: prescription images are kept per the store's legal retention policy and are never exposed publicly; access is logged.

---

## 11. Delivery

### 11.1 Zone matching

```
Address: pincode + locality
1. Zone whose `localities` contains the locality (case-insensitive) and is active
2. else zone whose `pincodes` contains the pincode
3. else → delivery not available
```

Admin validation: a pincode may belong to only one active zone (overlaps rejected); `deliveryFee ≥ 0`; `freeDeliveryThreshold ≥ 0` (0 = never free); `estimatedMinutes > 0`.

### 11.2 Fee, minimum order, COD

```
fee = 0 when (voucher type free_delivery applied) or (freeThreshold > 0 and itemsNet ≥ freeThreshold)
      else zone.deliveryFee
itemsNet < zone.minOrderValue → MIN_ORDER_NOT_MET
zone.codAllowed = false → COD hidden for that address
ETA = now + zone.estimatedMinutes (shown at checkout; stored as estimatedDelivery)
```

`POST /api/delivery/check` and `/calculate` call the same zone-matching and fee functions used by `priceCart`'s input builder, so the cart, checkout and order always agree.

---
# PART III — ADMIN & INTELLIGENCE

## 12. Admin Dashboard Analytics

### 12.1 Principles

1. **Numbers come from the database, not from AI.** Every figure on every chart is computed by SQL or deterministic code and can be reproduced by hand.
2. **Three layers, each usable without the next.**

```
Layer 1  SQL aggregates     KPIs, trends, breakdowns, drill-downs          always on, fastest
Layer 2  Statistics in code forecasts, anomalies, reorder advice,          always on, no external service
                            segments, alerts
Layer 3  Optional AI        plain-language brief, copy writing,            off by default; failure = no change
                            review second opinion                          to Layers 1–2
```

3. **Pre-aggregate, don't scan.** Dashboards read small daily summary tables, so pages load in milliseconds regardless of order volume and stay cheap on a free database.
4. **State what the number means.** Every card has a definition tooltip (§12.3) and shows data-quality flags (e.g. "profit covers 82 % of sales — 14 products have no cost price").
5. **Business day = IST.** A day runs 00:00–24:00 Asia/Kolkata; range filters convert to UTC bounds in the API.

### 12.2 What's on the dashboard

| Screen | Widgets (all Layer 1/2 unless marked ✨ AI) |
|--------|---------------------------------------------|
| **Overview** | KPI cards with change vs previous period: Revenue, Orders, AOV, Net sales, Gross profit, New customers · Sales trend (daily/weekly) with 7-day average and **forecast band** · Order funnel (placed → confirmed → packed → out → delivered / cancelled) · Live "needs attention" list (alerts, §12.6) · ✨ **Business brief** (falls back to the auto-generated summary) |
| **Sales** | Revenue/Net sales/Profit by day, week, month · by category, brand, zone, payment method · hourly order heat-map (IST) · weekday pattern · cancellations by reason and stage |
| **Products & Inventory** | Top/bottom sellers · margin by product · ABC classes · low stock / out of stock / dead stock lists · **reorder suggestions** with days-of-cover · price-config errors (cost > price, max < base) |
| **Discounts & Offers** | Discount given (product vs voucher vs loyalty) as % of MRP · per-voucher performance (uses, discount given, orders, net sales, margin, AOV vs non-voucher orders) · vouchers near limit/expiry · deal performance · **margin leakage** (orders sold below target margin) |
| **Customers** | New vs repeat · repeat rate · RFM segments · at-risk list (refill-due / overdue) · top customers · loyalty liability (outstanding points × ₹1) |
| **Payments & Delivery** | COD vs PhonePe mix · PhonePe success rate, failures by code, refunds · estimated gateway fees · COD cash variance · zone performance · fulfilment time (median / p90) · pending-Rx age |
| **Reports** | CSV/PDF exports of any table above for a date range (§14) |

All screens share one date picker (Today, Yesterday, 7d, 30d, MTD, Last month, Custom) and a comparison toggle (previous period / same period last year when available).

### 12.3 Metric definitions (single source of truth)

| Metric | Definition | Source |
|--------|-----------|--------|
| **Orders placed** | Orders created in the period (all statuses) | `DailySalesSummary.ordersPlaced` |
| **GMV** | Σ `grandTotal` of orders placed in the period that are not cancelled | summary |
| **Revenue** | Σ `grandTotal` of orders **delivered** in the period (cash the customer pays: includes GST and delivery, net of discounts and points) | summary |
| **Net sales** | Σ `taxableTotal` of delivered orders — item value **ex-GST**, ex-delivery, before loyalty tender | summary |
| **COGS** | Σ (`costPrice ÷ (1 + taxBps)` × qty) for delivered items that have a cost | summary |
| **Gross profit** | Net sales (of items with cost) − COGS; always shown with **cost coverage %** = `costCoveredSales ÷ netSales` | summary |
| **Contribution** | Gross profit + delivery income − loyalty redeemed − estimated gateway fees (`analytics.gatewayFeePct` × `phonepeCollected`; 0 until you set it) | summary |
| **AOV** | Revenue ÷ delivered orders | summary |
| **Discount rate** | (product + voucher discount) ÷ MRP total of delivered orders | summary |
| **Cancellation rate** | cancelled ÷ placed (same period cohort) | summary |
| **PhonePe success rate** | paid payments ÷ payments created (excluding ones still pending) | `Payment` |
| **Repeat rate** | customers with ≥ 2 delivered orders ÷ customers with ≥ 1, trailing 180 days | `Order` |
| **Fulfilment time** | `deliveredAt − createdAt`, median and p90 (`percentile_cont`) | `Order` |
| **Days of cover** | `stock ÷ average daily units over last 28 days` | `DailyProductSales` |
| **Loyalty liability** | Σ `Customer.loyaltyPoints` × ₹1 | `Customer` |

### 12.4 Data pipeline (accuracy by construction)

```
order event (placed / paid / delivered / cancelled / edited)
        │
        ▼
rollups.recomputeDay(istDate)  ──▶  re-derives that day's DailySalesSummary and DailyProductSales rows
        │                           from the raw orders with ONE idempotent upsert (no incremental maths → no drift)
        ▼
in-process queue de-duplicates bursts (same day within 5 s = one recompute)

nightly job 02:30 IST:  recompute the last 3 days, then reconcile the last 35 days:
        Σ summary vs Σ raw orders per metric → any mismatch is written to ErrorLog (module "analytics") + admin alert
weekly job:             full rebuild of the last 400 days (safe to run any time; also the backfill tool)
```

Recompute for one IST day (UTC bounds `$from`, `$to` computed by the app so indexes on `createdAt`/`deliveredAt` are used). The statement below is a structural sketch — each parenthesised `…` block is a small aggregate subquery over `Order`, `OrderItem` or `Payment` using the §12.3 definitions:

```sql
INSERT INTO "DailySalesSummary" (day, "ordersPlaced", "ordersDelivered", "ordersCancelled", "unitsDelivered", gmv, revenue,
                                 "netSales", "taxCollected", "deliveryIncome", "productDiscount", "voucherDiscount", "loyaltyRedeemed",
                                 cogs, "costCoveredSales", "codOrders", "phonepeOrders", "phonepeCollected", "phonepeFailed",
                                 "newCustomers", "repeatCustomers", "avgDeliveryMins", "computedAt")
SELECT $day,
  (SELECT count(*) FROM "Order" WHERE "createdAt" >= $from AND "createdAt" < $to),
  d.n, c.n, d.units, g.gmv, d.revenue, d."netSales", d.tax, d.delivery, d."prodDisc", d."vDisc", d.loyalty,
  i.cogs, i.covered, o.cod, o.phonepe, p.collected, p.failed, n.new_customers, n.repeat_customers, d.avg_mins, now()
FROM (… delivered-in-window aggregate …) d, (… cancelled-in-window …) c, (… gmv of placed-in-window, status <> 'cancelled' …) g,
     (… item-level cogs/covered via OrderItem join …) i, (… payment-method counts …) o, (… PhonePe paid/failed …) p, (… customer cohorts …) n
ON CONFLICT (day) DO UPDATE SET … = EXCLUDED.…;
-- DailyProductSales: DELETE rows for $day, INSERT … SELECT productId, sum(qty), sum(taxableAmount), sum(cogs), sum(discount)
--                    FROM "OrderItem" JOIN "Order" … WHERE deliveredAt in window AND status='delivered' GROUP BY productId
```

Dashboard reads then become tiny:

```sql
-- Overview KPIs for a range (always ≤ ~400 rows scanned)
SELECT sum(revenue) AS revenue, sum("ordersDelivered") AS orders, sum("netSales") AS net_sales,
       sum("costCoveredSales" - cogs) AS gross_profit, sum("costCoveredSales") / NULLIF(sum("netSales"), 0) AS cost_coverage
  FROM "DailySalesSummary" WHERE day BETWEEN $a AND $b;
-- Top products
SELECT "productId", sum(units), sum("netSales"), sum("netSales" - cogs) FROM "DailyProductSales" WHERE day BETWEEN $a AND $b GROUP BY 1 ORDER BY 3 DESC LIMIT 10;
```

Live sections (open orders, pending Rx, low stock) query the operational tables directly through the partial indexes in §4.4; they are tiny by nature.

### 12.5 API (all `analytics` permission; money in paise; ETag + 60 s in-process cache)

```
GET /api/admin/analytics/overview?from=&to=&compare=prev|yoy
GET /api/admin/analytics/sales?from=&to=&groupBy=day|week|month&dimension=category|brand|zone|payment
GET /api/admin/analytics/products?from=&to=&view=top|bottom|margin|abc|dead|reorder
GET /api/admin/analytics/discounts?from=&to=
GET /api/admin/analytics/customers?view=segments|atrisk|top|retention
GET /api/admin/analytics/payments-delivery?from=&to=
GET /api/admin/analytics/alerts                         → current alerts (rules engine, §12.6)
GET /api/admin/analytics/forecast?metric=revenue|orders&days=14
GET /api/admin/analytics/brief?period=today|week        → { source: "ai" | "rules", content, generatedAt }
POST /api/admin/analytics/brief/refresh                 → regenerates (AI if available, else rules); cooldown 60 s
```

Every response includes `meta: { dataThrough, costCoveragePct, aiUsed: boolean }`. Cache is invalidated by `recomputeDay` for the affected range.

### 12.6 Statistical intelligence (Layer 2 — no external service)

**Sales/demand forecast.** Additive Holt-Winters with weekly seasonality (period 7), implemented in ~60 lines of TypeScript.

```
Inputs      last 56 daily values (revenue, orders, or units per product)
Parameters  α, β, γ chosen from a small grid by back-testing the last 28 days (minimise WAPE)
Output      next 14 days: point forecast + 80 % interval (± 1.28 × residual σ)
Gates       < 28 days of history → fall back to trailing 7-day average and say so
            back-test WAPE > 50 % → forecast hidden ("not reliable yet"), WAPE shown otherwise
```

**Reorder suggestions** (per active product with ≥ 14 days of sales):

```
demand/day   = mean of the 14-day product forecast (units)
σ/day        = std-dev of daily units over last 28 days
lead time L  = setting inventory.leadTimeDays (default 2)       cover C = inventory.coverDays (default 14)
safety       = 1.28 × σ × √L                                    (≈ 90 % service level)
reorderPoint = demand × L + safety
suggestedQty = max(0, ceil(demand × (L + C) + safety − stock))
flag         = stock ≤ reorderPoint
```

**Anomaly detection** — compare today / yesterday with the same weekday over the previous 8 weeks using a robust z-score `0.6745 × (x − median) / MAD`; flag |z| > 3.5 on revenue, orders, cancellation rate, PhonePe failure rate. Needs ≥ 6 comparable days or stays silent.

**Customer segmentation (RFM)** — `ntile(5)` over recency (days since last delivered order), frequency (orders in 180 d), monetary (net sales in 180 d):

| Segment | Rule |
|---------|------|
| Champions | R ≥ 4 and F ≥ 4 |
| Loyal | F ≥ 4 |
| New | F = 1 and R ≥ 4 |
| At risk | R ≤ 2 and F ≥ 3 |
| Lost | R = 1 |
| Regular | everything else |

**Churn / refill nudge** — a customer with ≥ 3 orders whose days-since-last-order exceeds 1.5 × their own median gap is "overdue"; customers with an active `RefillReminder` due in ≤ 3 days are "refill due". Both feed the Customers screen and the notification campaigns (§15).

**ABC classes** — rank products by 90-day net sales; A = cumulative first 80 %, B = next 15 %, C = last 5 %.

**Alert rules** (evaluated every 5 min by the scheduler; each has a `dedupeKey` so the same alert fires once per condition/day; thresholds editable in Settings → Analytics):

| Alert | Default condition | Severity |
|-------|------------------|----------|
| Order waiting | `pending` order older than 15 min (30 for COD needing a call) | warning → critical at 60 min |
| Prescription waiting | `pending` prescription older than 2 h | warning |
| Low / out of stock | `stock ≤ lowStockThreshold` / `= 0` (bestsellers escalate) | warning / critical |
| PhonePe failures | ≥ 3 failed attempts in 30 min | critical (maybe provider outage) |
| Refund failed · late payment · amount mismatch | any occurrence | critical |
| Cancellation spike | day's rate > max(15 %, 2 × 4-week average) | warning |
| Revenue/orders anomaly | |z| > 3.5 | info / warning |
| Voucher near limit | ≥ 90 % of `maxUses` used | info |
| Voucher/deal ending | ≤ 48 h to `endsAt` | info |
| Price-config error | product with cost > selling price, or `base > max` | warning |
| Pipeline drift | summary ≠ raw totals | critical |
| Job failed | scheduler job `ok = false` | critical |

### 12.7 Reliability and performance targets

| Target | Value |
|--------|-------|
| Overview API (cold) | < 300 ms on the free VM with 1 M orders (reads ≤ 400 summary rows) |
| Overview API (cached) | < 30 ms |
| Recompute one day | < 1 s |
| Dashboard works with AI keys deleted | Yes — verified by a CI test that runs the whole analytics API with `AI_DISABLED=1` |
| Summary vs raw drift | 0 rows; checked nightly |

### 12.8 Analytics test plan

- **Reconciliation test:** seed 5,000 random orders across statuses/payment methods/IST day boundaries (including 23:59 and 00:01 IST) → every summary metric equals an independent brute-force calculation.
- **Definition tests:** one fixture per metric in §12.3 with hand-computed expected values (including orders with missing costs, vouchers, loyalty tender, cancellations after payment).
- **Time-zone tests:** an order at 18:45 UTC belongs to the **next** IST day.
- **Forecast tests:** known seasonal series → forecast within tolerance; < 28 days → fallback path; noisy series → hidden.
- **Alert tests:** each rule fires once, is de-duplicated, and clears when the condition ends.
- **No-AI test:** whole suite passes with AI disabled and with an AI mock that times out / returns garbage.

---

## 13. Optional AI Layer

### 13.1 Where AI is — and isn't — used

AI is used only where it does something rules cannot do well: **turning many trusted numbers into readable, prioritised advice, and drafting text.** It is never used for arithmetic, forecasting, pricing, discount decisions, payment decisions, or anything that changes money or stock.

| # | Feature | Why AI helps | Without AI (fallback) |
|---|---------|-------------|----------------------|
| F1 | **Business brief** (daily / weekly) | Synthesises KPIs, movers, alerts, forecast and stock risk into a short narrative with prioritised actions | **Auto summary** built from templates over the same facts ("Revenue ₹X, up Y% vs previous 7 days; top mover …; 3 products below reorder point …") |
| F2 | **Product content draft** | Drafts description, highlights and SEO text from name/composition | Manual entry + a text template per category |
| F3 | **Review second opinion** | Judges ambiguous reviews and suggests a reply | Rules-only moderation: rating/length/profanity/link/phone-number/duplicate checks; ambiguous → manual queue |
| F4 | **Marketing copy** | Drafts notification/email text for a campaign | Template library with `{{variables}}` |

**Deliberately not AI:** sales forecast, reorder quantities, anomaly flags, customer segments, alerts, voucher/deal evaluation, margin warnings, order/payment logic, prescription review. These are deterministic (§12.6) — cheaper, explainable, and available during an outage.

### 13.2 Architecture

```
analytics (trusted facts) ──▶ ai/facts.ts   builds a small JSON (≤ 2 KB: aggregates + product names only)
                                   │
                                   ▼
                            ai/client.ts    OpenAI-compatible HTTP client (fetch), timeout 15 s
                                   │         • circuit breaker: 3 consecutive failures → open for 15 min
                                   │         • budget: ai.dailyCallLimit (default 30) + per-admin 60 s cooldown
                                   │         • 429 / quota / billing error → disabled until next day + info alert
                                   ▼
                            ai/validate.ts  Zod-validated JSON output
                                   │         • NUMERIC GUARD: every number in the text must appear in the input facts
                                   │           (±rounding); otherwise the output is discarded
                                   ▼
                            AiInsight row (source = "ai")      …or…      rules/summary.ts (source = "rules")
```

Rules that keep AI safe, cheap and optional:

1. **Off by default** (`ai.enabled = false`, kill switch `AI_DISABLED=1` in the environment). Nothing breaks when off.
2. **Scheduled, not interactive:** the brief is generated once per day at 07:30 IST and cached; "Refresh" is rate-limited. No AI call sits on a customer-facing request path.
3. **Facts in, words out.** The model is told to use only the supplied numbers; the numeric guard enforces it.
4. **Privacy:** no customer names, phones, addresses, prescription content or order ids ever leave the server — only aggregates and product names. This also matters because free AI tiers may use submitted data to improve the provider's products.
5. **Human in the loop for content:** F2/F4 output is a *draft* inserted into the editor; nothing is published or sent automatically. F2 prompts forbid dosage, cure or safety claims.
6. **AI can flag but never decide:** in review moderation, AI may move a review to "needs attention"; approval/rejection stays rule-based or human.
7. **Cached by `inputHash`:** identical facts → no new call.

### 13.3 Provider options (free-first)

| Option | Cost | Notes |
|--------|------|-------|
| **Google Gemini API (AI Studio free tier)** — default suggestion | $0, no card | ✅ Free tier exists, but limits change without notice and are visible only in AI Studio; preview models are paid-only → config pins a stable, free-tier-eligible model name and the code never assumes a limit. Expected use is a few dozen calls/day. |
| **Self-hosted open-source model (e.g. via Ollama)** | $0 | Runs on the same VM; with 12 GB RAM only small models are practical and responses are slow — acceptable for a once-a-day brief, not for interactive use. Same OpenAI-compatible adapter. |
| Other providers with free tiers (Groq, OpenRouter free models, etc.) | $0 | ⚠️ Not verified in this review — evaluate with the §2.1 checklist before use. |
| Any paid provider | Paid | ❌ Needs your approval. |

### 13.4 Business-brief contract

Input facts (example, abbreviated):

```json
{ "period": "2026-W49", "currency": "INR",
  "kpis": { "revenue": {"value": 184250, "prev": 163900}, "orders": {"value": 212, "prev": 190}, "aov": {"value": 869, "prev": 863},
            "grossProfit": {"value": 23800, "prev": 21100}, "costCoveragePct": 82, "cancellationRatePct": 6.1 },
  "topMovers": [{"name": "…", "unitsDeltaPct": 38}], "reorder": [{"name": "…", "daysOfCover": 2}],
  "alerts": ["3 products out of stock", "PhonePe success rate 91%"], "forecastNext7": {"revenue": 191000, "wape": 18},
  "discounts": {"discountRatePct": 9.4, "topVoucher": {"code": "WELCOME10", "uses": 41, "marginPct": 12}} }
```

Output schema (validated): `{ headline: string≤120, whatChanged: string[≤3], risks: string[≤3], actions: {text: string, why: string}[≤3] }`.

System prompt (essence): *"You are a retail analyst for a small pharmacy. Use ONLY the numbers in the facts. Do not invent numbers or causes you cannot see. Return JSON matching the schema. Plain, short sentences. Prefer actions the owner can do today."*

### 13.5 Degradation matrix

| Failure | What the admin sees |
|---------|--------------------|
| AI disabled / no key | Brief card shows the **Auto summary** badge; all other screens identical |
| Provider timeout / 5xx | One retry, then Auto summary; circuit opens after 3 failures |
| Free quota exhausted (429) | Auto summary until the next day; one info alert |
| Provider returns invalid JSON or numbers not in facts | Output discarded, Auto summary shown, event logged |
| Provider changes terms (becomes paid-only) | Billing/403 error disables AI and alerts you; nothing is ever auto-billed because no card is attached |
| Review moderation AI down | Rules-only moderation continues; ambiguous reviews wait in the manual queue |

### 13.6 AI test plan

Mock provider returning: valid output · invalid JSON · hallucinated number · timeout · 429 · 500 loop. Assertions: dashboard endpoints stay green and fast; the correct fallback is stored; circuit breaker opens/closes on schedule; daily budget respected; no PII in recorded outbound payloads.

---

## 14. Admin Panel

### 14.1 Navigation

```
Overview        Dashboard
Catalog         Products (low-stock badge) · Brands · Categories
Sales           Orders (pending badge) · Payments · Prescriptions (pending badge) · Manual Requests · Customers
Analytics       Sales · Products & Inventory · Discounts & Offers · Customers · Payments & Delivery
Marketing       Offers & Banners · Deals · Vouchers · Campaigns · Newsletter · App Notifications · Reviews · AI Writing Tools
Operations      Delivery Zones · Reports
System          Notification Templates · Settings · Admins · Error Logs
Footer          Store open/closed toggle · profile · logout
Header          Sidebar toggle · breadcrumbs · command palette (Ctrl/Cmd+K) · dark mode · notification bell
```

Removed: **Payment Methods** (only COD + PhonePe exist; their settings live under Settings → Checkout & Payments). New: **Payments** (list of attempts, refund actions, COD cash variance) and the **Analytics** group.

### 14.2 Views (24)

| # | View | Purpose |
|---|------|---------|
| 1 | Dashboard | Overview analytics + alerts + brief |
| 2–3 | Products / ProductEdit | Table, filters, bulk ops, CSV; editor with Basic, Pricing (live price/margin preview), Inventory, Gallery, ✨ content draft |
| 4–5 | Brands / Categories | CRUD, images, hierarchy |
| 6–7 | Orders / OrderDetail | Filters by status/payment/zone/date; timeline, items edit (§6.11), status actions, COD cash entry, refund, invoice PDF |
| 8 | Payments | PhonePe attempts, status, retries, refunds; COD collected vs due |
| 9–10 | Prescriptions / ManualRequests | Review, verify/reject, convert to order |
| 11 | Customers | Phone-based list, orders, loyalty ledger, PIN reset, COD restriction toggle |
| 12 | Reviews | Moderation queue with rule flags (✨ second opinion if enabled) |
| 13 | Vouchers | CRUD with live preview and usage report (§6.8) |
| 14 | Deals | Timed discounts with validation |
| 15 | Offers & Banners | Banner CRUD with scheduling |
| 16 | Campaigns | Campaign records + notification/email sends |
| 17 | AI Writing Tools | Draft marketing text (templates when AI off) |
| 18 | Newsletter | Subscribers |
| 19 | AppNotificationCenter | Templates, broadcast, delivery/read analytics |
| 20 | DeliveryZones | Zones, fees, COD allowed, overlap validation |
| 21 | Settings | Tabs below |
| 22 | Reports | Exports with date range |
| 23 | ErrorLogs | Filter, resolve, group by module |
| 24 | Admins | Users, roles, permission picker |

(Analytics has five sub-screens under view 1's group; Notification Templates live inside Settings → Notifications.)

### 14.3 Settings tabs

| Tab | Contents |
|-----|----------|
| Store | Name, tagline, contact, GST no., drug licence no., opening hours, holidays |
| Pricing & Discounts | `upgradeThreshold`, `enforceCostFloor`, round-to, default tax behaviour (inclusive) |
| Loyalty | Earn rate, redemption cap %, minimum redeem |
| Checkout & Payments | COD on/off, `codMaxAmount`, `codRequireCall`, `codMaxCancelled90d`; PhonePe environment + credentials + **Test connection** + webhook URL display; payment-expiry minutes |
| Delivery | Defaults; zones are managed in their own view |
| Auth | Auth mode (`pin` / `pin_plus_otp`), lockout thresholds |
| Notifications | Admin alert preferences; SMTP host/port/user/password + test |
| Storage | R2 credentials + test; local fallback toggle |
| Analytics | Alert thresholds, `leadTimeDays`, `coverDays`, `gatewayFeePct` |
| AI | Enable switch (default off), provider/base URL/model, daily limit, test connection, usage today |

Secrets are write-only in the UI (masked after save, last 4 characters shown) and read from environment variables first.

---
# PART IV — PLATFORM

## 15. Notifications

### 15.1 Channels

| Channel | Used for | Cost / provider |
|---------|----------|-----------------|
| **Push** (FCM via Expo push service) | Order updates, payment result, back-in-stock, reminders | No per-message charge ⚠️ (not re-verified) · token in `DeviceRegistration.fcmToken` |
| **In-app** | Same events + promotions, review requests; read/click tracking | Free (own DB) |
| **Email** (admins only) | New order, low stock, critical alerts, PIN-reset codes (customers with an email) | Nodemailer + any SMTP. ⚠️ Free SMTP plans have daily caps — check the cap of the provider you choose against your expected volume (admin alerts are low-volume). |
| **SMS** | **Not used by default.** Optional adapter if you approve paid SMS (§5.3) | Paid |

Customer preferences (`AppNotifPreference`) are respected for non-essential categories; order and payment updates are always sent.

### 15.2 Automatic triggers

| Event | Customer | Admin |
|-------|----------|-------|
| Order placed (COD) | Push + in-app | Alert "New order" |
| PhonePe payment success | Push + in-app "Payment received" | Alert "New order (paid)" |
| PhonePe payment failed / expired | Push + in-app with Retry / Switch to COD | — (critical only if spike) |
| Confirmed · Packed · Out for delivery | Push + in-app | — |
| Delivered | Push + in-app + points earned; review request +3 days | — |
| Cancelled | Push + in-app (+ refund notice for PhonePe) | — |
| Refund completed / failed | Push (completed) | Critical on failure |
| Back in stock | Push to subscribers | — |
| Medicine/refill reminder | Push at the scheduled IST time | — |
| Low stock · Rx waiting · pending order · anomalies · pipeline drift | — | Alert (§12.6), de-duplicated by `dedupeKey` |

### 15.3 Scheduler (single runner)

One process runs all jobs, guarded by a Postgres advisory lock so a restart or second container cannot double-run them; each run is recorded in `JobRun`.

| Job | Cadence (IST) |
|-----|---------------|
| PhonePe reconciliation · payment-expiry · refund status | every 5 min |
| Alert rules (§12.6) | every 5 min |
| Medicine reminders | every 5 min (matches `times`) |
| Refill reminders · review requests | daily 10:00 / 11:00 |
| AI brief (only if enabled) | daily 07:30 |
| Analytics recompute (last 3 days) + reconcile | nightly 02:30 |
| Full analytics rebuild | weekly, Sunday 03:00 |
| Database backup → R2 | nightly 03:15 |
| Cleanup: expired OTP/RateLimit rows, error logs > 90 days, read notifications > 180 days | daily 04:00 |

---

## 16. File Storage

- **Primary:** Cloudflare R2 (S3-compatible) through `aws4fetch`. Free allowance: 10 GB, 1 M writes/month, 10 M reads/month, no egress fees (§2.2).
- **Fallback:** local disk volume (`/data/uploads`) when R2 is not configured — adequate for a single-server deployment.
- Supabase, Azure Blob and AWS S3 adapters and the AWS SDK are **removed**.

| Category | Privacy | Notes |
|----------|---------|-------|
| `products`, `brands`, `categories`, `store`, `banners` | Public (R2 public URL) | Resized to WebP, max 1200 px; long cache headers |
| `prescriptions` | **Private** | Never public; admin views through signed URLs valid 5 minutes; every access logged |
| `backups` | **Private** | Encrypted database dumps: 14 daily + 8 weekly retained |

**Upload pipeline:** auth → MIME sniffing (not just extension) → size limit (10 MB; prescriptions 8 MB each, max 5) → SHA-256 duplicate check → `sharp` (open source) re-encode/strip EXIF/resize → store → return key. Removed: payment screenshots and QR codes (no manual UPI).

**Budget guard:** a daily job sums stored bytes; at 80 % of the free allowance an admin alert fires, and image resizing targets are tightened automatically (quality 75).

---

## 17. Customer Mobile App

### 17.1 Structure

```
Tabs        Home · Shop · Cart · Orders · Account
Screens     Product detail · Search · Checkout · Payment status · Order success · Track order
            Prescription upload · Manual request · Addresses · Wishlist · Notifications
Auth        Login (phone + PIN) · Register · Reset PIN
```

### 17.2 State and data

```
Zustand        useAuthStore { customer, token, login(), logout() }  ·  useCartStore { quote, add(), update(), remove(), applyVoucher() }
React Query    catalog (60 s stale), cart quote, orders, wishlist, addresses; persisted to AsyncStorage for offline browsing
Server truth   the cart shows the server's priceCart() quote — the app never computes prices
```

### 17.3 Checkout and payment screens

- **Checkout:** address card → totals (from `/api/checkout/quote`) → points slider → two radio options: **Cash on Delivery** (disabled with a reason if not allowed) and **PhonePe** → *Place order*. The app generates the `Idempotency-Key` when the screen opens and sends `expectedTotal`.
- **PhonePe:** open `redirectUrl` in `expo-web-browser`; the return page deep-links to `pmsapp://pay/return?o=<orderNumber>`; the **Payment status** screen polls `GET /api/orders/:id` every 3 s (max 2 min) and always trusts the server's verdict, never the redirect.
- **Failure UX:** *Retry payment* · *Switch to COD* (if allowed) · *Cancel order*. Pending payments also show a banner on the Orders tab.

### 17.4 Native features

| Feature | Module |
|---------|--------|
| Prescription camera / gallery | `expo-camera`, `expo-image-picker` |
| GPS address fill | `expo-location` |
| Push | `expo-notifications` (FCM) |
| Secure token storage | `expo-secure-store` |
| Payment browser | `expo-web-browser` |
| Haptics, offline cache | `expo-haptics`, AsyncStorage |

### 17.5 Distribution at zero cost

| Step | How |
|------|-----|
| Build | EAS Build free tier (low priority, monthly quota; free accounts cannot be billed for overage) — or local `expo prebuild` + Gradle when the quota is used |
| Install | Signed APK from your own site; app checks `/api/app/version` on launch and shows an update prompt |
| Play Store | Optional; one-time developer fee ⚠️ — needs your approval (Appendix D) |

---

## 18. API Specification

### 18.1 Conventions

```
Success  { ok: true,  data: T, meta?: {...} }
Error    { ok: false, error: { code: string, message: string, details?: any, ref?: string } }   // ref = ErrorLog id
Money    integer PAISE in every response field named *Paise or inside pricing objects; the app formats ₹
Dates    ISO-8601 UTC
Auth     Customer: Authorization: Bearer <jwt>   ·   Admin: httpOnly cookie
Pagination  ?page=&limit= (admin tables) · ?cursor=&limit= (mobile feeds)
Idempotency Idempotency-Key header on POST /api/checkout
```

Common codes: `UNAUTHENTICATED` 401 · `FORBIDDEN` 403 · `VALIDATION_FAILED` 422 · `NOT_FOUND` 404 · `INVALID_TRANSITION` 409 · `PRICE_CHANGED` 409 · `RATE_LIMITED` 429 · `INSUFFICIENT_STOCK`/`VOUCHER_*`/`DELIVERY_UNAVAILABLE`/`MIN_ORDER_NOT_MET`/`COD_NOT_ALLOWED` 422 · `INTERNAL` 500.

### 18.2 Public and customer APIs

```
Auth
  POST /api/auth/register            { phone, name, pin, address, email? }
  POST /api/auth/login               { phone, pin }
  POST /api/auth/change-pin          { oldPin, newPin }                      (Bearer)
  POST /api/auth/reset-pin/request   { phone }       POST /api/auth/reset-pin/confirm { phone, code, newPin }
  GET  /api/auth/me                                                          (Bearer)
  (only when auth.mode = pin_plus_otp: POST /api/auth/otp/send, /api/auth/otp/verify)

Catalog (public, short in-process cache + HTTP Cache-Control)
  GET /api/catalog/home-feed · /featured · /categories · /brands · /banners
  GET /api/catalog/products?query=&categoryId=&brandId=&sort=&cursor=&limit=
  GET /api/catalog/products/:slug · /api/catalog/products/:id/recommendations
  GET /api/deals

Cart (Bearer) — every response is the full priced quote
  GET  /api/cart
  POST /api/cart/add { productId, qty }      POST /api/cart/update { itemId, qty }      POST /api/cart/remove { itemId }
  POST /api/cart/voucher { code }            DELETE /api/cart/voucher

Checkout & orders (Bearer)
  GET  /api/checkout/quote?addressId=&points=
  POST /api/checkout                         (Idempotency-Key required)
  GET  /api/orders · /api/orders/:id · /api/orders/:id/track
  POST /api/orders/:id/pay                   retry PhonePe
  POST /api/orders/:id/switch-to-cod         if allowed
  POST /api/orders/:id/cancel · /api/orders/:id/reorder
  POST /api/payments/phonepe/webhook         (PhonePe → server; verified; no Bearer)

Account
  GET/POST/PUT/DELETE /api/addresses        GET/POST/DELETE /api/wishlist[/:productId]
  POST /api/reviews                          POST /api/prescriptions (multipart)     POST /api/manual-requests
  POST /api/delivery/check · /api/delivery/calculate
  POST /api/devices/register { deviceId, platform, fcmToken }
  GET  /api/notifications · /unread-count    PUT /api/notifications/preferences
  POST /api/stock-subscriptions { productId }
  GET  /api/loyalty                          balance + ledger
  GET  /api/app/version
  GET  /api/health                           (public) DB + job heartbeat
```

### 18.3 Admin APIs (cookie + permission per route)

```
Auth        POST /api/admin-auth/login · /logout        GET /api/admin-auth/me
Products    GET/POST /api/admin/products   GET/PUT/DELETE /api/admin/products/:id (DELETE = archive)
            POST /api/admin/products/bulk · GET /api/admin/products/export · POST/DELETE /api/admin/products/:id/gallery
Brands · Categories · Banners · Deals · DeliveryZones   standard CRUD (+ validation from §6.8, §11.1)
Vouchers    CRUD + POST /api/admin/vouchers/preview + GET /api/admin/vouchers/:id/usage
Orders      GET /api/admin/orders · /:id
            PUT /api/admin/orders/:id/status { to, note?, collectedAmount? }
            PUT /api/admin/orders/:id/items          (re-priced, §6.11)
            POST /api/admin/orders/:id/notes · /rx-verify
Payments    GET /api/admin/payments · POST /api/admin/payments/:id/refund { amount, reason }   (permission "payments")
Customers   GET /api/admin/customers · /:id    POST /api/admin/customers/:id/reset-pin · /cod-restriction
Prescriptions · ManualRequests · Reviews   list / detail / verify|reject|approve / convert
Analytics   see §12.5
AI          GET/PUT /api/admin/ai/config · POST /api/admin/ai/test · POST /api/admin/ai/draft-product · /draft-marketing
Notifications  GET /api/admin/app-notifs/templates · POST /broadcast · GET /analytics · GET /api/admin/notifications-list · POST /mark-all-read
Settings    GET/PUT /api/admin/settings · POST /api/admin/settings/{smtp-test|storage-test|phonepe-test}
Ops         GET /api/admin/counts · /api/admin/error-logs · /api/admin/jobs · /api/admin/admins
```

---

## 19. Security

### 19.1 Authentication and authorisation

- Customer PIN (scrypt, lockouts) and admin password (scrypt) rules in §5; optional SMS OTP only after approval.
- Every route: auth → permission → Zod validation. Customers can only read/write their own resources (`WHERE customerId = auth.id` is built into the data-access helpers, not left to each route).
- Admin role/permission checks run **server-side**; cost, profit and margin fields are removed from responses for users without `analytics`.

### 19.2 Payments

- PhonePe secrets only in environment variables; never logged; never sent to clients.
- The client cannot influence amounts: totals come from the stored order. A payment is `paid` **only** after a server-side status check with matching `merchantOrderId` and amount (§7.6).
- Webhook endpoint verifies its credential header, ignores the body except for the `merchantOrderId`, and is idempotent.
- No card/UPI data touches our servers (hosted checkout).

### 19.3 Input, output and transport

- Zod schemas reject unknown fields; Prisma parameterised queries only (raw SQL always uses tagged templates).
- Admin rich text sanitised before rendering; uploads validated by content, re-encoded, EXIF stripped.
- HTTPS everywhere (Caddy/Let's Encrypt); HSTS; CSP, `X-Content-Type-Options`, `Referrer-Policy`; strict CORS allow-list for the admin origin; admin cookie `httpOnly; Secure; SameSite=Lax`; customer API is Bearer-only (CSRF-immune).
- API keys and provider secrets masked in GET responses (last 4 characters).

### 19.4 Abuse and fraud limits (DB-backed `RateLimit`)

| Surface | Limit |
|---------|-------|
| Customer login | 5 fails / phone / 15 min, 20 / IP / hour |
| Registration | 5 / IP / hour |
| Voucher attempts | 10 / customer / 10 min |
| Checkout | 10 / customer / 10 min |
| Admin login | 5 / IP / 5 min |
| PIN reset requests | 3 / phone / hour |

### 19.5 Privacy and compliance

- Collect only what delivery needs; prescriptions are private, access-logged and retained per policy; AI features receive no personal data (§13.2).
- Keep an audit trail: `OrderStatusHistory`, `OrderNote`, stock-edit notes, refund records, `ErrorLog`.
- Medicine retail rules, drug-licence display, prescription retention and India's data-protection law carry legal obligations. This document is engineering guidance, not legal advice — confirm requirements with a qualified professional before launch.

### 19.6 Error handling

All routes use `withApi()`; failures write `ErrorLog` (module, endpoint, status, stack); production responses never include stack traces and carry a `ref` id the admin can look up; client-side crashes report through the same endpoint.

---
## 20. Performance

### 20.1 Targets (on the free VM: 2 OCPU / 12 GB)

| Operation | Target (p95) |
|-----------|--------------|
| Catalog list / product detail | < 200 ms |
| Cart quote (`priceCart`, ≤ 30 lines) | < 100 ms including DB reads (the pure function itself < 2 ms) |
| Checkout transaction | < 800 ms |
| Admin overview (cold / cached) | < 300 ms / < 30 ms |
| Mobile cold start to home screen | < 3 s on a mid-range Android; cached catalog available offline |

### 20.2 Techniques

| Area | Approach |
|------|----------|
| Caching | In-process caches: settings 5 s, auth identity 30 s, analytics 60 s, catalog lists 60 s (invalidated on product/price change), AI insight by `inputHash`. HTTP `Cache-Control` on public catalog responses. Optional free Cloudflare proxy in front for static assets ⚠️ |
| Database | Prisma `select` only; all FKs indexed; partial indexes for open orders and live payments (§4.4); trigram search; analytics from summary tables; connection limit ~10 (self-hosted) |
| Postgres tuning (12 GB VM) | `shared_buffers` ≈ 1 GB, `effective_cache_size` ≈ 4 GB, `work_mem` 8 MB, `max_connections` 50 |
| Admin web | All views lazy-loaded; jsPDF, charts and heavy libs `import()`-ed on demand; React Query `staleTime` 60 s; CSS-only animation |
| Backend bundle | No AWS SDK, no Z.AI SDK, no vendor payment SDK — `fetch` + `aws4fetch` keep cold start and memory low |
| Mobile | Image lazy-load with placeholders, list virtualisation, request de-duplication, offline persistence |
| Capacity | A single small VM comfortably serves a local pharmacy (hundreds of orders/day); the Docker layout lets the app move to a bigger host unchanged |

---

## 21. Testing & Quality Gates

### 21.1 Test pyramid

| Layer | Tooling (all open source) | What it protects |
|-------|---------------------------|------------------|
| Unit | Vitest | `priceCart` golden cases, rounding, state machines, voucher validation, Holt-Winters, RFM, alert rules, AI output guard |
| Property | fast-check | Pricing invariants P1–P10 (§6.10) |
| Integration | Vitest + real PostgreSQL in Docker | Checkout transaction, concurrency (stock/voucher/points), payment races, analytics reconciliation, permission checks |
| Contract | Zod schemas shared by app and server | Request/response shape stays in sync |
| Provider sandbox | PhonePe test environment | Create, status, webhook, refund flows |
| End-to-end | Playwright (admin) · Maestro or Detox (mobile), run on a schedule | Register → add to cart → voucher → COD order → admin delivers; same with PhonePe sandbox |
| Resilience | Mocked outages | PhonePe down, AI down, R2 down, DB slow — each degrades as specified |

CI can run on GitHub Actions ⚠️ (free allowance depends on repository visibility and plan — check before relying on it) or locally with one `npm run verify` script that runs lint, type-check and all tests.

### 21.2 Release gates (all must pass)

1. Type-check strict, lint clean (including the module-boundary rule in §3.2).
2. Pricing property tests (10,000 runs) and golden cases pass.
3. Concurrency tests: no oversell, no voucher over-use, no double payment transition.
4. Analytics reconciliation test: summary = brute-force on seeded data (including IST boundaries).
5. **No-AI suite:** entire API + admin smoke tests pass with `AI_DISABLED=1`.
6. Every API route has a try/catch (`withApi`) — enforced by a route-scanning test.
7. PhonePe sandbox scenarios pass; a manual low-value live payment and refund succeed before go-live.
8. Backup restore drill completed once on a fresh machine.

---

## 22. Deployment & Operations (Free Tier)

### 22.1 Topology

```
Domain / DNS ──▶ Oracle Always Free Arm VM  (2 OCPU / 12 GB — current allowance, §2.2)
                  └─ docker compose
                      ├─ caddy      (HTTPS, reverse proxy)
                      ├─ app        (Next.js standalone: API + admin panel + scheduler)
                      └─ postgres   (volume on VM disk)
                 Cloudflare R2 ◀── images, private prescriptions, encrypted nightly backups
```

**Alternative database:** Neon free plan (verified limits in §2.2) if you prefer a managed Postgres — mind the 1 GB cap and the cold start after 5 idle minutes; the app container is identical.

### 22.2 Risks of the free host, and mitigations

| Risk | Mitigation |
|------|-----------|
| Oracle may reclaim an idle Always Free VM | Keep the app healthy and monitored; the nightly dump to R2 + one-command rebuild means recovery on any VPS in under an hour. Upgrading the Oracle account to pay-as-you-go keeps the Always Free resources free but requires a card — **your decision** (Appendix D) |
| Free allowance shrinks again (it already did once in 2026) | Everything runs in Docker with no host-specific services; size for 2 OCPU / 12 GB; migration runbook kept in the repo |
| Single VM = single point of failure | Daily + weekly backups, tested restore, uptime check, documented rollback |
| Free tiers elsewhere change | Each external service sits behind an adapter (storage, email, AI, payments) so swapping is a configuration + one-file change |

### 22.3 Operations checklist

- **Deploy:** `git pull && docker compose up -d --build` (or a free CI deploy over SSH); migrations via `prisma migrate deploy`; health check `/api/health` must pass before traffic is switched.
- **Backups:** `pg_dump | gzip | age` (open-source encryption) → R2 `backups/`; retention 14 daily + 8 weekly; restore drill every quarter.
- **Monitoring (free):** `/api/health` + an external uptime pinger on a free plan ⚠️ (verify limits), `ErrorLog` + admin alerts, `JobRun` heartbeat (alert if any job misses 2 cycles), disk/RAM check in the nightly job.
- **Secrets:** `.env` on the server only (permissions 600); never in git; rotate PhonePe/SMTP/AI keys on staff changes.
- **Billing safety:** no service is attached to a credit card unless listed in Appendix D and approved; set vendor-side spend alerts wherever a card is required.

### 22.4 Cost summary

| Item | Expected monthly cost | Status |
|------|----------------------|--------|
| Hosting (Oracle Always Free VM) | ₹0 | ✅ verified; reclaim/allowance risks above |
| Database (self-hosted Postgres / Neon Free) | ₹0 | ✅ |
| Object storage (R2 free tier) | ₹0 within 10 GB | ✅ |
| HTTPS certificates (Let's Encrypt via Caddy) | ₹0 | ⚠️ |
| Push notifications (FCM) | ₹0 | ⚠️ |
| Mobile builds (EAS free / local) | ₹0 | ✅ |
| AI (Gemini free tier, optional) | ₹0 | ✅ limits volatile |
| Email (free SMTP) | ₹0 | ⚠️ confirm provider cap |
| **PhonePe gateway fee** | **% of each online payment** | ✅ unavoidable; 0 for COD |
| **Domain name** | small yearly fee | ⚠️ needs approval |
| Play Store registration | one-time fee | ⚠️ optional, needs approval |
| SMS OTP | per SMS | ❌ not included by default |

---

## 23. Implementation Roadmap

| Phase | Weeks | Scope | Exit criteria |
|-------|-------|-------|---------------|
| **0. Setup & approvals** | 0 | Resolve Appendix D; create free accounts (R2, Oracle, PhonePe merchant onboarding, Firebase for FCM); repo, CI script, Docker compose | PhonePe sandbox credentials in hand; app boots on the VM |
| **1. Foundation + pricing** | 1–2 | Prisma schema + migrations/CHECKs, auth (PIN + admin), catalog APIs, delivery zones, **`priceCart` with full test suite**, cart quote API | Property + golden + concurrency tests green |
| **2. Checkout & payments** | 3–4 | Idempotent checkout, COD end-to-end, PhonePe create/status/webhook/refund, reconciliation + expiry jobs, order lifecycle + loyalty + stock | PhonePe sandbox scenarios pass; race tests pass |
| **3. Admin panel + analytics** | 5–6 | Admin shell, products/orders/payments/vouchers/deals/zones, rollups + nightly reconcile, dashboards, forecast/reorder/alerts | Reconciliation test green; dashboard < 300 ms; works with AI off |
| **4. Customer app** | 6–8 | Tabs, auth, product detail, cart/quote, checkout + PhonePe return flow, prescriptions, push, offline | Full COD and PhonePe order from a real Android phone |
| **5. Optional AI, hardening, go-live** | 9 | AI brief/drafts/review assist (if approved), security pass, backup drill, load smoke test, soft launch to a small group | All release gates (§21.2); live low-value PhonePe payment + refund verified |

Build commands:

```bash
npm ci
npx prisma migrate dev          # dev;  `prisma migrate deploy` in production
npm run db:seed                 # categories, zones, templates, default settings
npm run dev                     # http://localhost:3000
npm run verify                  # lint + typecheck + all tests

# mobile
cd pms-app && npm ci && npx expo start
npx eas build -p android --profile preview      # free tier;  or:  npx expo prebuild -p android && cd android && ./gradlew assembleRelease
```

---

## Appendix A: Environment Variables

```bash
# ── Core ─────────────────────────────────────────────
NODE_ENV=production
APP_URL=https://yourdomain.in                 # public base URL (admin + API)
DATABASE_URL=postgresql://pms:***@postgres:5432/pms?connection_limit=10
DIRECT_URL=postgresql://pms:***@postgres:5432/pms
AUTH_SECRET=<openssl rand -hex 32>
TZ=Asia/Kolkata

# ── PhonePe (only online payment method) ─────────────
PHONEPE_ENV=sandbox                           # sandbox | production
PHONEPE_CLIENT_ID=
PHONEPE_CLIENT_SECRET=
PHONEPE_CLIENT_VERSION=
PHONEPE_WEBHOOK_USER=
PHONEPE_WEBHOOK_PASS=

# ── Storage (Cloudflare R2) ──────────────────────────
R2_ACCOUNT_ID=
R2_ACCESS_KEY=
R2_SECRET_KEY=
R2_BUCKET_PUBLIC=pms-public
R2_BUCKET_PRIVATE=pms-private
R2_PUBLIC_URL=https://pub-xxxx.r2.dev
UPLOAD_DIR=/data/uploads                      # local fallback

# ── Email (admin alerts, PIN-reset codes) ────────────
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM="PMS Pharmacy <care@yourdomain.in>"

# ── Push ─────────────────────────────────────────────
FIREBASE_PROJECT_ID=
FCM_SERVICE_ACCOUNT_JSON=                     # path to service-account file for server-side sends

# ── AI (optional; leave empty to disable) ────────────
AI_DISABLED=0                                 # 1 = hard kill switch
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_API_KEY=
AI_MODEL=<a stable free-tier-eligible model name — confirm in AI Studio>

# ── Backups ──────────────────────────────────────────
BACKUP_AGE_RECIPIENT=                         # public key for `age` encryption

# ── Optional paid adapters (OFF; require approval) ───
# SMS_PROVIDER=msg91|twilio   SMS_API_KEY=   SMS_SENDER_ID=   SMS_DLT_TEMPLATE_ID=
```

Removed from the previous version: `SMS_*` (now optional), `RAZORPAY_*`, `Z_AI_*`, Supabase/Azure/S3 settings, Vercel-specific variables.

---

## Appendix B: Repository Structure

```
project-root/
├── src/
│   ├── app/
│   │   ├── api/                    # route handlers (all via withApi)
│   │   ├── admin/                  # admin SPA shell
│   │   ├── p/[slug]/               # SSR product pages (SEO)
│   │   └── pay/return/             # PhonePe return landing → deep link to app
│   ├── components/{admin,ui}/
│   ├── lib/
│   │   ├── pricing/                # price-cart.ts (pure) · money.ts · rounding.ts · tests
│   │   ├── checkout/               # place-order.ts · quote.ts · idempotency.ts
│   │   ├── payments/               # phonepe.ts · confirm-payment.ts · refund.ts · cod.ts
│   │   ├── vouchers/               # validate.ts · claim.ts · release.ts
│   │   ├── orders/                 # transitions.ts · stock.ts · loyalty.ts
│   │   ├── analytics/              # rollups.ts · queries/ · forecast.ts · reorder.ts · anomaly.ts · rfm.ts · alerts.ts
│   │   ├── ai/                     # client.ts · facts.ts · validate.ts · prompts.ts · rules-summary.ts
│   │   ├── auth/ · notifications/ · storage/ · scheduler/
│   │   └── db.ts · api.ts (withApi, errors) · settings.ts
│   └── hooks/
├── pms-app/                        # React Native (Expo) app
│   ├── app/{(tabs),checkout,auth,...}   # Expo Router
│   └── lib/{api,stores,components}
├── prisma/{schema.prisma, migrations/, sql/checks.sql, seed.ts}
├── docker/{Dockerfile, docker-compose.yml, Caddyfile}
├── scripts/{backup.sh, restore.sh, verify.sh}
└── tests/{unit, property, integration, e2e}
```

---

## Appendix C: Defect Register (v2 blueprint → fix)

| # | Defect found in the previous blueprint | Impact | Fix | § |
|---|----------------------------------------|--------|-----|---|
| 1 | Grand total **added tax on top of** tax-inclusive MRP | Customers over-charged | Prices are GST-inclusive; tax extracted for invoice only | 6.5 |
| 2 | Voucher `scope`/`scopeId` existed but pricing steps never used it; "eligible subtotal" undefined | Wrong or untestable discounts | Eligibility, minimum and allocation defined per line | 6.5–6.6 |
| 3 | Invariant "total discount ≤ `maxDiscountPct`" not enforceable once cart-level voucher/loyalty applied | Margin leakage | Per-line headroom; voucher bounded by headroom; loyalty modelled as tender with cap | 6.2, 6.5 |
| 4 | `Deal` model ignored by the pricing steps | Deals had no effect or double-applied | Deal replaces base discount, clamped to max | 6.2 |
| 5 | Upgrade threshold undefined (what subtotal? repeated?) | Oscillating/inconsistent totals | Evaluated once on pre-upgrade subtotal | 6.5 |
| 6 | Floating/Decimal rounding unspecified | Paise mismatches between app, order, invoice | Integer paise; one rounding table; roundOff stored | 6.3 |
| 7 | `usedCount` incremented without a conditional | Voucher over-redemption under concurrency | Conditional `UPDATE … WHERE usedCount < maxUses` | 6.7 |
| 8 | No per-customer voucher limit; no release on cancel | Abuse; lost uses | `maxUsesPerCustomer`, advisory lock, `releasedAt` | 6.7 |
| 9 | Stock check then unconditional decrement | Negative stock / oversell | Row lock + `AND stock >= qty` | 7.5 |
| 10 | Pricing computed outside the checkout transaction using `db` | Price/stock mismatch | Re-price inside the transaction | 7.5 |
| 11 | "Idempotency = cart empty the second time" | Lost-response retries failed; no protection if cart re-filled | `Idempotency-Key` + unique constraint | 7.4 |
| 12 | Payment status conflated with order status; Razorpay fields on `Order` | No attempt history, hard to reconcile | `Payment` table, separate state machines | 4.3, 7.9 |
| 13 | No payment verification/expiry/refund design | Paid-but-unconfirmed or unpaid-but-reserved orders | Status API + webhook + reconciliation + expiry + refunds | 7.6–7.7 |
| 14 | Loyalty earned on `grandTotal` (incl. delivery, tax) and on points-paid portion | Over-rewarding | Earn on itemsNet − tender | 8.3 |
| 15 | Loyalty duplicates possible (idempotency only "checked") | Double award/clawback | `UNIQUE(orderId, type)` | 4.3, 8.3 |
| 16 | `onDelete: SetNull` on **required** relations (Order, Prescription, ManualRequest, AppNotifLog) | Invalid Prisma schema / orphaned legal records | `Restrict` for records that must be kept; deactivate users | 4.3 |
| 17 | `Product.sellingPrice` stored alongside discount % | Can drift from MRP × discount | Derived price | 4.1, 9.1 |
| 18 | JSON stored as text; free-text statuses | Invalid states stored | `Json`, `String[]`, enums, CHECK constraints | 4 |
| 19 | Order number generation unspecified | Collisions | DB sequence | 4.4 |
| 20 | Dashboard: "single CTE query", 5-min AI cache, AI-dependent insights | Slow at scale; blank insights when AI down; no definitions | Summary tables, defined metrics, rules fallback | 12–13 |
| 21 | Day boundaries unspecified | Wrong daily totals (UTC vs IST) | IST day bounds; tests at 23:59/00:01 | 12.1, 12.8 |
| 22 | Profit computed without cost-coverage notion | Misleading profit | Coverage % shown with every profit figure | 12.3 |
| 23 | "Offers & Banners" view had no table | Unimplementable | `Banner` model | 4.3 |
| 24 | Paid/unstable dependencies (Vercel Hobby commercial ban, Twilio/MSG91, Razorpay, Z.AI SDK, Supabase/Azure SDKs) | Policy violation or recurring cost | Free self-hosted stack; adapters | 2 |
| 25 | Rate-limit "rely on Vercel WAF" | No protection once off Vercel | DB-backed limiter | 19.4 |
| 26 | Admin `Payment Methods` screen/table | Allowed unwanted methods | Removed; two-value enum | 7.1, 14 |

---

## Appendix D: Decisions That Need Your Approval

Nothing below is enabled until you approve it. Each has a zero-cost default.

| # | Decision | Zero-cost default (in this document) | Paid / extra-cost alternative | Why it matters |
|---|----------|--------------------------------------|-------------------------------|----------------|
| 1 | **Customer login** | Phone + 6-digit PIN | SMS OTP via MSG91/Twilio (per-SMS cost, India DLT registration) | PIN doesn't prove phone ownership; COD confirmation calls compensate |
| 2 | **Domain name** | Free subdomain for testing | Buy a domain (small yearly fee) | Payments and app trust need a proper HTTPS domain |
| 3 | **PhonePe fees & onboarding** | Accept the gateway fee on online payments only | — | You asked for PhonePe; it is not free per transaction. Confirm the current rate/MDR and KYC documents with PhonePe |
| 4 | **Oracle account type** | Always Free (may be reclaimed if idle) | Pay-as-you-go account (card on file; Always Free resources stay free) | Reduces reclaim risk |
| 5 | **Play Store** | Direct APK distribution | One-time Play developer fee | Discoverability, auto-updates |
| 6 | **AI features** | Off | Enable Gemini free tier (no card) | Adds the narrative brief and drafting; core analytics unaffected |
| 7 | **SMTP provider** | Any free SMTP within its daily cap | A paid transactional email service | Only needed for admin alerts and PIN-reset codes |
| 8 | **Uptime monitoring** | Free-tier pinger | Paid monitoring | Early warning when the single VM is down |

---

*This document is the single source of truth for the rebuild. Money rules live in §6–§7, analytics definitions in §12, and every external dependency is justified against the free-tier policy in §2. When a vendor changes its free plan, update §2.2 and the matching adapter — nothing else should need to change.*
