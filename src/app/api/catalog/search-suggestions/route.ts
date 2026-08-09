// ============================================================================
// File: src/app/api/catalog/search-suggestions/route.ts
// Purpose: Smart Search autocomplete endpoint. Returns grouped suggestions
//          (products, brands, categories) for a given query string. Used by
//          the customer search dialog to show rich, type-ahead results.
//
//          Performance: each section is limited (5 products, 3 brands,
//          3 categories) and uses insensitive contains for case-insensitive
//          matching. All 3 queries run in parallel via Promise.all.
// ============================================================================

import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

interface SuggestionRequest {
  q?: string;
  limit?: number;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  const productLimit = Math.min(8, Math.max(1, parseInt(url.searchParams.get("productLimit") || "5", 10)));
  const brandLimit = Math.min(5, Math.max(1, parseInt(url.searchParams.get("brandLimit") || "3", 10)));
  const categoryLimit = Math.min(5, Math.max(1, parseInt(url.searchParams.get("categoryLimit") || "3", 10)));

  // Empty query → return popular/trending suggestions instead of empty result
  if (!q || q.length < 1) {
    const [trendingProducts, topBrands, topCategories] = await Promise.all([
      db.product.findMany({
        where: { status: "active", visibility: "public", isTrending: true },
        take: productLimit,
        orderBy: [{ displayOrder: "asc" }, { reviewCount: "desc" }],
        select: {
          id: true, name: true, slug: true,
          sellingPrice: true, mrp: true, primaryImage: true,
          composition: true, prescriptionRequired: true,
          brand: { select: { name: true } },
        },
      }),
      db.brand.findMany({
        where: { status: "active", visibility: "public" },
        take: brandLimit,
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, logo: true },
      }),
      db.category.findMany({
        where: { status: "active", visibility: "public" },
        take: categoryLimit,
        orderBy: { name: "asc" },
        select: { id: true, name: true, slug: true, image: true },
      }),
    ]);

    return ok({
      query: "",
      products: trendingProducts,
      brands: topBrands,
      categories: topCategories,
      isTrending: true, // signals to frontend that these are popular, not query-matched
    });
  }

  // Build the product where clause (case-insensitive, multi-field)
  const productWhere: Prisma.ProductWhereInput = {
    status: "active",
    visibility: "public",
    OR: [
      { name: { contains: q, mode: "insensitive" } },
      { shortDescription: { contains: q, mode: "insensitive" } },
      { composition: { contains: q, mode: "insensitive" } },
      { genericName: { contains: q, mode: "insensitive" } },
      { manufacturer: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
      { brand: { name: { contains: q, mode: "insensitive" } } },
      { category: { name: { contains: q, mode: "insensitive" } } },
    ],
  };

  const brandWhere: Prisma.BrandWhereInput = {
    status: "active",
    visibility: "public",
    OR: [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ],
  };

  const categoryWhere: Prisma.CategoryWhereInput = {
    status: "active",
    visibility: "public",
    OR: [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ],
  };

  // Run all 3 queries in parallel for speed
  const [products, brands, categories] = await Promise.all([
    db.product.findMany({
      where: productWhere,
      take: productLimit,
      orderBy: [{ isBestSeller: "desc" }, { reviewCount: "desc" }, { displayOrder: "asc" }],
      select: {
        id: true, name: true, slug: true,
        sellingPrice: true, mrp: true, primaryImage: true,
        composition: true, prescriptionRequired: true,
        isBestSeller: true, isTrending: true,
        brand: { select: { name: true } },
      },
    }),
    db.brand.findMany({
      where: brandWhere,
      take: brandLimit,
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true, logo: true },
    }),
    db.category.findMany({
      where: categoryWhere,
      take: categoryLimit,
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true, image: true },
    }),
  ]);

  return ok({
    query: q,
    products,
    brands,
    categories,
    isTrending: false,
  });
}
