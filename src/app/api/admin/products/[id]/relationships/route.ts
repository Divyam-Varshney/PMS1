// ============================================================================
// File: src/app/api/admin/products/[id]/relationships/route.ts
// Purpose: Admin API for managing product relationships (alternatives,
//          complementary, frequently bought together, similar, upgrade).
//          These relationships are used by the AI assistant for smart
//          recommendations.
// ============================================================================

import { db } from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, notFound, parseBody } from "@/lib/api";
import { invalidateKnowledgeCache } from "@/lib/ai-knowledge-layer";

export const dynamic = "force-dynamic";

// GET — list all relationships for a product
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const product = await db.product.findUnique({ where: { id } });
  if (!product) return notFound("Product not found");

  const relationships = await db.productRelationship.findMany({
    where: { fromProductId: id },
    orderBy: [{ type: "asc" }, { displayOrder: "asc" }],
    include: {
      toProduct: {
        select: {
          id: true, name: true, slug: true, sellingPrice: true, stock: true,
          brand: { select: { name: true } },
          images: { where: { isPrimary: true }, take: 1, select: { imagePath: true } },
        },
      },
    },
  });

  return ok({ relationships });
}

// POST — create a new relationship
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const body = await parseBody<{
    toProductId: string;
    type: string;
    note?: string;
    displayOrder?: number;
  }>(req);

  if (!body?.toProductId || !body?.type) {
    return err("toProductId and type are required", 400);
  }

  const validTypes = ["alternative", "complementary", "frequently_bought_together", "similar", "upgrade"];
  if (!validTypes.includes(body.type)) {
    return err(`Invalid type. Must be one of: ${validTypes.join(", ")}`, 400);
  }

  // Verify both products exist
  const [fromProduct, toProduct] = await Promise.all([
    db.product.findUnique({ where: { id } }),
    db.product.findUnique({ where: { id: body.toProductId } }),
  ]);
  if (!fromProduct) return notFound("Source product not found");
  if (!toProduct) return notFound("Target product not found");
  if (id === body.toProductId) return err("Cannot create a relationship to the same product", 400);

  // Check for duplicate
  const existing = await db.productRelationship.findFirst({
    where: { fromProductId: id, toProductId: body.toProductId, type: body.type },
  });
  if (existing) return err("This relationship already exists", 400);

  const relationship = await db.productRelationship.create({
    data: {
      fromProductId: id,
      toProductId: body.toProductId,
      type: body.type,
      note: body.note || null,
      displayOrder: body.displayOrder || 0,
      isActive: true,
    },
  });

  invalidateKnowledgeCache();
  return ok({ relationship });
}

// DELETE — delete a relationship by ID (passed as ?relId=xxx)
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const url = new URL(req.url);
  const relId = url.searchParams.get("relId");
  if (!relId) return err("relId query parameter is required", 400);

  await db.productRelationship.deleteMany({
    where: { id: relId, fromProductId: id },
  });

  invalidateKnowledgeCache();
  return ok({ deleted: true });
}

// PATCH — update a relationship (toggle active, update note/order)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();
  const { id } = await params;

  const body = await parseBody<{
    relId: string;
    note?: string;
    displayOrder?: number;
    isActive?: boolean;
  }>(req);

  if (!body?.relId) return err("relId is required", 400);

  const relationship = await db.productRelationship.updateMany({
    where: { id: body.relId, fromProductId: id },
    data: {
      ...(body.note !== undefined && { note: body.note }),
      ...(body.displayOrder !== undefined && { displayOrder: body.displayOrder }),
      ...(body.isActive !== undefined && { isActive: body.isActive }),
    },
  });

  invalidateKnowledgeCache();
  return ok({ updated: relationship.count });
}
