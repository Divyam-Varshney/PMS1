// ============================================================================
// File: src/app/api/customer/orders/export/route.ts
// Purpose: Export the current customer's order history as a CSV file.
//          Columns: Order #, Date, Status, Payment, Items, Total, Delivery,
//                    Voucher, Loyalty, Product Discount, Source.
// Role: Downloadable from the Orders view → "Export CSV" button.
// ============================================================================

import { db } from "@/lib/db";
import { unauthorized } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return "";
  const s = String(val);
  // Escape double quotes and wrap in quotes if contains comma, quote, or newline
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET() {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized("Please login");

  const orders = await db.order.findMany({
    where: { customerId: customer.id },
    orderBy: { createdAt: "desc" },
    select: {
      orderNumber: true,
      createdAt: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      grandTotal: true,
      deliveryCharge: true,
      voucherCode: true,
      voucherDiscount: true,
      loyaltyDiscount: true,
      productDiscount: true,
      itemsTotal: true,
      source: true,
      _count: { select: { items: true } },
    },
  });

  const headers = [
    "Order Number",
    "Date",
    "Status",
    "Payment Method",
    "Payment Status",
    "Items Count",
    "Items Total",
    "Product Discount",
    "Voucher Code",
    "Voucher Discount",
    "Loyalty Discount",
    "Delivery Charge",
    "Grand Total",
    "Source",
  ];

  const rows = orders.map((o) => [
    o.orderNumber,
    new Date(o.createdAt).toLocaleString("en-IN"),
    o.status,
    o.paymentMethod,
    o.paymentStatus,
    o._count.items,
    Number(o.itemsTotal).toFixed(2),
    Number(o.productDiscount).toFixed(2),
    o.voucherCode ?? "",
    Number(o.voucherDiscount).toFixed(2),
    Number(o.loyaltyDiscount).toFixed(2),
    Number(o.deliveryCharge).toFixed(2),
    Number(o.grandTotal).toFixed(2),
    o.source,
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map(csvEscape).join(","))
    .join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
