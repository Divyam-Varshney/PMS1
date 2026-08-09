// ============================================================================
// File: src/app/api/admin/products/[id]/restore/route.ts
// Purpose: Restore a trashed product back to active status.
//          Only products with status "trashed" can be restored.
// ============================================================================

import { db } from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, notFound } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Ctx) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const product = await db.product.findUnique({
    where: { id },
    select: { status: true, visibility: true },
  });

  if (!product) return notFound("Product not found");

  if (product.status !== "trashed") {
    return err(`Product is not trashed (current status: ${product.status}). Only trashed products can be restored.`, 400);
  }

  // Restore to active + public
  await db.product.update({
    where: { id },
    data: { status: "active", visibility: "public" },
  });

  return ok({ restored: true, id });
}
