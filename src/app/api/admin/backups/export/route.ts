// ============================================================================
// File: src/app/api/admin/backups/export/route.ts
// Purpose: Export database tables as JSON for backup. Returns a downloadable
//          JSON file containing all table data (or specific tables via ?type=).
//
//          Supported export types:
//            ?type=full       — all tables (default)
//            ?type=settings   — only Setting table (site config, hero, etc.)
//            ?type=products   — products + images + brand + category
//            ?type=orders     — orders + order items + status history
//
//          The response is a JSON file with metadata (timestamp, version,
//          table counts) for traceability.
// ============================================================================

import { db } from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const url = new URL(req.url);
  const type = url.searchParams.get("type") || "full";

  const timestamp = new Date().toISOString();
  const version = "1.0";

  try {
    let data: Record<string, unknown> = {};
    let tableCount = 0;

    if (type === "settings" || type === "full") {
      data.settings = await db.setting.findMany();
      tableCount++;
    }

    if (type === "products" || type === "full") {
      const [products, productImages, brands, categories] = await Promise.all([
        db.product.findMany(),
        db.productImage.findMany(),
        db.brand.findMany(),
        db.category.findMany(),
      ]);
      data.products = products;
      data.productImages = productImages;
      data.brands = brands;
      data.categories = categories;
      tableCount += 4;
    }

    if (type === "orders" || type === "full") {
      const [orders, orderItems, orderStatusHistory] = await Promise.all([
        db.order.findMany(),
        db.orderItem.findMany(),
        db.orderStatusHistory.findMany(),
      ]);
      data.orders = orders;
      data.orderItems = orderItems;
      data.orderStatusHistory = orderStatusHistory;
      tableCount += 3;
    }

    if (type === "full") {
      // Also export customers (without password hashes), reviews, vouchers
      const [customers, reviews, vouchers, deals, campaigns, paymentMethods, deliveryZones] = await Promise.all([
        db.customer.findMany({ select: { id: true, name: true, email: true, phone: true, isEmailVerified: true, isActive: true, loyaltyPoints: true, createdAt: true, updatedAt: true } }),
        db.review.findMany(),
        db.voucher.findMany(),
        db.deal.findMany(),
        db.campaign.findMany(),
        db.paymentMethod.findMany(),
        db.deliveryZone.findMany(),
      ]);
      data.customers = customers;
      data.reviews = reviews;
      data.vouchers = vouchers;
      data.deals = deals;
      data.campaigns = campaigns;
      data.paymentMethods = paymentMethods;
      data.deliveryZones = deliveryZones;
      tableCount += 7;
    }

    const backup = {
      metadata: {
        type,
        version,
        timestamp,
        exportedBy: admin.email,
        tableCount,
        totalRecords: Object.values(data).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0),
      },
      data,
    };

    // Return as downloadable JSON file
    const filename = `pms-backup-${type}-${timestamp.replace(/[:.]/g, "-")}.json`;
    return new Response(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (e: any) {
    console.error("[admin/backups/export] error:", e?.message);
    return err("Backup export failed: " + (e?.message || "unknown error"), 500);
  }
}
