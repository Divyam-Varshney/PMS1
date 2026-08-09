// ============================================================================
// File: src/app/api/health-bundles/route.ts
// Purpose: Public endpoint — returns active health bundles with full product
//          details for the customer homepage Health Bundles section.
//          Caching: 5 min s-maxage (bundles change infrequently).
// ============================================================================

import { db } from "@/lib/db";
import { okCached } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const bundles = await db.healthBundle.findMany({
    where: { isActive: true },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
  });

  // Fetch all unique product IDs across all bundles in one query
  const allProductIds = new Set<string>();
  const bundleProductMaps: Array<{ bundle: any; productIds: string[] }> = [];

  for (const b of bundles) {
    let ids: string[] = [];
    try {
      const parsed = JSON.parse(b.productIds);
      if (Array.isArray(parsed)) ids = parsed;
    } catch { /* ignore */ }
    ids.forEach((id) => allProductIds.add(id));
    bundleProductMaps.push({ bundle: b, productIds: ids });
  }

  // Single query to fetch all products (avoids N+1)
  const products = allProductIds.size > 0
    ? await db.product.findMany({
        where: {
          id: { in: Array.from(allProductIds) },
          status: "active",
          visibility: "public",
        },
        select: {
          id: true, name: true, slug: true,
          sellingPrice: true, mrp: true, primaryImage: true,
          stock: true, prescriptionRequired: true,
          baseDiscountPct: true,
          brand: { select: { name: true } },
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { imagePath: true, isPrimary: true },
          },
        },
      })
    : [];

  const productMap = new Map(products.map((p) => [p.id, p]));

  // Build response: each bundle with its resolved products
  const result = bundleProductMaps.map(({ bundle, productIds }) => {
    const bundleProducts = productIds
      .map((id) => productMap.get(id))
      .filter(Boolean) as typeof products;

    const combinedPrice = bundleProducts.reduce((s, p) => s + Number(p.sellingPrice || 0), 0);
    const combinedMrp = bundleProducts.reduce((s, p) => s + Number(p.mrp || 0), 0);
    const savings = Math.max(0, combinedMrp - combinedPrice);
    const savingsPct = combinedMrp > 0 ? Math.round((savings / combinedMrp) * 100) : 0;

    return {
      id: bundle.id,
      title: bundle.title,
      description: bundle.description,
      emoji: bundle.emoji,
      gradient: bundle.gradient,
      accentColor: bundle.accentColor,
      discountPct: Number(bundle.discountPct),
      products: bundleProducts,
      combinedPrice,
      combinedMrp,
      savings,
      savingsPct,
      itemCount: bundleProducts.length,
    };
  }).filter((b) => b.products.length >= 2); // only show bundles with 2+ valid products

  return okCached({ items: result, total: result.length }, { sMaxage: 300, swr: 600 });
}
