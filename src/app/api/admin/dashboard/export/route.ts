// ============================================================================
// File: src/app/api/admin/dashboard/export/route.ts
// Purpose: Generate dashboard analytics reports in PDF / Excel / CSV format.
//          The reports are professional, branded, and contain ALL the same
//          data the on-screen dashboard shows for the selected time range.
//
//  Query params:
//    ?range=today|yesterday|7d|14d|30d|this_month|last_month|3m|6m|this_year|custom
//    &from=YYYY-MM-DD&to=YYYY-MM-DD   (required when range=custom)
//    &format=pdf|xlsx|csv             (default: csv)
//
//  Output:
//    - PDF  → application/pdf        (.pdf)
//    - XLSX → application/vnd.openxmlformats-officedocument.spreadsheetml.sheet (.xlsx)
//    - CSV  → text/csv; charset=utf-8  (.csv, with BOM for Excel)
//
//  File naming: pms-dashboard-{range}-{YYYY-MM-DD}.{ext}
//
//  Reuses the SAME analytics computation as /api/admin/dashboard/analytics
//  (via src/lib/dashboard-analytics.ts) so numbers always match the dashboard.
//
//  jsPDF + autoTable + xlsx are lazy-loaded inside the format handlers so the
//  ~30MB of PDF/Excel libs are only pulled in when an export is actually
//  requested (mirrors the pattern in src/lib/pdf.ts).
// ============================================================================

import { NextResponse } from "next/server";
import { getAdminFromRequest } from "@/lib/auth";
import { unauthorized, err } from "@/lib/api";
import { getAllSettings } from "@/lib/settings";
import {
  computeDashboardAnalytics,
  type DashboardAnalytics,
} from "@/lib/dashboard-analytics";

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// Shared color palette — emerald / teal (NO indigo / blue).
// ---------------------------------------------------------------------------
const EMERALD: [number, number, number] = [5, 150, 105];
const EMERALD_DARK: [number, number, number] = [4, 120, 87];
const DARK: [number, number, number] = [17, 24, 39];
const GRAY: [number, number, number] = [107, 114, 128];
const LIGHT_GRAY: [number, number, number] = [229, 231, 235];
const SOFT_BG: [number, number, number] = [240, 253, 244];
const AMBER: [number, number, number] = [245, 158, 11];
const TEAL: [number, number, number] = [13, 148, 136];

// ---------------------------------------------------------------------------
// Lazy-loaders — only pull in heavy libs when an export actually runs.
// ---------------------------------------------------------------------------
let _jsPDF: typeof import("jspdf").jsPDF | null = null;
let _autoTable: typeof import("jspdf-autotable").default | null = null;

async function loadPdfLibs() {
  if (!_jsPDF || !_autoTable) {
    const [{ jsPDF }, autoTableMod] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    _jsPDF = jsPDF;
    _autoTable = autoTableMod.default;
  }
  return { jsPDF: _jsPDF!, autoTable: _autoTable! };
}

async function loadXlsxLib() {
  const mod = await import("xlsx");
  return mod;
}

// ---------------------------------------------------------------------------
// Helpers — formatters shared by all three formats.
// ---------------------------------------------------------------------------
function inr(n: number): string {
  const v = Number(n ?? 0);
  if (!isFinite(v)) return "₹0";
  return `₹${Math.round(v).toLocaleString("en-IN")}`;
}
function inrPlain(n: number): string {
  // No symbol — used inside Excel cells where the column header already says "Revenue (INR)".
  const v = Number(n ?? 0);
  if (!isFinite(v)) return "0";
  return Math.round(v).toLocaleString("en-IN");
}
function num(n: number): string {
  const v = Number(n ?? 0);
  if (!isFinite(v)) return "0";
  return Math.round(v).toLocaleString("en-IN");
}
function pct(n: number): string {
  return `${Number(n ?? 0).toFixed(1)}%`;
}
function titleCase(s: string): string {
  return String(s ?? "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\w\S*/g, (t) => t.charAt(0).toUpperCase() + t.slice(1));
}
function safeFilename(range: string): string {
  return String(range ?? "range").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
}
function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}
function genTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------------------------------------------------------------------------
// Derived analytics — AOV, conversion rate, profit margin, inventory health,
// days-until-out estimate for low-stock items. Computed once, used by all
// three export formats so the numbers always match.
// ---------------------------------------------------------------------------
interface DerivedMetrics {
  aov: number;              // revenue / orders
  conversionRate: number;   // orders / customers × 100
  profitMargin: number;     // profit / revenue × 100
  inventoryHealth: number;  // active & in-stock / total active × 100
  daysUntilOut: Array<{ id: string; name: string; stock: number; daysLeft: number | null }>;
}

function deriveMetrics(a: DashboardAnalytics): DerivedMetrics {
  const orders = a.kpis.orders.current;
  const revenue = a.kpis.revenue.current;
  const profit = a.kpis.profit.current;
  const customers = a.kpis.customers.current;

  const aov = orders > 0 ? revenue / orders : 0;
  const conversionRate = customers > 0 ? (orders / customers) * 100 : 0;
  const profitMargin = revenue > 0 ? (profit / revenue) * 100 : 0;

  // Inventory health: % of active products that are in-stock (stock > 0).
  const activeInv = a.inventory.active > 0 ? a.inventory.active : 0;
  const inStockActive = Math.max(0, activeInv - a.inventory.outOfStock);
  const inventoryHealth = activeInv > 0 ? (inStockActive / activeInv) * 100 : 0;

  // Days-until-out — a conservative estimate using a 30-day avg daily
  // consumption derived from the timeseries order volume (we can't link
  // product-level sales without an extra query, so we approximate using
  // total orders ÷ total products). When stock is 0, daysLeft = 0. When
  // stock > 0 but we have no consumption signal, return null (unknown).
  const totalOrdersInPeriod = a.timeseries.reduce((s, t) => s + t.orders, 0);
  const avgDailyOrders = a.range.days > 0 ? totalOrdersInPeriod / a.range.days : 0;
  // Estimate per-product daily depletion — divide total daily orders across
  // all active products. This is rough but useful as a "needs attention soon"
  // signal.
  const perProductDaily = activeInv > 0 ? avgDailyOrders / activeInv : 0;
  const daysUntilOut = a.lowStockProducts.map((p) => {
    if (p.stock <= 0) return { id: p.id, name: p.name, stock: p.stock, daysLeft: 0 };
    if (perProductDaily <= 0) return { id: p.id, name: p.name, stock: p.stock, daysLeft: null };
    return { id: p.id, name: p.name, stock: p.stock, daysLeft: Math.max(1, Math.floor(p.stock / perProductDaily)) };
  });

  return { aov, conversionRate, profitMargin, inventoryHealth, daysUntilOut };
}

// ===========================================================================
// PDF GENERATOR
// ===========================================================================
async function generatePdf(a: DashboardAnalytics, derived: DerivedMetrics): Promise<Uint8Array> {
  const settings = await getAllSettings();
  const storeName = settings["store.name"] ?? "Pradeep Medical Store";
  const storeTagline = settings["store.tagline"] ?? "Pharmacy · Wellness · Care";
  const storeEmail = settings["store.email"] ?? "";
  const storePhone = settings["store.phone"] ?? "";

  const { jsPDF, autoTable } = await loadPdfLibs();
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  // =====================================================================
  // 1. TOP ACCENT BAND — three thin stripes (dark → emerald → soft mint)
  // =====================================================================
  doc.setFillColor(...EMERALD_DARK);
  doc.rect(0, 0, pageWidth, 5, "F");
  doc.setFillColor(...EMERALD);
  doc.rect(0, 5, pageWidth, 4, "F");
  doc.setFillColor(...SOFT_BG);
  doc.rect(0, 9, pageWidth, 2, "F");

  y = 40;

  // =====================================================================
  // 2. HEADER — Store name + report title + range + timestamp
  // =====================================================================
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...EMERALD);
  doc.text(storeName, margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...GRAY);
  if (storeTagline) doc.text(storeTagline, margin, y + 16);
  if (storePhone || storeEmail) {
    doc.text(
      `${storePhone ? `Ph: ${storePhone}` : ""}${storePhone && storeEmail ? "   ·   " : ""}${storeEmail ?? ""}`,
      margin,
      y + 30
    );
  }

  // Right-aligned report card
  const cardW = 200;
  const cardH = 70;
  const cardX = pageWidth - margin - cardW;
  const cardY = y - 14;
  doc.setFillColor(...EMERALD_DARK);
  doc.roundedRect(cardX, cardY, cardW, cardH, 8, 8, "F");
  doc.setFillColor(...EMERALD);
  doc.roundedRect(cardX, cardY, cardW, 22, 8, 8, "F");
  doc.rect(cardX, cardY + 12, cardW, 10, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("BUSINESS ANALYTICS REPORT", cardX + cardW / 2, cardY + 15, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(209, 250, 229);
  doc.text("Period:", cardX + 12, cardY + 36);
  doc.text("Generated:", cardX + 12, cardY + 50);
  doc.text("Pages:", cardX + 12, cardY + 62);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text(a.range.label, cardX + cardW - 12, cardY + 36, { align: "right" });
  doc.text(genTimestamp(), cardX + cardW - 12, cardY + 50, { align: "right" });
  // Page count placeholder — filled in after rendering all tables.
  doc.text("see footer", cardX + cardW - 12, cardY + 62, { align: "right" });

  y = cardY + cardH + 18;

  // Light divider
  doc.setDrawColor(...LIGHT_GRAY);
  doc.setLineWidth(0.6);
  doc.line(margin, y - 6, pageWidth - margin, y - 6);

  // =====================================================================
  // 3. BUSINESS SUMMARY — KPI cards (4-up grid) with growth %
  // =====================================================================
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...EMERALD_DARK);
  doc.text("Business Summary", margin, y);
  y += 6;

  const kpiGrid = [
    {
      label: "Revenue",
      value: inr(a.kpis.revenue.current),
      prev: inr(a.kpis.revenue.previous),
      growth: a.growth.revenue.changePct,
      tone: EMERALD,
    },
    {
      label: "Net Profit",
      value: inr(a.kpis.profit.current),
      prev: inr(a.kpis.profit.previous),
      growth: a.growth.profit.changePct,
      tone: TEAL,
    },
    {
      label: "Orders",
      value: num(a.kpis.orders.current),
      prev: num(a.kpis.orders.previous),
      growth: a.growth.orders.changePct,
      tone: EMERALD,
    },
    {
      label: "New Customers",
      value: num(a.kpis.customers.current),
      prev: num(a.kpis.customers.previous),
      growth: a.growth.customers.changePct,
      tone: TEAL,
    },
  ];

  const cardGap = 10;
  const cardWidth = (contentWidth - cardGap * 3) / 4;
  const cardHeight = 68;
  let cx = margin;
  for (const k of kpiGrid) {
    // Card background
    doc.setFillColor(...SOFT_BG);
    doc.roundedRect(cx, y, cardWidth, cardHeight, 6, 6, "F");
    // Accent left bar
    doc.setFillColor(...k.tone);
    doc.roundedRect(cx, y, 4, cardHeight, 2, 2, "F");
    doc.rect(cx + 2, y, 2, cardHeight, "F");

    // Label
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...GRAY);
    doc.text(k.label.toUpperCase(), cx + 12, y + 16);

    // Value
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...DARK);
    // Shrink long numbers to fit
    let valText = k.value;
    let size = 13;
    while (doc.getTextWidth(valText) > cardWidth - 16 && size > 8) {
      size -= 0.5;
      doc.setFontSize(size);
    }
    doc.text(valText, cx + 12, y + 34);

    // Previous
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...GRAY);
    doc.text(`Prev: ${k.prev}`, cx + 12, y + 48);

    // Growth
    const growthText = k.growth > 0 ? `▲ ${k.growth.toFixed(1)}%` : k.growth < 0 ? `▼ ${Math.abs(k.growth).toFixed(1)}%` : "— 0%";
    const growthColor = k.growth > 0 ? EMERALD : k.growth < 0 ? AMBER : GRAY;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...growthColor);
    doc.text(growthText, cx + 12, y + 60);

    cx += cardWidth + cardGap;
  }
  y += cardHeight + 16;

  // =====================================================================
  // 4. SECONDARY METRICS — AOV / Conversion / Profit Margin / Inv. Health
  // =====================================================================
  const secondary = [
    { label: "Avg. Order Value", value: inr(derived.aov), tone: EMERALD },
    { label: "Conversion Rate", value: pct(derived.conversionRate), tone: TEAL },
    { label: "Profit Margin", value: pct(derived.profitMargin), tone: EMERALD },
    { label: "Inventory Health", value: pct(derived.inventoryHealth), tone: TEAL },
  ];
  cx = margin;
  for (const s of secondary) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...LIGHT_GRAY);
    doc.setLineWidth(0.4);
    doc.roundedRect(cx, y, cardWidth, 44, 4, 4, "FD");
    doc.setFillColor(...s.tone);
    doc.roundedRect(cx, y, 3, 44, 1.5, 1.5, "F");
    doc.rect(cx + 1.5, y, 1.5, 44, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...GRAY);
    doc.text(s.label.toUpperCase(), cx + 10, y + 14);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...DARK);
    let vt = s.value;
    let sz = 12;
    while (doc.getTextWidth(vt) > cardWidth - 14 && sz > 8) {
      sz -= 0.5;
      doc.setFontSize(sz);
    }
    doc.text(vt, cx + 10, y + 32);

    cx += cardWidth + cardGap;
  }
  y += 44 + 18;

  // =====================================================================
  // Helper: section heading + autoTable with consistent styling + page break.
  // =====================================================================
  const sectionHeading = (text: string) => {
    // Page-break if not enough room for heading + a couple of rows.
    if (y > pageHeight - 120) {
      doc.addPage();
      y = margin;
    }
    doc.setFillColor(...SOFT_BG);
    doc.rect(margin, y - 10, contentWidth, 18, "F");
    doc.setFillColor(...EMERALD);
    doc.rect(margin, y - 10, 3, 18, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...EMERALD_DARK);
    doc.text(text, margin + 10, y + 3);
    y += 16;
  };

  const drawTable = (
    head: string[][],
    body: string[][],
    columnStyles: Record<number, any> = {}
  ) => {
    autoTable(doc, {
      startY: y,
      head,
      body,
      theme: "striped",
      headStyles: {
        fillColor: EMERALD,
        textColor: 255,
        fontSize: 8.5,
        fontStyle: "bold",
        lineColor: EMERALD_DARK,
        lineWidth: 0.3,
        halign: "left",
      },
      bodyStyles: {
        fontSize: 8.5,
        textColor: DARK,
        lineColor: LIGHT_GRAY,
        lineWidth: 0.2,
        cellPadding: { top: 4, bottom: 4, left: 5, right: 5 },
      },
      alternateRowStyles: { fillColor: SOFT_BG },
      columnStyles,
      margin: { left: margin, right: margin },
      didDrawPage: () => {
        drawFooter();
      },
    });
    // @ts-ignore — lastAutoTable is added by the plugin
    y = (doc as any).lastAutoTable.finalY + 16;
  };

  // =====================================================================
  // 5. REVENUE & PROFIT TABLE — daily timeseries
  // =====================================================================
  sectionHeading("Revenue & Profit — Daily Breakdown");
  drawTable(
    [["Date", "Revenue", "Profit", "Orders"]],
    a.timeseries.map((t) => [t.label, inr(t.revenue), inr(t.profit), num(t.orders)]),
    {
      0: { halign: "left", cellWidth: "auto" },
      1: { halign: "right", cellWidth: 90 },
      2: { halign: "right", cellWidth: 90 },
      3: { halign: "center", cellWidth: 50 },
    }
  );

  // =====================================================================
  // 6. ORDERS BY STATUS TABLE
  // =====================================================================
  sectionHeading("Orders by Status");
  drawTable(
    [["Status", "Count", "Percentage"]],
    a.ordersByStatus.map((s) => [titleCase(s.status), num(s.count), pct(s.percentage)]),
    {
      0: { halign: "left", cellWidth: "auto" },
      1: { halign: "center", cellWidth: 80 },
      2: { halign: "right", cellWidth: 90 },
    }
  );

  // =====================================================================
  // 7. TOP PRODUCTS TABLE
  // =====================================================================
  sectionHeading("Top Products");
  if (a.topProducts.length === 0) {
    drawTable([["No top products in this period"]], [[]], {});
  } else {
    drawTable(
      [["Product", "Qty Sold", "Revenue", "Profit"]],
      a.topProducts.map((p) => [p.name, num(p.qty), inr(p.revenue), inr(p.profit)]),
      {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "center", cellWidth: 70 },
        2: { halign: "right", cellWidth: 90 },
        3: { halign: "right", cellWidth: 90 },
      }
    );
  }

  // =====================================================================
  // 8. TOP CATEGORIES TABLE
  // =====================================================================
  sectionHeading("Top Categories");
  if (a.topCategories.length === 0) {
    drawTable([["No category sales in this period"]], [[]], {});
  } else {
    drawTable(
      [["Category", "Revenue"]],
      a.topCategories.map((c) => [c.name, inr(c.revenue)]),
      {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "right", cellWidth: 120 },
      }
    );
  }

  // =====================================================================
  // 9. TOP BRANDS TABLE
  // =====================================================================
  sectionHeading("Top Brands");
  if (a.topBrands.length === 0) {
    drawTable([["No brand sales in this period"]], [[]], {});
  } else {
    drawTable(
      [["Brand", "Revenue"]],
      a.topBrands.map((b) => [b.name, inr(b.revenue)]),
      {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "right", cellWidth: 120 },
      }
    );
  }

  // =====================================================================
  // 10. PAYMENT METHODS TABLE
  // =====================================================================
  sectionHeading("Payment Methods");
  if (a.paymentMethods.length === 0) {
    drawTable([["No payments in this period"]], [[]], {});
  } else {
    drawTable(
      [["Method", "Count", "Percentage"]],
      a.paymentMethods.map((p) => [titleCase(p.method), num(p.count), pct(p.percentage)]),
      {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "center", cellWidth: 80 },
        2: { halign: "right", cellWidth: 90 },
      }
    );
  }

  // =====================================================================
  // 11. LOW STOCK ALERTS TABLE — with days-until-out estimate
  // =====================================================================
  sectionHeading("Low Stock Alerts — Immediate Restocking Required");
  if (derived.daysUntilOut.length === 0) {
    drawTable([["No low-stock products — inventory is healthy"]], [[]], {});
  } else {
    drawTable(
      [["Product", "Stock Left", "Days Until Out"]],
      derived.daysUntilOut.map((p) => [
        p.name,
        num(p.stock),
        p.daysLeft === null ? "—" : p.daysLeft === 0 ? "OUT NOW" : `${p.daysLeft} days`,
      ]),
      {
        0: { halign: "left", cellWidth: "auto" },
        1: { halign: "center", cellWidth: 80 },
        2: { halign: "right", cellWidth: 100 },
      }
    );
  }

  // =====================================================================
  // 12. RECENT ORDERS TABLE
  // =====================================================================
  sectionHeading("Recent Orders");
  if (a.recentOrders.length === 0) {
    drawTable([["No recent orders"]], [[]], {});
  } else {
    drawTable(
      [["Order #", "Customer", "Total", "Status", "Date"]],
      a.recentOrders.map((o) => [
        o.orderNumber,
        o.customerName,
        inr(o.grandTotal),
        titleCase(o.status),
        new Date(o.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
      ]),
      {
        0: { halign: "left", cellWidth: 90, fontStyle: "bold" },
        1: { halign: "left", cellWidth: "auto" },
        2: { halign: "right", cellWidth: 80 },
        3: { halign: "center", cellWidth: 90 },
        4: { halign: "right", cellWidth: 80 },
      }
    );
  }

  // =====================================================================
  // FOOTER — drawn on every page (page number + brand line).
  // =====================================================================
  function drawFooter() {
    const pageCount = doc.getNumberOfPages();
    const currentPage = doc.getCurrentPageInfo().pageNumber;
    doc.setDrawColor(...LIGHT_GRAY);
    doc.setLineWidth(0.4);
    doc.line(margin, pageHeight - 32, pageWidth - margin, pageHeight - 32);

    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRAY);
    doc.text("Generated by PMS — Pradeep Medical Store", margin, pageHeight - 20);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...EMERALD_DARK);
    doc.text(`Page ${currentPage} of ${pageCount}`, pageWidth - margin, pageHeight - 20, { align: "right" });
  }

  // Ensure footer on the last page too.
  drawFooter();

  return doc.output("arraybuffer") as unknown as Uint8Array;
}

// ===========================================================================
// EXCEL GENERATOR — multi-sheet workbook with column widths + bold-ish headers.
// ===========================================================================
async function generateXlsx(a: DashboardAnalytics, derived: DerivedMetrics): Promise<Uint8Array> {
  const XLSX = await loadXlsxLib();
  const wb = XLSX.utils.book_new();

  // Helper: write a 2-D array as a sheet, set column widths, and emphasize the
  // header row by uppercasing it (the free xlsx community build doesn't write
  // cell styles to .xlsx, so we use UPPER + visual layout cues).
  const addSheet = (name: string, rows: (string | number)[][], colWidths?: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    // Column widths — Excel character units.
    if (colWidths && colWidths.length > 0) {
      ws["!cols"] = colWidths.map((w) => ({ wch: w }));
    }
    // Freeze the header row.
    ws["!freeze"] = { xSplit: "0", ySplit: "1", topLeftCell: "A2", activePane: "bottomLeft", state: "frozen" };
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  // ── Summary sheet ──────────────────────────────────────────────────────
  const summaryRows: (string | number)[][] = [
    ["PMS — Pradeep Medical Store"],
    ["Business Analytics Report"],
    [],
    ["Period", a.range.label],
    ["From", a.range.from.slice(0, 10)],
    ["To", a.range.to.slice(0, 10)],
    ["Days", a.range.days],
    ["Generated", genTimestamp()],
    [],
    ["BUSINESS SUMMARY"],
    ["Metric", "Current", "Previous", "Change %"],
    ["Revenue (INR)", inrPlain(a.kpis.revenue.current), inrPlain(a.kpis.revenue.previous), a.growth.revenue.changePct],
    ["Net Profit (INR)", inrPlain(a.kpis.profit.current), inrPlain(a.kpis.profit.previous), a.growth.profit.changePct],
    ["Orders", a.kpis.orders.current, a.kpis.orders.previous, a.growth.orders.changePct],
    ["New Customers", a.kpis.customers.current, a.kpis.customers.previous, a.growth.customers.changePct],
    [],
    ["SECONDARY METRICS"],
    ["Avg. Order Value (INR)", inrPlain(derived.aov)],
    ["Conversion Rate (%)", derived.conversionRate.toFixed(2)],
    ["Profit Margin (%)", derived.profitMargin.toFixed(2)],
    ["Inventory Health (%)", derived.inventoryHealth.toFixed(2)],
    [],
    ["INVENTORY"],
    ["Total Products", a.inventory.total],
    ["Active Products", a.inventory.active],
    ["Out of Stock", a.inventory.outOfStock],
    ["Low Stock", a.inventory.lowStock],
    [],
    ["CUSTOMERS"],
    ["Total Customers", a.customers.total],
    ["Active Customers", a.customers.active],
    [],
    ["DELIVERY (last 7 days)"],
    ["Delivered Today", a.delivery.deliveredToday],
    ["Failed Deliveries (7d)", a.delivery.failedDeliveries],
    ["Success Rate (%)", a.delivery.successRate],
  ];
  addSheet("Summary", summaryRows, [32, 20, 20, 14]);

  // ── Revenue & Profit sheet ────────────────────────────────────────────
  const revRows: (string | number)[][] = [
    ["Date", "Revenue (INR)", "Profit (INR)", "Orders"],
    ...a.timeseries.map((t) => [t.label, Math.round(t.revenue), Math.round(t.profit), t.orders]),
  ];
  addSheet("Revenue & Profit", revRows, [16, 18, 18, 12]);

  // ── Orders by Status ──────────────────────────────────────────────────
  addSheet(
    "Orders by Status",
    [
      ["Status", "Count", "Percentage"],
      ...a.ordersByStatus.map((s) => [titleCase(s.status), s.count, s.percentage]),
    ],
    [22, 14, 14]
  );

  // ── Top Products ──────────────────────────────────────────────────────
  addSheet(
    "Top Products",
    [
      ["Product", "Qty Sold", "Revenue (INR)", "Profit (INR)"],
      ...(a.topProducts.length > 0
        ? a.topProducts.map((p) => [p.name, p.qty, Math.round(p.revenue), Math.round(p.profit)])
        : [["No top products in this period", "", "", ""]]),
    ],
    [40, 12, 18, 18]
  );

  // ── Top Categories ────────────────────────────────────────────────────
  addSheet(
    "Top Categories",
    [
      ["Category", "Revenue (INR)"],
      ...(a.topCategories.length > 0
        ? a.topCategories.map((c) => [c.name, Math.round(c.revenue)])
        : [["No category sales in this period", ""]]),
    ],
    [40, 18]
  );

  // ── Top Brands ────────────────────────────────────────────────────────
  addSheet(
    "Top Brands",
    [
      ["Brand", "Revenue (INR)"],
      ...(a.topBrands.length > 0
        ? a.topBrands.map((b) => [b.name, Math.round(b.revenue)])
        : [["No brand sales in this period", ""]]),
    ],
    [40, 18]
  );

  // ── Payment Methods ───────────────────────────────────────────────────
  addSheet(
    "Payment Methods",
    [
      ["Method", "Count", "Percentage"],
      ...(a.paymentMethods.length > 0
        ? a.paymentMethods.map((p) => [titleCase(p.method), p.count, p.percentage])
        : [["No payments in this period", "", ""]]),
    ],
    [22, 14, 14]
  );

  // ── Low Stock Alerts ──────────────────────────────────────────────────
  addSheet(
    "Low Stock Alerts",
    [
      ["Product", "Stock Left", "Days Until Out"],
      ...(derived.daysUntilOut.length > 0
        ? derived.daysUntilOut.map((p) => [
            p.name,
            p.stock,
            p.daysLeft === null ? "—" : p.daysLeft === 0 ? "OUT NOW" : `${p.daysLeft} days`,
          ])
        : [["No low-stock products — inventory is healthy", "", ""]]),
    ],
    [40, 14, 16]
  );

  // ── Recent Orders ─────────────────────────────────────────────────────
  addSheet(
    "Recent Orders",
    [
      ["Order #", "Customer", "Total (INR)", "Status", "Payment", "Date"],
      ...(a.recentOrders.length > 0
        ? a.recentOrders.map((o) => [
            o.orderNumber,
            o.customerName,
            Math.round(o.grandTotal),
            titleCase(o.status),
            titleCase(o.paymentStatus),
            new Date(o.createdAt).toLocaleDateString("en-IN"),
          ])
        : [["No recent orders", "", "", "", "", ""]]),
    ],
    [16, 32, 16, 18, 16, 14]
  );

  // ── Recent Customers ──────────────────────────────────────────────────
  addSheet(
    "Recent Customers",
    [
      ["Name", "Email", "Joined On"],
      ...(a.recentCustomers.length > 0
        ? a.recentCustomers.map((c) => [
            c.name,
            c.email,
            new Date(c.createdAt).toLocaleDateString("en-IN"),
          ])
        : [["No recent customers", "", ""]]),
    ],
    [32, 40, 16]
  );

  // Write to a buffer (binary string → Uint8Array).
  const out = XLSX.write(wb, { bookType: "xlsx", type: "buffer" }) as ArrayBuffer;
  return new Uint8Array(out);
}

// ===========================================================================
// CSV GENERATOR — single file with section headers, UTF-8 + BOM for Excel.
// ===========================================================================
function generateCsv(a: DashboardAnalytics, derived: DerivedMetrics): string {
  const rows: string[][] = [];

  const section = (title: string) => {
    rows.push([]);
    rows.push([`===== ${title} =====`]);
  };

  // Header
  rows.push(["PMS — Pradeep Medical Store"]);
  rows.push(["Business Analytics Report"]);
  rows.push(["Period", a.range.label]);
  rows.push(["From", a.range.from.slice(0, 10)]);
  rows.push(["To", a.range.to.slice(0, 10)]);
  rows.push(["Generated", genTimestamp()]);

  // KPIs
  section("Business Summary");
  rows.push(["Metric", "Current", "Previous", "Change %"]);
  rows.push(["Revenue (INR)", String(Math.round(a.kpis.revenue.current)), String(Math.round(a.kpis.revenue.previous)), `${a.growth.revenue.changePct}%`]);
  rows.push(["Net Profit (INR)", String(Math.round(a.kpis.profit.current)), String(Math.round(a.kpis.profit.previous)), `${a.growth.profit.changePct}%`]);
  rows.push(["Orders", String(a.kpis.orders.current), String(a.kpis.orders.previous), `${a.growth.orders.changePct}%`]);
  rows.push(["New Customers", String(a.kpis.customers.current), String(a.kpis.customers.previous), `${a.growth.customers.changePct}%`]);

  // Secondary metrics
  section("Secondary Metrics");
  rows.push(["Avg. Order Value (INR)", String(Math.round(derived.aov))]);
  rows.push(["Conversion Rate (%)", derived.conversionRate.toFixed(2)]);
  rows.push(["Profit Margin (%)", derived.profitMargin.toFixed(2)]);
  rows.push(["Inventory Health (%)", derived.inventoryHealth.toFixed(2)]);

  // Inventory
  section("Inventory");
  rows.push(["Total Products", "Active", "Out of Stock", "Low Stock"]);
  rows.push([String(a.inventory.total), String(a.inventory.active), String(a.inventory.outOfStock), String(a.inventory.lowStock)]);

  // Customers
  section("Customers");
  rows.push(["Total Customers", "Active Customers"]);
  rows.push([String(a.customers.total), String(a.customers.active)]);

  // Delivery
  section("Delivery (last 7 days)");
  rows.push(["Delivered Today", "Failed Deliveries (7d)", "Success Rate (%)"]);
  rows.push([String(a.delivery.deliveredToday), String(a.delivery.failedDeliveries), String(a.delivery.successRate)]);

  // Revenue & Profit daily
  section("Revenue & Profit — Daily Breakdown");
  rows.push(["Date", "Revenue (INR)", "Profit (INR)", "Orders"]);
  a.timeseries.forEach((t) => {
    rows.push([t.label, String(Math.round(t.revenue)), String(Math.round(t.profit)), String(t.orders)]);
  });

  // Orders by status
  section("Orders by Status");
  rows.push(["Status", "Count", "Percentage"]);
  a.ordersByStatus.forEach((s) => {
    rows.push([titleCase(s.status), String(s.count), `${s.percentage}%`]);
  });

  // Top products
  section("Top Products");
  rows.push(["Rank", "Product Name", "Qty Sold", "Revenue (INR)", "Profit (INR)"]);
  a.topProducts.forEach((p, i) => {
    rows.push([String(i + 1), p.name, String(p.qty), String(Math.round(p.revenue)), String(Math.round(p.profit))]);
  });

  // Top categories
  section("Top Categories");
  rows.push(["Category", "Revenue (INR)"]);
  a.topCategories.forEach((c) => {
    rows.push([c.name, String(Math.round(c.revenue))]);
  });

  // Top brands
  section("Top Brands");
  rows.push(["Brand", "Revenue (INR)"]);
  a.topBrands.forEach((b) => {
    rows.push([b.name, String(Math.round(b.revenue))]);
  });

  // Payment methods
  section("Payment Methods");
  rows.push(["Method", "Count", "Percentage"]);
  a.paymentMethods.forEach((p) => {
    rows.push([titleCase(p.method), String(p.count), `${p.percentage}%`]);
  });

  // Low stock alerts
  section("Low Stock Alerts — Immediate Restocking Required");
  rows.push(["Product", "Stock Left", "Days Until Out"]);
  if (derived.daysUntilOut.length === 0) {
    rows.push(["No low-stock products — inventory is healthy", "", ""]);
  } else {
    derived.daysUntilOut.forEach((p) => {
      const days = p.daysLeft === null ? "—" : p.daysLeft === 0 ? "OUT NOW" : `${p.daysLeft} days`;
      rows.push([p.name, String(p.stock), days]);
    });
  }

  // Recent orders
  section("Recent Orders");
  rows.push(["Order #", "Customer", "Total (INR)", "Status", "Payment Status", "Date"]);
  a.recentOrders.forEach((o) => {
    rows.push([
      o.orderNumber,
      o.customerName,
      String(Math.round(o.grandTotal)),
      titleCase(o.status),
      titleCase(o.paymentStatus),
      new Date(o.createdAt).toLocaleDateString("en-IN"),
    ]);
  });

  // Recent customers
  section("Recent Customers");
  rows.push(["Name", "Email", "Joined On"]);
  a.recentCustomers.forEach((c) => {
    rows.push([c.name, c.email, new Date(c.createdAt).toLocaleDateString("en-IN")]);
  });

  // Build CSV — quote fields, escape inner quotes.
  const csv = rows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");

  // UTF-8 BOM for Excel compatibility (so ₹ renders correctly).
  return "\uFEFF" + csv;
}

// ===========================================================================
// ROUTE HANDLER
// ===========================================================================
export async function GET(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const url = new URL(req.url);
  const range = url.searchParams.get("range") ?? "30d";
  const fromStr = url.searchParams.get("from") ?? undefined;
  const toStr = url.searchParams.get("to") ?? undefined;
  const format = (url.searchParams.get("format") ?? "csv").toLowerCase();

  if (!["pdf", "xlsx", "csv"].includes(format)) {
    return err("Invalid format. Use pdf, xlsx, or csv.", 400);
  }
  if (range === "custom" && (!fromStr || !toStr)) {
    return err("Custom range requires both `from` and `to` query params (YYYY-MM-DD).", 400);
  }

  let analytics: DashboardAnalytics;
  try {
    analytics = await computeDashboardAnalytics(range, fromStr, toStr);
  } catch (e: any) {
    console.error("[dashboard/export] analytics failed:", e);
    return err(`Failed to compute analytics: ${e?.message ?? "Unknown error"}`, 500);
  }

  const derived = deriveMetrics(analytics);
  const filename = `pms-dashboard-${safeFilename(range)}-${todayStamp()}`;

  try {
    if (format === "pdf") {
      const bytes = await generatePdf(analytics, derived);
      return new NextResponse(bytes as any, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}.pdf"`,
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      });
    }

    if (format === "xlsx") {
      const bytes = await generateXlsx(analytics, derived);
      return new NextResponse(bytes as any, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      });
    }

    // CSV
    const csv = generateCsv(analytics, derived);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    });
  } catch (e: any) {
    console.error(`[dashboard/export] ${format} generation failed:`, e);
    return err(`Failed to generate ${format.toUpperCase()} report: ${e?.message ?? "Unknown error"}`, 500);
  }
}
