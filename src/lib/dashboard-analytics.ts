// ============================================================================
// File: src/lib/dashboard-analytics.ts
// Purpose: Shared dashboard analytics computation. Used by BOTH the analytics
//          API route (`/api/admin/dashboard/analytics`) AND the export API
//          route (`/api/admin/dashboard/export`) so the two endpoints always
//          return identical numbers — no drift, no double-maintenance.
//
//          Exposes a single high-level function `computeDashboardAnalytics`
//          that takes a range token (+ optional custom from/to) and returns
//          the full BI payload (KPIs, growth %, timeseries, distributions,
//          recent activity, inventory/customer/rx/mr/delivery summaries).
//
//  Range tokens (same as the API query param):
//    today | yesterday | 7d | 14d | 30d | this_month | last_month |
//    3m | 6m | this_year | custom
//
//  For `custom`, the caller must pass `fromStr` and `toStr` as YYYY-MM-DD.
// ============================================================================

import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";

// ---------------------------------------------------------------------------
// Types — exported so the export route can use them without redefining.
// ---------------------------------------------------------------------------
export interface GrowthMetric {
  current: number;
  previous: number;
  changePct: number;
}

export interface DashboardRange {
  from: string; // ISO
  to: string;   // ISO
  label: string;
  days: number;
}

export interface DashboardKpis {
  revenue: { current: number; previous: number };
  profit: { current: number; previous: number };
  orders: { current: number; previous: number };
  customers: { current: number; previous: number };
}

export interface DashboardGrowth {
  revenue: GrowthMetric;
  profit: GrowthMetric;
  orders: GrowthMetric;
  customers: GrowthMetric;
}

export interface TimeseriesPoint {
  date: string;
  label: string;
  revenue: number;
  profit: number;
  orders: number;
}

export interface StatusBreakdownItem {
  status: string;
  count: number;
  percentage: number;
}

export interface TopProductItem {
  id: string;
  name: string;
  qty: number;
  revenue: number;
  profit: number;
}

export interface TopEntityItem {
  id: string;
  name: string;
  revenue: number;
}

export interface PaymentMethodItem {
  method: string;
  count: number;
  percentage: number;
}

export interface RecentOrderItem {
  id: string;
  orderNumber: string;
  customerName: string;
  grandTotal: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
}

export interface RecentCustomerItem {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface LowStockItem {
  id: string;
  name: string;
  stock: number;
  threshold: number;
  price: number;
}

export interface DashboardAnalytics {
  range: DashboardRange;
  kpis: DashboardKpis;
  growth: DashboardGrowth;
  timeseries: TimeseriesPoint[];
  ordersByStatus: StatusBreakdownItem[];
  topProducts: TopProductItem[];
  topBrands: TopEntityItem[];
  topCategories: TopEntityItem[];
  paymentMethods: PaymentMethodItem[];
  recentOrders: RecentOrderItem[];
  recentCustomers: RecentCustomerItem[];
  lowStockProducts: LowStockItem[];
  inventory: { total: number; active: number; outOfStock: number; lowStock: number };
  customers: { total: number; active: number };
  prescriptions: { pending: number; approved: number; rejected: number; completed: number };
  manualRequests: { pending: number; completed: number; unavailable: number };
  delivery: { deliveredToday: number; failedDeliveries: number; successRate: number };
}

// ---------------------------------------------------------------------------
// Range resolver — converts a `range` token (and optional from/to) into a
// { from, to, label, days } tuple. `from` is inclusive start-of-day, `to` is
// exclusive end-of-day (i.e. start of tomorrow) so SQL `>=` and `<` work.
// ---------------------------------------------------------------------------
export function resolveRange(
  range: string | undefined,
  fromStr: string | undefined,
  toStr: string | undefined
): { from: Date; to: Date; label: string; days: number } {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  // Helper: start of "N days ago" (inclusive)
  const daysAgo = (n: number) => {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() - n);
    return d;
  };

  const fmt = (d: Date) =>
    d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  switch (range) {
    case "today":
      return { from: startOfToday, to: now, label: "Today", days: 1 };
    case "yesterday": {
      const start = daysAgo(1);
      const end = new Date(startOfToday);
      return { from: start, to: end, label: "Yesterday", days: 1 };
    }
    case "7d":
      return { from: daysAgo(6), to: now, label: "Last 7 Days", days: 7 };
    case "14d":
      return { from: daysAgo(13), to: now, label: "Last 14 Days", days: 14 };
    case "30d":
      return { from: daysAgo(29), to: now, label: "Last 30 Days", days: 30 };
    case "this_month": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: start, to: now, label: "This Month", days: Math.max(1, Math.ceil((now.getTime() - start.getTime()) / 86400000)) };
    }
    case "last_month": {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: start, to: end, label: "Last Month", days: Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000)) };
    }
    case "3m":
      return { from: daysAgo(89), to: now, label: "Last 3 Months", days: 90 };
    case "6m":
      return { from: daysAgo(179), to: now, label: "Last 6 Months", days: 180 };
    case "this_year": {
      const start = new Date(now.getFullYear(), 0, 1);
      return { from: start, to: now, label: "This Year", days: Math.max(1, Math.ceil((now.getTime() - start.getTime()) / 86400000)) };
    }
    case "custom": {
      // Parse YYYY-MM-DD strings. Defensive — fall back to today on bad input.
      const parse = (s?: string, fallback: Date = startOfToday) => {
        if (!s) return fallback;
        const [y, m, d] = s.split("-").map((x) => parseInt(x, 10));
        if (!y || !m || !d) return fallback;
        return new Date(y, m - 1, d);
      };
      const from = parse(fromStr, startOfToday);
      const toRaw = parse(toStr, now);
      // `to` is end-of-day (inclusive) — convert to exclusive start-of-next-day.
      const to = new Date(toRaw);
      to.setDate(to.getDate() + 1);
      to.setHours(0, 0, 0, 0);
      const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000));
      return { from, to, label: `${fmt(from)} – ${fmt(toRaw)}`, days };
    }
    default:
      return { from: startOfToday, to: now, label: "Today", days: 1 };
  }
}

// ---------------------------------------------------------------------------
// Compute the previous-period window (same length as the selected period,
// immediately before it). Used for growth % comparisons.
// ---------------------------------------------------------------------------
function previousPeriod(from: Date, to: Date): { from: Date; to: Date } {
  const span = to.getTime() - from.getTime();
  const prevTo = new Date(from);
  const prevFrom = new Date(prevTo.getTime() - span);
  return { from: prevFrom, to: prevTo };
}

// ---------------------------------------------------------------------------
// Helper: build a per-day time series between `from` and `to`. Each bucket
// holds revenue, profit, and order count. We use a single SQL GROUP BY for
// speed instead of N queries.
// ---------------------------------------------------------------------------
async function buildTimeSeries(from: Date, to: Date): Promise<TimeseriesPoint[]> {
  type Row = { day: string; revenue: Prisma.Decimal; cost: Prisma.Decimal; orders: bigint };
  const rows = await db.$queryRaw<Row[]>`
    SELECT
      TO_CHAR(DATE_TRUNC('day', o."createdAt"), 'YYYY-MM-DD') AS day,
      COALESCE(SUM(o."grandTotal"), 0)::numeric AS revenue,
      COALESCE(SUM(
        (SELECT COALESCE(SUM(oi."qty" * COALESCE(p."costPrice", 0)), 0)
         FROM "OrderItem" oi
         LEFT JOIN "Product" p ON oi."productId" = p.id
         WHERE oi."orderId" = o.id)
      ), 0)::numeric AS cost,
      COUNT(*)::bigint AS orders
    FROM "Order" o
    WHERE o."paymentStatus" = 'paid'
      AND o."status" NOT IN ('cancelled', 'returned')
      AND o."createdAt" >= ${from}
      AND o."createdAt" < ${to}
    GROUP BY day
    ORDER BY day ASC
  `;

  // Build a dense date map (fill in zero-days so the chart has no gaps).
  const map = new Map<string, { revenue: number; profit: number; orders: number }>();
  for (const r of rows) {
    const rev = Number(r.revenue ?? 0);
    map.set(r.day, {
      revenue: rev,
      profit: rev - Number(r.cost ?? 0),
      orders: Number(r.orders ?? 0),
    });
  }
  const out: TimeseriesPoint[] = [];
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  // If `to` is exactly midnight, it's an exclusive end (custom range). Use the
  // previous day as the last visible bucket so the chart doesn't show an
  // extra empty trailing bar.
  const end = new Date(to);
  if (end.getHours() === 0 && end.getMinutes() === 0 && end.getSeconds() === 0 && end.getMilliseconds() === 0) {
    end.setDate(end.getDate() - 1);
  }
  end.setHours(0, 0, 0, 0);
  let i = 0;
  while (cursor <= end && i < 400) {
    const key = cursor.toISOString().slice(0, 10);
    const v = map.get(key);
    out.push({
      date: key,
      label: cursor.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      revenue: v?.revenue ?? 0,
      profit: v?.profit ?? 0,
      orders: v?.orders ?? 0,
    });
    cursor.setDate(cursor.getDate() + 1);
    i++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Compute KPIs (revenue / profit / orders / new customers) for a period.
// Returns the four raw numbers — caller derives growth % from current+prev.
// ---------------------------------------------------------------------------
async function computeKpis(from: Date, to: Date) {
  const [revRow, orderCount, newCustomers] = await Promise.all([
    db.$queryRaw<{ revenue: Prisma.Decimal; cost: Prisma.Decimal; discount: Prisma.Decimal }[]>`
      SELECT
        COALESCE(SUM(o."grandTotal"), 0)::numeric AS revenue,
        COALESCE(SUM(
          (SELECT COALESCE(SUM(oi."qty" * COALESCE(p."costPrice", 0)), 0)
           FROM "OrderItem" oi
           LEFT JOIN "Product" p ON oi."productId" = p.id
           WHERE oi."orderId" = o.id)
        ), 0)::numeric AS cost,
        COALESCE(SUM(o."voucherDiscount"), 0)::numeric AS discount
      FROM "Order" o
      WHERE o."paymentStatus" = 'paid'
        AND o."status" NOT IN ('cancelled', 'returned')
        AND o."createdAt" >= ${from}
        AND o."createdAt" < ${to}
    `,
    db.order.count({
      where: {
        paymentStatus: "paid",
        status: { notIn: ["cancelled", "returned"] },
        createdAt: { gte: from, lt: to },
      },
    }),
    db.customer.count({ where: { createdAt: { gte: from, lt: to } } }),
  ]);

  const revenue = Number(revRow[0]?.revenue ?? 0);
  const cost = Number(revRow[0]?.cost ?? 0);
  const discount = Number(revRow[0]?.discount ?? 0);
  const grossProfit = revenue - cost;
  const netProfit = grossProfit - discount;

  return {
    revenue,
    profit: netProfit,
    orders: orderCount,
    customers: newCustomers,
  };
}

// ---------------------------------------------------------------------------
// Growth % — symmetric: +X when current > previous, -X when lower.
// Guards divide-by-zero: if previous is 0 and current > 0, return +100.
// ---------------------------------------------------------------------------
function changePct(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

// ---------------------------------------------------------------------------
// MAIN — compute the full dashboard analytics payload for a range.
// ---------------------------------------------------------------------------
export async function computeDashboardAnalytics(
  range: string,
  fromStr?: string,
  toStr?: string
): Promise<DashboardAnalytics> {
  const { from, to, label, days } = resolveRange(range, fromStr, toStr);
  const prev = previousPeriod(from, to);

  // ────────────────────────────────────────────────────────────────────────
  // Parallel queries — current period KPIs, previous period KPIs, time
  // series, order status distribution, top products / brands / categories,
  // payment methods, plus non-period-scoped summaries.
  // ────────────────────────────────────────────────────────────────────────
  const [
    curKpis,
    prevKpis,
    timeseries,
    ordersByStatus,
    topProductsByQty,
    topBrands,
    topCategories,
    paymentMethods,
    lowStockProducts,
    recentOrdersRaw,
    recentCustomersRaw,
    inventorySummary,
    customerSummary,
    rxCounts,
    mrCounts,
    deliveryCounts,
  ] = await Promise.all([
    computeKpis(from, to),
    computeKpis(prev.from, prev.to),
    buildTimeSeries(from, to),
    db.order.groupBy({
      by: ["status"],
      _count: { _all: true },
      where: { createdAt: { gte: from, lt: to } },
    }),
    db.orderItem.groupBy({
      by: ["productId"],
      _sum: { qty: true },
      orderBy: { _sum: { qty: "desc" } },
      take: 5,
      where: {
        product: { isNot: null },
        order: { paymentStatus: "paid", createdAt: { gte: from, lt: to } },
      },
    }),
    db.$queryRaw<{ brandId: string; brandName: string; total: Prisma.Decimal }[]>`
      SELECT b.id AS "brandId", b.name AS "brandName",
             SUM(oi."qty" * oi."sellingPrice")::numeric AS total
      FROM "OrderItem" oi
      JOIN "Product" p ON oi."productId" = p.id
      JOIN "Brand" b ON p."brandId" = b.id
      JOIN "Order" o ON oi."orderId" = o.id
      WHERE o."paymentStatus" = 'paid' AND o."status" NOT IN ('cancelled','returned')
        AND o."createdAt" >= ${from} AND o."createdAt" < ${to}
      GROUP BY b.id, b.name ORDER BY total DESC LIMIT 5
    `,
    db.$queryRaw<{ categoryId: string; categoryName: string; total: Prisma.Decimal }[]>`
      SELECT c.id AS "categoryId", c.name AS "categoryName",
             SUM(oi."qty" * oi."sellingPrice")::numeric AS total
      FROM "OrderItem" oi
      JOIN "Product" p ON oi."productId" = p.id
      JOIN "Category" c ON p."categoryId" = c.id
      JOIN "Order" o ON oi."orderId" = o.id
      WHERE o."paymentStatus" = 'paid' AND o."status" NOT IN ('cancelled','returned')
        AND o."createdAt" >= ${from} AND o."createdAt" < ${to}
      GROUP BY c.id, c.name ORDER BY total DESC LIMIT 5
    `,
    db.order.groupBy({
      by: ["paymentMethod"],
      _count: { _all: true },
      where: { paymentStatus: "paid", createdAt: { gte: from, lt: to } },
    }),
    db.product.findMany({
      where: { stock: { lte: 10 }, status: "active" },
      select: { id: true, name: true, stock: true, lowStockThreshold: true, sellingPrice: true, costPrice: true },
      take: 5,
      orderBy: { stock: "asc" },
    }),
    db.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true, orderNumber: true, grandTotal: true, status: true,
        paymentStatus: true, createdAt: true,
        customer: { select: { name: true } },
        shipName: true,
      },
    }),
    db.customer.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, name: true, email: true, createdAt: true },
    }),
    db.$queryRaw<{ total: bigint; active: bigint; outOfStock: bigint; lowStock: bigint }[]>`
      SELECT
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE status='active')::bigint AS active,
        COUNT(*) FILTER (WHERE status='active' AND stock=0)::bigint AS "outOfStock",
        COUNT(*) FILTER (WHERE status='active' AND stock>0 AND stock<=10)::bigint AS "lowStock"
      FROM "Product"
    `,
    db.$queryRaw<{ total: bigint; active: bigint }[]>`
      SELECT COUNT(*)::bigint AS total,
             COUNT(*) FILTER (WHERE "isActive"=true)::bigint AS active
      FROM "Customer"
    `,
    // Prescription counts grouped into a single object via nested Promise.all.
    Promise.all([
      db.prescription.count({ where: { status: "pending" } }),
      db.prescription.count({ where: { status: "verified" } }),
      db.prescription.count({ where: { status: "rejected" } }),
      db.prescription.count({ where: { status: "completed" } }),
    ]).then(([p, a, r, c]) => ({ pending: p, approved: a, rejected: r, completed: c })),
    Promise.all([
      db.manualRequest.count({ where: { status: "pending" } }),
      db.manualRequest.count({ where: { status: "completed" } }),
      db.manualRequest.count({ where: { status: "unavailable" } }),
    ]).then(([p, c, u]) => ({ pending: p, completed: c, unavailable: u })),
    Promise.all([
      db.order.count({
        where: { status: "delivered", deliveredAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
      }),
      db.order.count({
        where: { status: "cancelled", createdAt: { gte: new Date(Date.now() - 7 * 86400000) } },
      }),
      db.order.count({
        where: { status: "delivered", deliveredAt: { gte: new Date(Date.now() - 7 * 86400000) } },
      }),
    ]).then(([deliveredToday, failedDeliveries, delivered7d]) => ({ deliveredToday, failedDeliveries, delivered7d })),
  ]);

  // ────────────────────────────────────────────────────────────────────────
  // Derive growth % from current vs previous KPIs.
  // ────────────────────────────────────────────────────────────────────────
  const growth: DashboardGrowth = {
    revenue: { current: curKpis.revenue, previous: prevKpis.revenue, changePct: changePct(curKpis.revenue, prevKpis.revenue) },
    profit: { current: curKpis.profit, previous: prevKpis.profit, changePct: changePct(curKpis.profit, prevKpis.profit) },
    orders: { current: curKpis.orders, previous: prevKpis.orders, changePct: changePct(curKpis.orders, prevKpis.orders) },
    customers: { current: curKpis.customers, previous: prevKpis.customers, changePct: changePct(curKpis.customers, prevKpis.customers) },
  };

  // ────────────────────────────────────────────────────────────────────────
  // Order status distribution (with percentage).
  // ────────────────────────────────────────────────────────────────────────
  const statusMap: Record<string, number> = {};
  let totalPeriodOrders = 0;
  for (const s of ordersByStatus) {
    statusMap[s.status] = s._count._all;
    totalPeriodOrders += s._count._all;
  }
  const STATUSES = ["pending", "confirmed", "packed", "out_for_delivery", "delivered", "cancelled"];
  const ordersByStatusArr: StatusBreakdownItem[] = STATUSES.map((status) => ({
    status,
    count: statusMap[status] ?? 0,
    percentage: totalPeriodOrders > 0 ? Math.round(((statusMap[status] ?? 0) / totalPeriodOrders) * 1000) / 10 : 0,
  }));

  // ────────────────────────────────────────────────────────────────────────
  // Top products (with cost/profit) — need a second lookup for product names.
  // ────────────────────────────────────────────────────────────────────────
  const topProductIds = topProductsByQty.map((p) => p.productId).filter(Boolean) as string[];
  const productNames = topProductIds.length > 0
    ? await db.product.findMany({
        where: { id: { in: topProductIds } },
        select: { id: true, name: true, costPrice: true, sellingPrice: true },
      })
    : [];
  const productNameMap = new Map(productNames.map((p) => [p.id, p]));
  const topProducts: TopProductItem[] = topProductsByQty.map((p) => {
    const prod = productNameMap.get(p.productId as string);
    const qty = Number(p._sum.qty ?? 0);
    const revenue = qty * Number(prod?.sellingPrice ?? 0);
    const cost = qty * Number(prod?.costPrice ?? 0);
    return {
      id: p.productId,
      name: prod?.name ?? "Unknown",
      qty,
      revenue,
      profit: revenue - cost,
    };
  });

  // ────────────────────────────────────────────────────────────────────────
  // Payment method distribution.
  // ────────────────────────────────────────────────────────────────────────
  const totalPaidOrders = paymentMethods.reduce((s, p) => s + p._count._all, 0);
  const paymentDist: PaymentMethodItem[] = paymentMethods.map((pm) => ({
    method: pm.paymentMethod,
    count: pm._count._all,
    percentage: totalPaidOrders > 0 ? Math.round((pm._count._all / totalPaidOrders) * 1000) / 10 : 0,
  }));

  // ────────────────────────────────────────────────────────────────────────
  // Recent orders — graceful customer fallback (customer relation may be null
  // if the customer was deleted via onDelete: SetNull).
  // ────────────────────────────────────────────────────────────────────────
  const recentOrders: RecentOrderItem[] = recentOrdersRaw.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    customerName: o.customer?.name ?? o.shipName ?? "Unknown",
    grandTotal: Number(o.grandTotal),
    status: o.status,
    paymentStatus: o.paymentStatus,
    createdAt: o.createdAt.toISOString(),
  }));

  const recentCustomers: RecentCustomerItem[] = recentCustomersRaw.map((c) => ({
    id: c.id,
    name: c.name,
    email: c.email,
    createdAt: c.createdAt.toISOString(),
  }));

  const lowStock: LowStockItem[] = lowStockProducts.map((p) => ({
    id: p.id,
    name: p.name,
    stock: p.stock,
    threshold: p.lowStockThreshold,
    price: Number(p.sellingPrice),
  }));

  // ────────────────────────────────────────────────────────────────────────
  // Delivery success rate (delivered / (delivered + cancelled) over last 7d).
  // ────────────────────────────────────────────────────────────────────────
  const deliverySuccessRate = deliveryCounts.delivered7d + deliveryCounts.failedDeliveries > 0
    ? Math.round((deliveryCounts.delivered7d / (deliveryCounts.delivered7d + deliveryCounts.failedDeliveries)) * 100)
    : 0;

  // ────────────────────────────────────────────────────────────────────────
  // Final response.
  // ────────────────────────────────────────────────────────────────────────
  return {
    range: {
      from: from.toISOString(),
      to: to.toISOString(),
      label,
      days,
    },
    kpis: {
      revenue: { current: curKpis.revenue, previous: prevKpis.revenue },
      profit: { current: curKpis.profit, previous: prevKpis.profit },
      orders: { current: curKpis.orders, previous: prevKpis.orders },
      customers: { current: curKpis.customers, previous: prevKpis.customers },
    },
    growth,
    timeseries,
    ordersByStatus: ordersByStatusArr,
    topProducts,
    topBrands: topBrands.map((b) => ({ id: b.brandId, name: b.brandName, revenue: Number(b.total) })),
    topCategories: topCategories.map((c) => ({ id: c.categoryId, name: c.categoryName, revenue: Number(c.total) })),
    paymentMethods: paymentDist,
    recentOrders,
    recentCustomers,
    lowStockProducts: lowStock,
    inventory: {
      total: Number(inventorySummary[0]?.total ?? 0),
      active: Number(inventorySummary[0]?.active ?? 0),
      outOfStock: Number(inventorySummary[0]?.outOfStock ?? 0),
      lowStock: Number(inventorySummary[0]?.lowStock ?? 0),
    },
    customers: {
      total: Number(customerSummary[0]?.total ?? 0),
      active: Number(customerSummary[0]?.active ?? 0),
    },
    prescriptions: rxCounts,
    manualRequests: mrCounts,
    delivery: {
      deliveredToday: deliveryCounts.deliveredToday,
      failedDeliveries: deliveryCounts.failedDeliveries,
      successRate: deliverySuccessRate,
    },
  };
}
