// ============================================================================
// File: src/app/api/admin/health-bundles/[id]/route.ts
// Purpose: Admin CRUD for a single Health Bundle — GET, PUT (update), DELETE.
// ============================================================================

import { db } from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, notFound, parseBody } from "@/lib/api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// GET — single bundle with full product details
export async function GET(_req: Request, { params }: Ctx) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const bundle = await db.healthBundle.findUnique({ where: { id } });
  if (!bundle) return notFound("Health bundle not found");

  // Parse productIds and fetch full product details
  let productIds: string[] = [];
  try {
    productIds = JSON.parse(bundle.productIds);
  } catch { /* ignore */ }

  const products = productIds.length > 0
    ? await db.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true, name: true, slug: true,
          sellingPrice: true, mrp: true, primaryImage: true,
          stock: true, status: true,
          brand: { select: { name: true } },
        },
      })
    : [];

  return ok({ ...bundle, products });
}

// PUT — update a bundle
export async function PUT(req: Request, { params }: Ctx) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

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

  const existing = await db.healthBundle.findUnique({ where: { id } });
  if (!existing) return notFound("Health bundle not found");

  // Validate productIds if provided
  if (body.productIds !== undefined) {
    if (!Array.isArray(body.productIds) || body.productIds.length < 2) {
      return err("At least 2 product IDs are required", 400);
    }
    const products = await db.product.findMany({
      where: { id: { in: body.productIds } },
      select: { id: true },
    });
    if (products.length !== body.productIds.length) {
      return err(`Some products not found (${products.length}/${body.productIds.length} valid)`, 400);
    }
  }

  try {
    const updated = await db.healthBundle.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title.trim() }),
        ...(body.description !== undefined && { description: body.description?.trim() || null }),
        ...(body.emoji !== undefined && { emoji: body.emoji }),
        ...(body.gradient !== undefined && { gradient: body.gradient }),
        ...(body.accentColor !== undefined && { accentColor: body.accentColor }),
        ...(body.productIds !== undefined && { productIds: JSON.stringify(body.productIds) }),
        ...(body.discountPct !== undefined && { discountPct: body.discountPct }),
        ...(body.displayOrder !== undefined && { displayOrder: body.displayOrder }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
      },
    });
    return ok(updated);
  } catch (e: any) {
    console.error("[admin/health-bundles] update error:", e?.message);
    return err("Failed to update health bundle: " + (e?.message || "unknown error"), 500);
  }
}

// DELETE — permanently delete a bundle
export async function DELETE(_req: Request, { params }: Ctx) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const existing = await db.healthBundle.findUnique({ where: { id } });
  if (!existing) return notFound("Health bundle not found");

  await db.healthBundle.delete({ where: { id } });
  return ok({ deleted: true, id });
}
