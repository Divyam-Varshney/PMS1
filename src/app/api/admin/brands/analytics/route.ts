// ============================================================================
// File: src/app/api/admin/brands/analytics/route.ts
// Purpose: Brand-level analytics summary for the Analytics tab in the
//          redesigned brand management view (Phase 44.8).
//
//  Returns:
//    {
//      totals: { total, active, archived, featured, empty },
//      bestSellingByQty: BrandStat[],     // top 5 by qty sold
//      topRevenue: BrandStat[],           // top 5 by revenue
//      topProfit: BrandStat[],            // top 5 by profit
//      recentlyAdded: BrandSummary[],     // last 5 created
//      recentlyUpdated: BrandSummary[],   // last 5 updated
//      emptyBrands: BrandSummary[]        // brands with 0 products
//    }
//
//  This is a single round-trip query that the UI uses to render the
//  analytics tab without making 5 separate API calls.
// ============================================================================

import { db } from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { ok, unauthorized } from "@/lib/api";

export const dynamic = "force-dynamic";

interface BrandStat {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  status: string;
  productCount: number;
  qtySold: number;
  revenue: number;
  profit: number;
}

interface BrandSummary {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  status: string;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export async function GET(_req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  // ---- Totals ----
  const [total, active, archived, featured, emptyBrandsCount] = await Promise.all([
    db.brand.count(),
    db.brand.count({ where: { status: "active" } }),
    db.brand.count({ where: { status: "archived" } }),
    db.brand.count({ where: { isFeaturedOnHomepage: true } }),
    db.brand.count({ where: { products: { none: {} } } }),
  ]);

  // ---- All brands with product count + revenue + profit + qty ----
  const brands = await db.brand.findMany({
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      logo: true,
      status: true,
      visibility: true,
      isFeaturedOnHomepage: true,
      displayOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const brandIds = brands.map((b) => b.id);
  const brandById = new Map(brands.map((b) => [b.id, b]));

  // Product counts per brand
  const productCounts = await db.product.groupBy({
    by: ["brandId"],
    where: { brandId: { in: brandIds } },
    _count: { _all: true },
  });
  const productCountMap = new Map<string, number>();
  for (const p of productCounts) {
    if (p.brandId) productCountMap.set(p.brandId, p._count._all);
  }

  // All products for these brands (for revenue + profit calc)
  const products = await db.product.findMany({
    where: { brandId: { in: brandIds } },
    select: { id: true, brandId: true, sellingPrice: true, costPrice: true },
  });
  const productBrandMap = new Map<string, string>();
  for (const p of products) productBrandMap.set(p.id, p.brandId!);

  // Order item aggregates per product — filter by productId IN (these brands'
  // products) so we don't scan the entire OrderItem table.
  const pageProductIds = products.map((p) => p.id);
  const orderItemAgg = pageProductIds.length
    ? await db.orderItem.groupBy({
        by: ["productId"],
        where: { productId: { in: pageProductIds } },
        _sum: { lineTotal: true, qty: true },
      })
    : [];

  const revenueMap = new Map<string, number>();
  const qtyMap = new Map<string, number>();
  for (const r of orderItemAgg) {
    const bid = productBrandMap.get(r.productId ?? "");
    if (!bid) continue;
    revenueMap.set(bid, (revenueMap.get(bid) ?? 0) + Number(r._sum.lineTotal ?? 0));
    qtyMap.set(bid, (qtyMap.get(bid) ?? 0) + Number(r._sum.qty ?? 0));
  }

  // Profit per brand — sum((sellingPrice - costPrice) * qty) across sold products
  const profitMap = new Map<string, number>();
  for (const p of products) {
    const agg = orderItemAgg.find((r) => r.productId === p.id);
    const qty = Number(agg?._sum.qty ?? 0);
    if (qty === 0) continue;
    const margin = Number(p.sellingPrice ?? 0) - Number(p.costPrice ?? 0);
    const bid = p.brandId!;
    profitMap.set(bid, (profitMap.get(bid) ?? 0) + margin * qty);
  }

  // Build enriched brand list
  const enriched: BrandStat[] = brands.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logo: b.logo,
    status: b.status,
    productCount: productCountMap.get(b.id) ?? 0,
    qtySold: qtyMap.get(b.id) ?? 0,
    revenue: revenueMap.get(b.id) ?? 0,
    profit: profitMap.get(b.id) ?? 0,
  }));

  // ---- Top 5 by qty sold (only brands with qtySold > 0) ----
  const bestSellingByQty = [...enriched]
    .filter((b) => b.qtySold > 0)
    .sort((a, b) => b.qtySold - a.qtySold)
    .slice(0, 5);

  // ---- Top 5 by revenue ----
  const topRevenue = [...enriched]
    .filter((b) => b.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // ---- Top 5 by profit ----
  const topProfit = [...enriched]
    .filter((b) => b.profit > 0)
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 5);

  // ---- Recently added (5) ----
  const recentlyAdded: BrandSummary[] = [...brands]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5)
    .map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      logo: b.logo,
      status: b.status,
      productCount: productCountMap.get(b.id) ?? 0,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));

  // ---- Recently updated (5) ----
  const recentlyUpdated: BrandSummary[] = [...brands]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5)
    .map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      logo: b.logo,
      status: b.status,
      productCount: productCountMap.get(b.id) ?? 0,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));

  // ---- Empty brands (no products) ----
  const emptyBrands: BrandSummary[] = brands
    .filter((b) => (productCountMap.get(b.id) ?? 0) === 0)
    .map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      logo: b.logo,
      status: b.status,
      productCount: 0,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }));

  // Silence unused warning — brandById lookup may be useful for future
  // augmentation without re-querying the DB.
  void brandById;

  return ok({
    totals: {
      total,
      active,
      archived,
      featured,
      empty: emptyBrandsCount,
    },
    bestSellingByQty,
    topRevenue,
    topProfit,
    recentlyAdded,
    recentlyUpdated,
    emptyBrands,
  });
}
