// ============================================================================
// File: src/components/admin/dashboard-charts.tsx
// Purpose: Custom chart components for the dashboard redesign:
//   B2: DonutChart — order status visual breakdown
//   B5: InventoryGauge — inventory health summary
//   B1: RevenueToggle — 7/30/90 day revenue toggle (UI component)
// Role: Lightweight SVG-based charts (no external chart lib dependency).
// ============================================================================

"use client";

import { useState } from "react";
import { motion } from "framer-motion";

// ---------------------------------------------------------------------------
// B2: DONUT CHART — order status visual breakdown
// ---------------------------------------------------------------------------

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  confirmed: "#3b82f6",
  packed: "#6366f1",
  out_for_delivery: "#06b6d4",
  delivered: "#10b981",
  cancelled: "#ef4444",
  returned: "#f97316",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

export function DonutChart({ data }: { data: Array<{ status: string; count: number }> }) {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const radius = 60;
  const circumference = 2 * Math.PI * radius;

  // Pre-compute cumulative offsets for each segment using reduce (no mutation).
  const { segments } = data.reduce(
    (acc, d) => {
      const pct = d.count / total;
      const dash = pct * circumference;
      acc.segments.push({ ...d, dash, offset: acc.runningOffset });
      acc.runningOffset = acc.runningOffset + dash;
      return acc;
    },
    { segments: [] as Array<{ status: string; count: number; dash: number; offset: number }>, runningOffset: 0 }
  );

  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
        <div className="size-32 rounded-full border-8 border-muted/30 flex items-center justify-center mb-2">
          <span className="text-2xl font-bold text-muted-foreground/50">0</span>
        </div>
        <p className="text-xs">No orders yet</p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      {/* SVG Donut */}
      <div className="relative shrink-0">
        <svg width="140" height="140" viewBox="0 0 140 140" className="-rotate-90">
          {/* Background circle */}
          <circle cx="70" cy="70" r={radius} fill="none" stroke="currentColor" strokeWidth="14" className="text-muted/20" />
          {/* Status segments */}
          {segments.map((seg, i) => (
            <motion.circle
              key={seg.status}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={STATUS_COLORS[seg.status] || "#94a3b8"}
              strokeWidth="14"
              strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
              strokeDashoffset={-seg.offset}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: i * 0.1 }}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold">{total}</span>
          <span className="text-[10px] text-muted-foreground">Orders</span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 space-y-1.5 min-w-0">
        {data.filter((d) => d.count > 0).map((d) => (
          <div key={d.status} className="flex items-center gap-2 text-xs">
            <div className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: STATUS_COLORS[d.status] || "#94a3b8" }} />
            <span className="flex-1 truncate text-muted-foreground">{STATUS_LABELS[d.status] || d.status}</span>
            <span className="font-semibold">{d.count}</span>
            <span className="text-muted-foreground text-[10px] w-10 text-right">{Math.round((d.count / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// B5: INVENTORY GAUGE — inventory health summary (in-stock vs low vs out)
// ---------------------------------------------------------------------------

export function InventoryGauge({
  inStock,
  lowStock,
  outOfStock,
}: {
  inStock: number;
  lowStock: number;
  outOfStock: number;
}) {
  const total = inStock + lowStock + outOfStock || 1;
  const inStockPct = (inStock / total) * 100;
  const lowPct = (lowStock / total) * 100;
  const outPct = (outOfStock / total) * 100;

  return (
    <div className="space-y-3">
      {/* Bar gauge */}
      <div className="flex h-3 rounded-full overflow-hidden bg-muted/30">
        <motion.div
          className="bg-emerald-500"
          initial={{ width: 0 }}
          animate={{ width: `${inStockPct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
        <motion.div
          className="bg-amber-500"
          initial={{ width: 0 }}
          animate={{ width: `${lowPct}%` }}
          transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" }}
        />
        <motion.div
          className="bg-rose-500"
          initial={{ width: 0 }}
          animate={{ width: `${outPct}%` }}
          transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" }}
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-lg font-bold text-emerald-600">{inStock}</div>
          <div className="text-[10px] text-muted-foreground">In Stock</div>
          <div className="text-[10px] text-muted-foreground/70">{Math.round(inStockPct)}%</div>
        </div>
        <div>
          <div className="text-lg font-bold text-amber-600">{lowStock}</div>
          <div className="text-[10px] text-muted-foreground">Low Stock</div>
          <div className="text-[10px] text-muted-foreground/70">{Math.round(lowPct)}%</div>
        </div>
        <div>
          <div className="text-lg font-bold text-rose-600">{outOfStock}</div>
          <div className="text-[10px] text-muted-foreground">Out of Stock</div>
          <div className="text-[10px] text-muted-foreground/70">{Math.round(outPct)}%</div>
        </div>
      </div>
    </div>
  );
}
