# PMS — Pradeep Medical Store

> **Online Pharmacy Platform** built with Next.js 16, React 19, TypeScript, Prisma (PostgreSQL/Neon), Tailwind CSS 4, and shadcn/ui.

---

## Project Overview

PMS (Pradeep Medical Store) is a full-featured online pharmacy platform serving the Mathura, India area. It enables customers to browse medicines, upload prescriptions, place orders for home delivery, and manage their health needs online. The admin panel provides complete business management — from inventory and orders to analytics, AI-powered product content, and notification systems.

### Who Uses It
- **Customers**: Browse products, search medicines, upload prescriptions, place orders, track deliveries, leave reviews
- **Admins**: Manage products, brands, categories, orders, prescriptions, customers, reviews, notifications, templates, and settings
- **Super Admins**: Full access including admin management and system configuration

### Architecture
```
Customer Browser ←→ Vercel CDN ←→ Next.js Serverless Functions ←→ Neon PostgreSQL
                                    ↓
                              Cloudflare R2 (images/storage)
                                    ↓
                              AI Provider (Gemini/Groq/OpenAI)
                                    ↓
                              SMTP (email) + Web Push (notifications)
```

---

## Technology Stack

| Component | Technology |
|-----------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript 5 |
| Runtime | Node.js 24 / Bun |
| Database | PostgreSQL (Neon) via Prisma ORM |
| Styling | Tailwind CSS 4 + shadcn/ui (New York) |
| State | Zustand (client) + TanStack Query (server) |
| Auth | Custom (scrypt + HMAC-SHA256 + httpOnly cookies) |
| AI | Z.AI SDK + OpenAI-compatible providers (Gemini, Groq, OpenAI, etc.) |
| Email | Nodemailer (SMTP) |
| Push Notifications | Web Push API (VAPID) |
| PDF | jsPDF + autoTable |
| Icons | Lucide React |
| Animations | Framer Motion (customer) + CSS (admin) |

---

## Features

### Customer Website
- Homepage with hero, categories, featured products, brands, deals
- Product catalog with search, filters (category, brand, price, prescription)
- Product detail pages with gallery, reviews, related products
- Shopping cart with voucher/loyalty redemption
- Checkout with delivery zone matching
- Prescription upload + manual medicine requests
- Customer accounts (profile, addresses, order history, wishlist)
- App notifications (push notifications via PWA)
- Reviews and ratings

### Admin Panel
- Dashboard with revenue/profit analytics + AI insights
- Product management (CRUD, gallery, bulk operations, CSV import/export)
- Brand & Category management
- Order management (full lifecycle, invoice PDF, status tracking)
- Prescription verification workflow
- Manual medicine request processing
- Customer management with order history
- Review moderation (AI-assisted)
- App Notification Center (templates, broadcast, scheduling)
- Email template management
- AI integration (provider profiles, model selection, capability matrix)
- Error logs (client-side error capture)
- Settings (store, SMTP, SEO, storage, AI, hero, auth, notifications)
- Vouchers, deals, offers, campaigns
- Delivery zones, payment methods
- Admin user management with role-based permissions

---

## Database

- **Technology**: PostgreSQL hosted on Neon (ap-southeast-1)
- **ORM**: Prisma 6.x
- **Schema**: 29+ models including Product, Order, Customer, Admin, Brand, Category, Prescription, ManualRequest, Review, Voucher, Deal, NotificationTemplate, ErrorLog, etc.
- **Connection**: Via Neon pooler (port 5432) with `sslmode=require&channel_binding=require`
- **Setup**: `bun run db:push` (pushes schema to Neon) or `bun run db:seed` (seeds sample data)

### Key Environment Variables
```
DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
DIRECT_URL=postgresql://user:pass@host/db?sslmode=require
AUTH_SECRET=<32-byte-hex-string>
```

---

## AI System

### Architecture
The AI system uses a provider abstraction layer. The admin configures one active provider in Settings → AI. All AI features (content generation, image search, marketing) use this provider.

### Provider Profiles
- **Z.AI SDK** (default, no API key — sandbox only)
- **Google Gemini** (OpenAI-compatible)
- **OpenAI**
- **Groq**
- **Anthropic Claude**
- **DeepSeek**
- **Mistral**
- **OpenRouter**
- **Ollama** (self-hosted)
- **LM Studio** (local)
- **Custom** (any OpenAI-compatible API)

Each provider's config is saved as a profile in localStorage — switching providers preserves settings.

### Capability Matrix
| Provider | Text Gen | Product Content | Image Search | Image Gen |
|----------|---------|----------------|-------------|----------|
| Z.AI SDK | ✅ | ✅ | ✅ | ❌ |
| Gemini | ✅ | ✅ | ❌* | ✅ |
| OpenAI | ✅ | ✅ | ❌* | ✅ |
| Groq | ✅ | ✅ | ❌* | ❌ |
| Others | ✅ | ✅ | ❌* | ❌ |

*Image Search uses the Z.AI SDK (works in sandbox) or Google Images (manual fallback link in production).

### Features
- **Product Content Generator**: AI generates product title, description, highlights, composition, usage instructions
- **Product Image Search**: Searches trusted pharmacy sources for real product packaging photos (Z.AI SDK in sandbox, Google Images fallback in production)
- **AI Marketing**: Generate + broadcast marketing emails
- **AI Review Moderation**: Auto-approve or flag reviews

---

## App Notifications

- **Automatic notifications**: Order placed, confirmed, packed, out for delivery, delivered
- **Notification templates**: Editable in Admin → Templates
- **App Notification Center**: Admin can broadcast + schedule notifications
- **Customer settings**: Customers can enable/disable notification types
- **PWA**: Service worker + push subscription via VAPID keys

---

## Email System

- **Customer templates**: Order confirmation, OTP, shipping, delivery, password reset
- **Admin templates**: New order, low stock, prescription uploaded
- **Template management**: Admin → Templates (edit subject + body)
- **Sending**: Nodemailer with SMTP (Gmail, Resend, or custom SMTP)

---

## Admin Panel Modules

| Module | Description |
|--------|-------------|
| Dashboard | Revenue/profit analytics, AI insights, alerts |
| Products | CRUD, gallery, bulk operations, CSV import/export |
| Brands | CRUD, logos, featured brands |
| Categories | CRUD, hierarchy, images |
| Orders | Full lifecycle, invoice PDF, status timeline |
| Prescriptions | Upload, verify, convert to order |
| Manual Requests | Source unavailable medicines |
| Customers | Profiles, order history, loyalty |
| Reviews | Moderation, AI-assisted |
| App Notifications | Templates, broadcast, analytics |
| Vouchers | Create, track usage |
| Deals | Today's deals management |
| Offers | Banners, promotional content |
| Campaigns | Marketing campaigns |
| AI Marketing | Email generation + broadcast |
| Newsletter | Subscriber management |
| Settings | Store, SMTP, SEO, storage, AI, hero, auth |
| Error Logs | Client-side error capture |
| Admins | User management, roles, permissions |

---

## Environment Setup

### Required Environment Variables

```bash
# Database (Neon PostgreSQL)
DATABASE_URL="postgresql://user:pass@ep-xxx.neon.tech/db?sslmode=require&channel_binding=require"
DIRECT_URL="postgresql://user:pass@ep-xxx.neon.tech/db?sslmode=require"

# Auth (generate: openssl rand -hex 32)
AUTH_SECRET="your-32-byte-hex-secret"

# Cookie secure flag (false for localhost, true for production)
COOKIE_SECURE="false"

# Admin URL
ADMIN_URL="https://yourdomain.com/admin"

# AI Provider (optional — Z.AI SDK works by default in sandbox)
# Z_AI_BASE_URL="https://internal-api.z.ai/v1"
# Z_AI_API_KEY="your-key"
# Z_AI_TOKEN="your-token"

# OR set an OpenAI-compatible provider:
# OPENAI_API_KEY="your-key"
# OPENAI_BASE_URL="https://generativelanguage.googleapis.com/v1beta/openai"
# OPENAI_MODEL="gemini-2.0-flash"

# Web Push (VAPID) — generate: bun run scripts/gen-vapid.mjs
VAPID_PUBLIC_KEY="your-public-key"
VAPID_PRIVATE_KEY="your-private-key"
VAPID_SUBJECT="mailto:admin@yourdomain.com"

# SMTP (email)
# Configure via Admin → Settings → SMTP (stored in DB)
```

### Development Setup

```bash
# 1. Clone the repository
git clone https://github.com/Divyam-Varshney/PMS1.git
cd PMS1

# 2. Install dependencies
bun install

# 3. Set up environment variables
cp .env.example .env
# Edit .env with your Neon DATABASE_URL and AUTH_SECRET

# 4. Push database schema
bun run db:push

# 5. (Optional) Seed sample data
bun run db:seed

# 6. Start dev server
bun run dev
# → http://localhost:3000

# Default admin login:
# Email: admin@pradeepmedical.com
# Password: admin123
```

### Production Setup (Vercel)

1. Push to GitHub
2. Import project in Vercel
3. Set environment variables in Vercel dashboard:
   - `DATABASE_URL` (Neon pooler URL)
   - `DIRECT_URL` (Neon direct URL)
   - `AUTH_SECRET` (32-byte hex)
   - `COOKIE_SECURE` = `true`
   - `ADMIN_URL` = `https://yourdomain.com/admin`
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
   - Optional: `Z_AI_*` or `OPENAI_*` for AI features
4. Deploy

---

## Deployment

The app is deployed on Vercel:
- **URL**: https://pms-1-nine.vercel.app
- **Customer site**: `/`
- **Admin panel**: `/admin`
- **Bundler**: Webpack (for memory stability in sandbox)
- **Output**: Standalone
- **Region**: hkg1 (Hong Kong)

---

## Troubleshooting

### Database Connection Failure
- Verify `DATABASE_URL` starts with `postgresql://` (not `file:`)
- Check Neon is not in sleep mode (Neon free tier auto-suspends)
- Verify `sslmode=require` is in the connection string
- Run `bun run db:push` to verify schema sync

### Storage Failure
- Check Admin → Settings → Storage for provider config
- R2 credentials may expire — switch to "local" provider for dev
- Verify bucket public access is enabled

### AI Provider Failure
- Check Admin → Settings → AI for provider config
- Verify API key is valid (use "Test Connection" button)
- Image Search requires Z.AI SDK (sandbox) or Google Images (manual)
- Gemini/Groq/OpenAI don't have native web image search

### Image Search Failure
- In sandbox: Z.AI SDK should work automatically
- In production: set `Z_AI_*` env vars OR use Google Images fallback link
- Check the AI capability matrix in Settings → AI

### Email Failure
- Configure SMTP in Admin → Settings → SMTP
- For Gmail: use App Password (not regular password)
- For Resend: set senderEmail to a verified domain

### Build Failure
- Run `bun run lint` to check for errors
- TypeScript errors are ignored at build (`ignoreBuildErrors: true`)
- Use `--webpack` flag (not `--turbo`) for sandbox memory stability

---

## Maintenance

### Regular Tasks
- Monitor error logs (Admin → Error Logs)
- Check low-stock products (Dashboard → Inventory Alerts)
- Review pending prescriptions + manual requests
- Backup database (Neon dashboard → Branch → Backup)

### Security
- Change default admin password after first login
- Set `AUTH_SECRET` in production
- Set `COOKIE_SECURE=true` in production
- Review admin permissions regularly
- Keep dependencies updated (`bun update`)

### Performance
- Catalog APIs are cached (60s TTL via `okCached`)
- Dashboard analytics cached (60s)
- Settings cached in-process (5s)
- Auth identity cached (30s)
- Product images lazy-loaded with branded placeholder fallback

---

## License

Proprietary — Pradeep Medical Store. All rights reserved.
