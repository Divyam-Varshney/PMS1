// ============================================================================
// File: src/app/api/admin/health-bundles/route.ts
// Purpose: Admin CRUD for Health Bundles — curated combo packs shown on the
//          customer homepage. GET lists all bundles, POST creates a new one.
// ============================================================================

import { db } from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

// GET — list all health bundles (ordered by displayOrder)
export async function GET() {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const bundles = await db.healthBundle.findMany({
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
  });

  // Enrich with product count (parse productIds JSON)
  const enriched = bundles.map((b) => {
    let productCount = 0;
    try {
      const ids = JSON.parse(b.productIds);
      productCount = Array.isArray(ids) ? ids.length : 0;
    } catch { /* ignore */ }
    return { ...b, productCount };
  });

  return ok({ items: enriched, total: enriched.length });
}

// POST — create a new health bundle
export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const body = await parseBody<{
    title?: string;
    description?: string;
    emoji?: string;
    gradient?: string;
    accentColor?: string;
    productIds?: string[];
    discountPct?: number;
    displayOrder?: number;
    isActive?: boolean;
  }>(req);

  if (!body?.title?.trim()) {
    return err("Title is required", 400);
  }

  if (!body.productIds || !Array.isArray(body.productIds) || body.productIds.length < 2) {
    return err("At least 2 product IDs are required", 400);
  }

  // Validate that all product IDs exist
  const products = await db.product.findMany({
    where: { id: { in: body.productIds } },
    select: { id: true },
  });
  if (products.length !== body.productIds.length) {
    return err(`Some products not found (${products.length}/${body.productIds.length} valid)`, 400);
  }

  try {
    const bundle = await db.healthBundle.create({
      data: {
        title: body.title.trim(),
        description: body.description?.trim() || null,
        emoji: body.emoji || "📦",
        gradient: body.gradient || "from-emerald-50 to-teal-100",
        accentColor: body.accentColor || "text-emerald-700",
        productIds: JSON.stringify(body.productIds),
        discountPct: body.discountPct || 0,
        displayOrder: body.displayOrder ?? 0,
        isActive: body.isActive ?? true,
      },
    });
    return ok(bundle, 201);
  } catch (e: any) {
    console.error("[admin/health-bundles] create error:", e?.message);
    return err("Failed to create health bundle: " + (e?.message || "unknown error"), 500);
  }
}
