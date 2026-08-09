// ============================================================================
// File: src/app/api/catalog/products/[slug]/relationships/route.ts
// Purpose: PUBLIC endpoint — returns admin-defined product relationships
//          (alternatives, complementary, frequently bought together, etc.)
//          for a product. Used by the product detail page and the AI assistant.
// ============================================================================

import { db } from "@/lib/db";
import { okCached } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  // Find product by slug or ID
  const product = await db.product.findUnique({
    where: { slug },
    select: { id: true },
  }) || await db.product.findUnique({
    where: { id: slug },
    select: { id: true },
  });

  if (!product) return ok({ relationships: [] });

  const relationships = await db.productRelationship.findMany({
    where: { fromProductId: product.id, isActive: true },
    orderBy: [{ type: "asc" }, { displayOrder: "asc" }],
    include: {
      toProduct: {
        select: {
          id: true, name: true, slug: true, shortDescription: true,
          mrp: true, sellingPrice: true, stock: true,
          prescriptionRequired: true, isBestSeller: true, isTrending: true,
          baseDiscountPct: true, avgRating: true, reviewCount: true,
          brand: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
          images: { where: { isPrimary: true }, take: 1, select: { imagePath: true } },
        },
      },
    },
  });

  // Group by type
  const grouped: Record<string, typeof relationships> = {};
  for (const rel of relationships) {
    if (!grouped[rel.type]) grouped[rel.type] = [];
    grouped[rel.type].push(rel);
  }

  return okCached({
    relationships: grouped,
    total: relationships.length,
  }, { sMaxage: 60, swr: 300 });
}
