// ============================================================================
// File: src/components/admin/admin-theme-panel.tsx
// Purpose: Comprehensive dual-profile theme management system.
//
// Phase 44.7.1 — Separates theme management into TWO independent profiles:
//
//   1. CUSTOMER WEBSITE THEME (`customer.theme` setting)
//      Controls the customer-facing website (route `/`).
//      25 colors per mode (light + dark) organized in 4 sections:
//        - Basic Colors (primary, secondary, accent, success, warning, error, info)
//        - Background Colors (background, surface, card, border)
//        - Text Colors (textPrimary, textSecondary)
//        - Component Colors (header, footer, nav, button, link, product card,
//          badge, offer badge, category card, brand card)
//      Applied via `customer-theme-override` <style> tag (scoped to `/`).
//
//   2. ADMIN PANEL THEME (`admin.theme` setting)
//      Controls the admin panel (route `/admin`).
//      25 colors per mode (light + dark) organized in 4 sections:
//        - Basic Colors (primary, secondary, accent, success, warning, error, info)
//        - Layout Colors (sidebar bg/text/hover/active, header bg/text, card, dashboard)
//        - Component Colors (analytics card, table, form, button, border)
//        - Chart Colors (5 colors for charts/graphs)
//      Plus button style (rounded/square/pill) and border radius (0-20px).
//      Applied via `admin-theme-override` <style> tag (scoped to `/admin`).
//
// Features:
//   - 6 shared preset palettes (Emerald, Slate, Violet, Rose, Amber, Ocean)
//   - Each preset defines brand colors + neutral palette; the full customer
//     and admin configs are derived via buildPreset()
//   - Light/Dark mode toggle for editing colors in each profile
//   - Collapsible color sections (Basic / Background / Text / Components)
//   - Real-time preview — changes apply instantly via CSS variable injection
//   - Separate Save buttons (scoped to the active tab's profile)
//   - Restore Defaults button per profile
//   - useCustomerThemeLoader() hook for the customer site entry point
//   - useAdminThemeLoader() hook (existing, expanded)
//
// Color format: rgb() — works reliably across all browsers when overriding
// oklch() defaults. The previous oklch-conversion approach was buggy.
// ============================================================================

"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Palette, Check, RotateCcw, Save, Loader2, Sun, Moon,
  Layout, Square, Pill as PillIcon,
  ShoppingBag, ShieldCheck, ChevronDown, PaletteIcon,
} from "lucide-react";
import { api, run } from "./api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// TYPES — Customer & Admin theme configs
// ---------------------------------------------------------------------------

/** Full set of customer-facing website colors (one mode — light OR dark). */
export interface CustomerThemeColors {
  // Basic
  primary: string;
  secondary: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  // Background
  background: string;
  surface: string;
  card: string;
  border: string;
  // Text
  textPrimary: string;
  textSecondary: string;
  // Components
  headerBg: string;
  footerBg: string;
  navBg: string;
  navText: string;
  buttonBg: string;
  buttonHover: string;
  link: string;
  productCardBg: string;
  badgeBg: string;
  offerBadgeBg: string;
  categoryCardBg: string;
  brandCardBg: string;
}

export interface CustomerThemeConfig {
  preset: string;
  light: CustomerThemeColors;
  dark: CustomerThemeColors;
}

/** Full set of admin panel colors (one mode — light OR dark). */
export interface AdminThemeColors {
  // Basic
  primary: string;
  secondary: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  // Layout
  sidebarBg: string;
  sidebarText: string;
  sidebarHover: string;
  sidebarActive: string;
  headerBg: string;
  headerText: string;
  cardBg: string;
  background: string;
  // Components
  analyticsCard: string;
  tableBg: string;
  formBg: string;
  buttonBg: string;
  border: string;
  // Charts
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
}

export interface AdminThemeConfig {
  preset: string;
  light: AdminThemeColors;
  dark: AdminThemeColors;
  buttonStyle: "rounded" | "square" | "pill";
  radius: number; // px
}

// ---------------------------------------------------------------------------
// COLOR UTILITIES — hex → rgb() conversion + darken for hover states
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): string {
  const h = hex.replace("#", "").padEnd(6, "0");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgb(${r} ${g} ${b})`;
}

/** Darken a hex color by `amount` (0–1). Used to derive button hover states. */
function darkenHex(hex: string, amount: number): string {
  const h = hex.replace("#", "").padEnd(6, "0");
  let r = parseInt(h.slice(0, 2), 16);
  let g = parseInt(h.slice(2, 4), 16);
  let b = parseInt(h.slice(4, 6), 16);
  r = Math.max(0, Math.round(r * (1 - amount)));
  g = Math.max(0, Math.round(g * (1 - amount)));
  b = Math.max(0, Math.round(b * (1 - amount)));
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

// ---------------------------------------------------------------------------
// CSS VARIABLE MAPS — maps each theme color key to its CSS custom property.
// Standard vars (--primary, --background, etc.) affect existing Tailwind
// classes immediately. Custom vars (--header-bg, --nav-bg, etc.) are
// available for components via `bg-[var(--header-bg)]` or inline styles.
// ---------------------------------------------------------------------------

const CUSTOMER_CSS_VAR_MAP: Record<keyof CustomerThemeColors, string> = {
  primary: "--primary",
  secondary: "--secondary",
  accent: "--accent",
  success: "--success",
  warning: "--warning",
  error: "--destructive",
  info: "--info",
  background: "--background",
  surface: "--muted",
  card: "--card",
  border: "--border",
  textPrimary: "--foreground",
  textSecondary: "--muted-foreground",
  headerBg: "--header-bg",
  footerBg: "--footer-bg",
  navBg: "--nav-bg",
  navText: "--nav-text",
  buttonBg: "--button-bg",
  buttonHover: "--button-hover",
  link: "--link",
  productCardBg: "--product-card-bg",
  badgeBg: "--badge-bg",
  offerBadgeBg: "--offer-badge-bg",
  categoryCardBg: "--category-card-bg",
  brandCardBg: "--brand-card-bg",
};

const ADMIN_CSS_VAR_MAP: Record<keyof AdminThemeColors, string> = {
  primary: "--primary",
  secondary: "--secondary",
  accent: "--accent",
  success: "--success",
  warning: "--warning",
  error: "--destructive",
  info: "--info",
  sidebarBg: "--sidebar",
  sidebarText: "--sidebar-foreground",
  sidebarHover: "--sidebar-accent",
  sidebarActive: "--sidebar-primary",
  headerBg: "--admin-header-bg",
  headerText: "--admin-header-text",
  cardBg: "--card",
  background: "--background",
  analyticsCard: "--admin-analytics-card-bg",
  tableBg: "--admin-table-bg",
  formBg: "--admin-form-bg",
  buttonBg: "--admin-button-bg",
  border: "--border",
  chart1: "--chart-1",
  chart2: "--chart-2",
  chart3: "--chart-3",
  chart4: "--chart-4",
  chart5: "--chart-5",
};

// ---------------------------------------------------------------------------
// PRESET PALETTES — 6 carefully curated, modern, elegant color schemes.
// Each preset defines a brand palette (7 colors × 2 modes) + a neutral
// palette (backgrounds + text × 2 modes). buildPreset() derives the full
// customer + admin configs from these primitives, ensuring consistency
// between profiles while keeping the preset definition compact.
// ---------------------------------------------------------------------------

interface BrandPalette {
  primary: string;
  secondary: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  info: string;
}

interface NeutralPalette {
  bg: string;
  surface: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
}

interface PresetDefinition {
  id: string;
  name: string;
  description: string;
  brandLight: BrandPalette;
  brandDark: BrandPalette;
  neutralLight: NeutralPalette;
  neutralDark: NeutralPalette;
}

const PRESET_DEFINITIONS: PresetDefinition[] = [
  {
    id: "emerald",
    name: "Emerald",
    description: "Medical, calming, professional",
    brandLight: {
      primary: "#059669", secondary: "#0d9488", accent: "#14b8a6",
      success: "#16a34a", warning: "#f59e0b", error: "#dc2626", info: "#0ea5e9",
    },
    brandDark: {
      primary: "#10b981", secondary: "#0f766e", accent: "#2dd4bf",
      success: "#22c55e", warning: "#fbbf24", error: "#f87171", info: "#38bdf8",
    },
    neutralLight: {
      bg: "#fafafa", surface: "#f4f4f5", card: "#ffffff",
      border: "#e4e4e7", textPrimary: "#18181b", textSecondary: "#71717a",
    },
    neutralDark: {
      bg: "#0a0f0d", surface: "#141a17", card: "#181f1b",
      border: "rgba(255,255,255,0.10)", textPrimary: "#f4f4f5", textSecondary: "#a1a1aa",
    },
  },
  {
    id: "slate",
    name: "Slate",
    description: "Neutral, enterprise, refined",
    brandLight: {
      primary: "#475569", secondary: "#64748b", accent: "#0ea5e9",
      success: "#16a34a", warning: "#f59e0b", error: "#dc2626", info: "#06b6d4",
    },
    brandDark: {
      primary: "#94a3b8", secondary: "#64748b", accent: "#38bdf8",
      success: "#22c55e", warning: "#fbbf24", error: "#f87171", info: "#22d3ee",
    },
    neutralLight: {
      bg: "#f8fafc", surface: "#f1f5f9", card: "#ffffff",
      border: "#e2e8f0", textPrimary: "#0f172a", textSecondary: "#64748b",
    },
    neutralDark: {
      bg: "#0a0e14", surface: "#141a22", card: "#1a2230",
      border: "rgba(255,255,255,0.10)", textPrimary: "#f1f5f9", textSecondary: "#94a3b8",
    },
  },
  {
    id: "violet",
    name: "Violet",
    description: "Modern, creative, distinctive",
    brandLight: {
      primary: "#7c3aed", secondary: "#8b5cf6", accent: "#a855f7",
      success: "#16a34a", warning: "#f59e0b", error: "#dc2626", info: "#0ea5e9",
    },
    brandDark: {
      primary: "#a78bfa", secondary: "#8b5cf6", accent: "#c084fc",
      success: "#22c55e", warning: "#fbbf24", error: "#f87171", info: "#38bdf8",
    },
    neutralLight: {
      bg: "#faf9fc", surface: "#f4f1f9", card: "#ffffff",
      border: "#e8e3f0", textPrimary: "#1e1535", textSecondary: "#6b7280",
    },
    neutralDark: {
      bg: "#0e0a17", surface: "#15101f", card: "#1c1530",
      border: "rgba(255,255,255,0.10)", textPrimary: "#f4f1f9", textSecondary: "#a1a1aa",
    },
  },
  {
    id: "rose",
    name: "Rose",
    description: "Warm, premium, elegant",
    brandLight: {
      primary: "#e11d48", secondary: "#f43f5e", accent: "#fb7185",
      success: "#16a34a", warning: "#f59e0b", error: "#dc2626", info: "#0ea5e9",
    },
    brandDark: {
      primary: "#fb7185", secondary: "#f43f5e", accent: "#fda4af",
      success: "#22c55e", warning: "#fbbf24", error: "#fca5a5", info: "#38bdf8",
    },
    neutralLight: {
      bg: "#fdfafb", surface: "#f9f1f3", card: "#ffffff",
      border: "#f0e1e5", textPrimary: "#1f1217", textSecondary: "#7c5560",
    },
    neutralDark: {
      bg: "#150a0e", surface: "#1f1217", card: "#27151a",
      border: "rgba(255,255,255,0.10)", textPrimary: "#fdf2f4", textSecondary: "#c4a3ab",
    },
  },
  {
    id: "amber",
    name: "Amber",
    description: "Warm, energetic, confident",
    brandLight: {
      primary: "#d97706", secondary: "#f59e0b", accent: "#fbbf24",
      success: "#16a34a", warning: "#ea580c", error: "#dc2626", info: "#0ea5e9",
    },
    brandDark: {
      primary: "#fbbf24", secondary: "#f59e0b", accent: "#fcd34d",
      success: "#22c55e", warning: "#fb923c", error: "#f87171", info: "#38bdf8",
    },
    neutralLight: {
      bg: "#fdfcf8", surface: "#f8f4e8", card: "#ffffff",
      border: "#ede2c8", textPrimary: "#1f1810", textSecondary: "#82724f",
    },
    neutralDark: {
      bg: "#15110a", surface: "#1f1810", card: "#27201a",
      border: "rgba(255,255,255,0.10)", textPrimary: "#fdf8ec", textSecondary: "#c4b58a",
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    description: "Deep, trustworthy, calm",
    brandLight: {
      primary: "#0284c7", secondary: "#0369a1", accent: "#0ea5e9",
      success: "#16a34a", warning: "#f59e0b", error: "#dc2626", info: "#06b6d4",
    },
    brandDark: {
      primary: "#38bdf8", secondary: "#0ea5e9", accent: "#7dd3fc",
      success: "#22c55e", warning: "#fbbf24", error: "#f87171", info: "#22d3ee",
    },
    neutralLight: {
      bg: "#f7fbfd", surface: "#eef5fa", card: "#ffffff",
      border: "#d9e6f0", textPrimary: "#0c1a26", textSecondary: "#5a7388",
    },
    neutralDark: {
      bg: "#08111a", surface: "#0e1a26", card: "#132331",
      border: "rgba(255,255,255,0.10)", textPrimary: "#eef5fa", textSecondary: "#94a8ba",
    },
  },
];

// ---------------------------------------------------------------------------
// buildPreset — expands a PresetDefinition into full customer + admin configs.
// Centralizes the derivation logic so each preset only needs to define its
// unique brand + neutral colors; all 50+ component colors are derived.
// ---------------------------------------------------------------------------

interface BuiltPreset {
  id: string;
  name: string;
  description: string;
  customer: { light: CustomerThemeColors; dark: CustomerThemeColors };
  admin: { light: AdminThemeColors; dark: AdminThemeColors };
}

function buildCustomerColors(
  brand: BrandPalette,
  neutral: NeutralPalette
): CustomerThemeColors {
  return {
    ...brand,
    background: neutral.bg,
    surface: neutral.surface,
    card: neutral.card,
    border: neutral.border,
    textPrimary: neutral.textPrimary,
    textSecondary: neutral.textSecondary,
    headerBg: neutral.card,
    footerBg: neutral.surface,
    navBg: neutral.card,
    navText: neutral.textPrimary,
    buttonBg: brand.primary,
    buttonHover: darkenHex(brand.primary, 0.12),
    link: brand.primary,
    productCardBg: neutral.card,
    badgeBg: brand.secondary,
    offerBadgeBg: brand.error,
    categoryCardBg: neutral.card,
    brandCardBg: neutral.card,
  };
}

function buildAdminColors(
  brand: BrandPalette,
  neutral: NeutralPalette
): AdminThemeColors {
  return {
    ...brand,
    sidebarBg: neutral.surface,
    sidebarText: neutral.textPrimary,
    sidebarHover: neutral.surface,
    sidebarActive: brand.primary,
    headerBg: neutral.card,
    headerText: neutral.textPrimary,
    cardBg: neutral.card,
    background: neutral.bg,
    analyticsCard: neutral.card,
    tableBg: neutral.card,
    formBg: neutral.card,
    buttonBg: brand.primary,
    border: neutral.border,
    chart1: brand.primary,
    chart2: brand.secondary,
    chart3: brand.accent,
    chart4: brand.warning,
    chart5: brand.info,
  };
}

const PRESETS: BuiltPreset[] = PRESET_DEFINITIONS.map((p) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  customer: {
    light: buildCustomerColors(p.brandLight, p.neutralLight),
    dark: buildCustomerColors(p.brandDark, p.neutralDark),
  },
  admin: {
    light: buildAdminColors(p.brandLight, p.neutralLight),
    dark: buildAdminColors(p.brandDark, p.neutralDark),
  },
}));

// ---------------------------------------------------------------------------
// DEFAULT THEME PROFILES — the project's brand identity (emerald).
// Used as the fallback when no theme is saved AND as the "Restore Defaults"
// target. Derived from PRESETS[0] (Emerald) to guarantee consistency.
// ---------------------------------------------------------------------------

const DEFAULT_CUSTOMER_THEME: CustomerThemeConfig = {
  preset: "emerald",
  light: PRESETS[0].customer.light,
  dark: PRESETS[0].customer.dark,
};

const DEFAULT_ADMIN_THEME: AdminThemeConfig = {
  preset: "emerald",
  light: PRESETS[0].admin.light,
  dark: PRESETS[0].admin.dark,
  buttonStyle: "rounded",
  radius: 12,
};

// ---------------------------------------------------------------------------
// CSS VARIABLE INJECTION — injects (or updates) a <style> tag with CSS
// variable overrides. Light vars go in `:root`, dark vars in `.dark`.
// We use rgb() format for reliable cross-browser overrides of oklch defaults.
// ---------------------------------------------------------------------------

const ADMIN_STYLE_ID = "admin-theme-override";
const CUSTOMER_STYLE_ID = "customer-theme-override";

function buildStyleContent<T extends Record<string, string>>(
  lightColors: T,
  darkColors: T,
  varMap: Record<keyof T, string>,
  extraLightVars: string[] = [],
  extraDarkVars: string[] = []
): string {
  const lightVars = Object.entries(lightColors)
    .map(([key, val]) => `${varMap[key as keyof T]}: ${hexToRgb(val)}`)
    .concat(extraLightVars)
    .join("; ");

  const darkVars = Object.entries(darkColors)
    .map(([key, val]) => `${varMap[key as keyof T]}: ${hexToRgb(val)}`)
    .concat(extraDarkVars)
    .join("; ");

  return `:root { ${lightVars} }\n.dark { ${darkVars} }`;
}

/**
 * Inject (or update) a <style> tag that overrides CSS variables for the
 * admin panel. Applies button radius override too.
 */
export function applyAdminTheme(config: AdminThemeConfig) {
  if (typeof document === "undefined") return;

  let style = document.getElementById(ADMIN_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = ADMIN_STYLE_ID;
    document.head.appendChild(style);
  }

  const radius = config.radius;
  const radiusStr = `${radius}px`;
  const buttonRadius =
    config.buttonStyle === "square" ? "4px"
    : config.buttonStyle === "pill" ? "9999px"
    : radiusStr;

  const extraLight = [
    `--radius: ${radiusStr}`,
    `--radius-sm: ${Math.max(0, radius - 4)}px`,
    `--radius-md: ${Math.max(0, radius - 2)}px`,
    `--radius-lg: ${radiusStr}`,
    `--radius-xl: ${radius + 4}px`,
  ];

  const css = buildStyleContent(
    config.light,
    config.dark,
    ADMIN_CSS_VAR_MAP,
    extraLight
  );

  style.textContent = `${css}
/* Button radius override — applies to all button variants */
[data-slot="button"] { border-radius: ${buttonRadius} !important; }
`;
}

/** Remove the admin theme override (revert to defaults). */
export function removeAdminTheme() {
  if (typeof document === "undefined") return;
  document.getElementById(ADMIN_STYLE_ID)?.remove();
}

/**
 * Inject (or update) a <style> tag that overrides CSS variables for the
 * customer-facing website. Uses `!important` so it reliably wins over the
 * legacy inline ThemeApplier (which sets --primary / --accent inline).
 */
export function applyCustomerTheme(config: CustomerThemeConfig) {
  if (typeof document === "undefined") return;

  let style = document.getElementById(CUSTOMER_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = CUSTOMER_STYLE_ID;
    document.head.appendChild(style);
  }

  // Build with !important to override any legacy inline styles set by the
  // older ThemeApplier (theme.primaryColor / theme.accentColor).
  const lightVars = Object.entries(config.light)
    .map(([key, val]) => {
      const cssVar = CUSTOMER_CSS_VAR_MAP[key as keyof CustomerThemeColors];
      return `${cssVar}: ${hexToRgb(val)} !important`;
    })
    .join("; ");

  const darkVars = Object.entries(config.dark)
    .map(([key, val]) => {
      const cssVar = CUSTOMER_CSS_VAR_MAP[key as keyof CustomerThemeColors];
      return `${cssVar}: ${hexToRgb(val)} !important`;
    })
    .join("; ");

  style.textContent = `:root { ${lightVars} }\n.dark { ${darkVars} }`;
}

/** Remove the customer theme override (revert to defaults). */
export function removeCustomerTheme() {
  if (typeof document === "undefined") return;
  document.getElementById(CUSTOMER_STYLE_ID)?.remove();
}

// ---------------------------------------------------------------------------
// THEME LOADER HOOKS — load saved theme on mount and apply it.
// Each loader is route-scoped: customer loader only runs on `/`, admin
// loader only runs on `/admin`. They don't interfere with each other.
// ---------------------------------------------------------------------------

/**
 * Customer theme loader — runs on the customer site entry point (`/`).
 * Reads `customerTheme` from public settings (no admin auth needed) and
 * applies it. Falls back to defaults if no theme is saved.
 */
export function useCustomerThemeLoader() {
  const { data } = useQuery({
    queryKey: ["public-settings"],
    queryFn: () => api<any>("/api/settings/public"),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    const saved = data?.customerTheme;
    if (saved && typeof saved === "object" && saved.light && saved.dark) {
      applyCustomerTheme({ ...DEFAULT_CUSTOMER_THEME, ...saved });
    }
    // If no saved theme, leave the customer site using the globals.css defaults.
  }, [data?.customerTheme]);
}

/**
 * Admin theme loader — runs on the admin panel entry point (`/admin`).
 * Reads `admin.theme` from the admin settings API and applies it.
 */
export function useAdminThemeLoader() {
  const { data } = useQuery({
    queryKey: ["admin-theme-config"],
    queryFn: () => api<AdminThemeConfig | null>("/api/admin/settings?key=admin.theme"),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (data && typeof data === "object" && (data as any).light && (data as any).dark) {
      applyAdminTheme({ ...DEFAULT_ADMIN_THEME, ...data });
    }
  }, [data]);
}

// ---------------------------------------------------------------------------
// COLOR FIELD — reusable color picker + hex input combo
// ---------------------------------------------------------------------------

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-2">
        <div className="relative shrink-0">
          <input
            type="color"
            value={value.startsWith("#") ? value.slice(0, 7) : "#000000"}
            onChange={(e) => onChange(e.target.value)}
            className="size-9 cursor-pointer rounded-md border border-border/60"
            aria-label={label}
          />
        </div>
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 font-mono text-xs"
          placeholder="#000000"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PRESET CARD — clickable card showing a palette preview
// ---------------------------------------------------------------------------

function PresetCard({
  preset,
  isActive,
  onClick,
}: {
  preset: BuiltPreset;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex flex-col gap-2 rounded-xl border p-3 text-left transition-all",
        isActive
          ? "border-primary ring-2 ring-primary/20 bg-primary/5"
          : "border-border/60 hover:border-primary/40 hover:bg-accent/30"
      )}
    >
      {isActive && (
        <div className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3" />
        </div>
      )}
      {/* Color swatches — 7 brand colors from light mode */}
      <div className="flex gap-1">
        {[
          preset.customer.light.primary,
          preset.customer.light.secondary,
          preset.customer.light.accent,
          preset.customer.light.success,
          preset.customer.light.warning,
          preset.customer.light.error,
          preset.customer.light.info,
        ].map((c, i) => (
          <div
            key={i}
            className="size-6 rounded-md border border-black/5"
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
      <div>
        <div className="text-sm font-semibold">{preset.name}</div>
        <div className="text-[11px] text-muted-foreground">{preset.description}</div>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// COLLAPSIBLE SECTION — color fields grouped by category
// ---------------------------------------------------------------------------

interface ColorSectionDef {
  title: string;
  /** Map of color key → human label */
  fields: Array<{ key: string; label: string }>;
}

const CUSTOMER_SECTIONS: ColorSectionDef[] = [
  {
    title: "Basic Colors",
    fields: [
      { key: "primary", label: "Primary Color" },
      { key: "secondary", label: "Secondary Color" },
      { key: "accent", label: "Accent Color" },
      { key: "success", label: "Success Color" },
      { key: "warning", label: "Warning Color" },
      { key: "error", label: "Error Color" },
      { key: "info", label: "Info Color" },
    ],
  },
  {
    title: "Background Colors",
    fields: [
      { key: "background", label: "Background" },
      { key: "surface", label: "Surface" },
      { key: "card", label: "Card Background" },
      { key: "border", label: "Border" },
    ],
  },
  {
    title: "Text Colors",
    fields: [
      { key: "textPrimary", label: "Text Primary" },
      { key: "textSecondary", label: "Text Secondary" },
    ],
  },
  {
    title: "Header & Footer",
    fields: [
      { key: "headerBg", label: "Header Background" },
      { key: "footerBg", label: "Footer Background" },
    ],
  },
  {
    title: "Navigation",
    fields: [
      { key: "navBg", label: "Navigation Background" },
      { key: "navText", label: "Navigation Text" },
    ],
  },
  {
    title: "Buttons & Links",
    fields: [
      { key: "buttonBg", label: "Button Background" },
      { key: "buttonHover", label: "Button Hover" },
      { key: "link", label: "Link Color" },
    ],
  },
  {
    title: "Card Variants",
    fields: [
      { key: "productCardBg", label: "Product Card" },
      { key: "categoryCardBg", label: "Category Card" },
      { key: "brandCardBg", label: "Brand Card" },
      { key: "badgeBg", label: "Badge Background" },
      { key: "offerBadgeBg", label: "Offer Badge" },
    ],
  },
];

const ADMIN_SECTIONS: ColorSectionDef[] = [
  {
    title: "Basic Colors",
    fields: [
      { key: "primary", label: "Primary Color" },
      { key: "secondary", label: "Secondary Color" },
      { key: "accent", label: "Accent Color" },
      { key: "success", label: "Success Color" },
      { key: "warning", label: "Warning Color" },
      { key: "error", label: "Error Color" },
      { key: "info", label: "Info Color" },
    ],
  },
  {
    title: "Layout Colors",
    fields: [
      { key: "sidebarBg", label: "Sidebar Background" },
      { key: "sidebarText", label: "Sidebar Text" },
      { key: "sidebarHover", label: "Sidebar Hover" },
      { key: "sidebarActive", label: "Sidebar Active" },
      { key: "headerBg", label: "Header Background" },
      { key: "headerText", label: "Header Text" },
      { key: "cardBg", label: "Card Background" },
      { key: "background", label: "Dashboard Background" },
    ],
  },
  {
    title: "Component Colors",
    fields: [
      { key: "analyticsCard", label: "Analytics Card" },
      { key: "tableBg", label: "Table Background" },
      { key: "formBg", label: "Form Background" },
      { key: "buttonBg", label: "Button Background" },
      { key: "border", label: "Border Color" },
    ],
  },
  {
    title: "Chart Colors",
    fields: [
      { key: "chart1", label: "Chart Color 1" },
      { key: "chart2", label: "Chart Color 2" },
      { key: "chart3", label: "Chart Color 3" },
      { key: "chart4", label: "Chart Color 4" },
      { key: "chart5", label: "Chart Color 5" },
    ],
  },
];

function ColorSection({
  section,
  colors,
  mode,
  onColorChange,
  defaultOpen = true,
}: {
  section: ColorSectionDef;
  colors: Record<string, string>;
  mode: "light" | "dark";
  onColorChange: (mode: "light" | "dark", key: string, value: string) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="admin-card">
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer select-none pb-3 transition-colors hover:bg-accent/30">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold">{section.title}</CardTitle>
                <p className="text-[11px] text-muted-foreground">
                  {section.fields.length} colors · {mode} mode
                </p>
              </div>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  open && "rotate-180"
                )}
              />
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {section.fields.map(({ key, label }) => (
                <ColorField
                  key={key}
                  label={label}
                  value={colors[key] ?? "#000000"}
                  onChange={(v) => onColorChange(mode, key, v)}
                />
              ))}
            </div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

// ---------------------------------------------------------------------------
// BUTTON STYLE SELECTOR (admin only)
// ---------------------------------------------------------------------------

const BUTTON_STYLES = [
  { id: "rounded" as const, label: "Rounded", icon: Layout },
  { id: "square" as const, label: "Square", icon: Square },
  { id: "pill" as const, label: "Pill", icon: PillIcon },
];

// ---------------------------------------------------------------------------
// MODE TOGGLE — Light / Dark switch for color editing
// ---------------------------------------------------------------------------

function ModeToggle({
  mode,
  onChange,
}: {
  mode: "light" | "dark";
  onChange: (m: "light" | "dark") => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-border/60 p-0.5">
      <button
        type="button"
        onClick={() => onChange("light")}
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
          mode === "light" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        )}
      >
        <Sun className="size-3" /> Light
      </button>
      <button
        type="button"
        onClick={() => onChange("dark")}
        className={cn(
          "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
          mode === "dark" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        )}
      >
        <Moon className="size-3" /> Dark
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CUSTOMER THEME TAB — manages `customer.theme`
// ---------------------------------------------------------------------------

function CustomerThemeTab() {
  const qc = useQueryClient();
  const [config, setConfig] = useState<CustomerThemeConfig>(DEFAULT_CUSTOMER_THEME);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const skipApplyRef = useRef(true);

  const { data: saved } = useQuery({
    queryKey: ["customer-theme-config"],
    queryFn: () => api.get<CustomerThemeConfig | null>("/api/admin/settings?key=customer.theme"),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (saved && typeof saved === "object" && (saved as any).light && (saved as any).dark) {
      setConfig({ ...DEFAULT_CUSTOMER_THEME, ...saved });
    }
    setLoading(false);
  }, [saved]);

  // Real-time preview — apply as the user edits.
  useEffect(() => {
    if (skipApplyRef.current) {
      skipApplyRef.current = false;
      return;
    }
    applyCustomerTheme(config);
  }, [config]);

  const updateColor = useCallback(
    (m: "light" | "dark", key: string, value: string) => {
      setConfig((prev) => ({
        ...prev,
        [m]: { ...prev[m], [key]: value },
      }));
    },
    []
  );

  const applyPreset = useCallback((presetId: string) => {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setConfig((prev) => ({
      ...prev,
      preset: presetId,
      light: { ...preset.customer.light },
      dark: { ...preset.customer.dark },
    }));
    toast.success(`Applied "${preset.name}" palette to Customer Website`);
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    const r = await run(
      () => api.put("/api/admin/settings", { settings: { "customer.theme": config } }),
      { success: "Customer theme saved", error: "Failed to save customer theme" }
    );
    setSaving(false);
    if (r) {
      qc.invalidateQueries({ queryKey: ["customer-theme-config"] });
      // Public settings cache must also be invalidated so the customer site
      // picks up the new theme on next load.
      qc.invalidateQueries({ queryKey: ["public-settings"] });
    }
  }, [config, qc]);

  const handleReset = useCallback(() => {
    setConfig(DEFAULT_CUSTOMER_THEME);
    applyCustomerTheme(DEFAULT_CUSTOMER_THEME);
    toast.info("Customer theme reset to defaults (not saved)");
  }, []);

  if (loading) {
    return (
      <Card className="admin-card">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  const activePreset = PRESETS.find((p) => p.id === config.preset);
  const colors = config[mode] as Record<string, string>;

  return (
    <div className="space-y-4">
      {/* Preset Palettes */}
      <Card className="admin-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="size-4 text-primary" />
            Preset Palettes
          </CardTitle>
          <CardDescription>
            Curated palettes that work in both Light & Dark mode. Shared with the Admin theme.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {PRESETS.map((preset) => (
              <PresetCard
                key={preset.id}
                preset={preset}
                isActive={config.preset === preset.id}
                onClick={() => applyPreset(preset.id)}
              />
            ))}
          </div>
          {activePreset && (
            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="bg-primary/5">
                Active: {activePreset.name}
              </Badge>
              <span>{activePreset.description}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Custom Colors */}
      <Card className="admin-card">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Custom Colors</CardTitle>
              <CardDescription>
                Fine-tune individual colors. Changes apply instantly to the customer website preview.
              </CardDescription>
            </div>
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Showing <span className="font-medium text-foreground">{mode}</span> mode colors. Toggle above to edit dark mode.
          </p>
        </CardContent>
      </Card>

      {/* Color Sections (collapsible) */}
      {CUSTOMER_SECTIONS.map((section, i) => (
        <ColorSection
          key={section.title}
          section={section}
          colors={colors}
          mode={mode}
          onColorChange={updateColor}
          defaultOpen={i < 2}
        />
      ))}

      {/* Action Bar — scoped to customer theme only */}
      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-xl border border-border/60 bg-background/95 p-3 shadow-premium-lg backdrop-blur-md">
        <Button variant="outline" onClick={handleReset} disabled={saving} className="gap-1.5">
          <RotateCcw className="size-3.5" />
          Restore Defaults
        </Button>
        <Button onClick={handleSave} disabled={saving} className="gap-1.5">
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
          Save Customer Theme
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ADMIN THEME TAB — manages `admin.theme` (expanded)
// ---------------------------------------------------------------------------

function AdminThemeTab() {
  const qc = useQueryClient();
  const [config, setConfig] = useState<AdminThemeConfig>(DEFAULT_ADMIN_THEME);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const skipApplyRef = useRef(true);

  const { data: saved } = useQuery({
    queryKey: ["admin-theme-config"],
    queryFn: () => api.get<AdminThemeConfig | null>("/api/admin/settings?key=admin.theme"),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (saved && typeof saved === "object" && (saved as any).light && (saved as any).dark) {
      // Merge with defaults to fill in any missing fields (back-compat with
      // older 6-color admin theme configs from Phase 44.3).
      setConfig({ ...DEFAULT_ADMIN_THEME, ...saved });
    }
    setLoading(false);
  }, [saved]);

  useEffect(() => {
    if (skipApplyRef.current) {
      skipApplyRef.current = false;
      return;
    }
    applyAdminTheme(config);
  }, [config]);

  const updateColor = useCallback(
    (m: "light" | "dark", key: string, value: string) => {
      setConfig((prev) => ({
        ...prev,
        [m]: { ...prev[m], [key]: value },
      }));
    },
    []
  );

  const update = useCallback((path: string, value: any) => {
    setConfig((prev) => ({ ...prev, [path]: value }));
  }, []);

  const applyPreset = useCallback((presetId: string) => {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setConfig((prev) => ({
      ...prev,
      preset: presetId,
      light: { ...preset.admin.light },
      dark: { ...preset.admin.dark },
    }));
    toast.success(`Applied "${preset.name}" palette to Admin Panel`);
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    const r = await run(
      () => api.put("/api/admin/settings", { settings: { "admin.theme": config } }),
      { success: "Admin theme saved", error: "Failed to save admin theme" }
    );
    setSaving(false);
    if (r) {
      qc.invalidateQueries({ queryKey: ["admin-theme-config"] });
    }
  }, [config, qc]);

  const handleReset = useCallback(() => {
    setConfig(DEFAULT_ADMIN_THEME);
    applyAdminTheme(DEFAULT_ADMIN_THEME);
    toast.info("Admin theme reset to defaults (not saved)");
  }, []);

  if (loading) {
    return (
      <Card className="admin-card">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  const activePreset = PRESETS.find((p) => p.id === config.preset);
  const colors = config[mode] as Record<string, string>;

  return (
    <div className="space-y-4">
      {/* Preset Palettes */}
      <Card className="admin-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="size-4 text-primary" />
            Preset Palettes
          </CardTitle>
          <CardDescription>
            Curated palettes that work in both Light & Dark mode. Shared with the Customer theme.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {PRESETS.map((preset) => (
              <PresetCard
                key={preset.id}
                preset={preset}
                isActive={config.preset === preset.id}
                onClick={() => applyPreset(preset.id)}
              />
            ))}
          </div>
          {activePreset && (
            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="bg-primary/5">
                Active: {activePreset.name}
              </Badge>
              <span>{activePreset.description}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Custom Colors header */}
      <Card className="admin-card">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Custom Colors</CardTitle>
              <CardDescription>
                Fine-tune individual colors. Changes apply instantly to this admin panel.
              </CardDescription>
            </div>
            <ModeToggle mode={mode} onChange={setMode} />
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">
            Showing <span className="font-medium text-foreground">{mode}</span> mode colors. Toggle above to edit dark mode.
          </p>
        </CardContent>
      </Card>

      {/* Color Sections (collapsible) */}
      {ADMIN_SECTIONS.map((section, i) => (
        <ColorSection
          key={section.title}
          section={section}
          colors={colors}
          mode={mode}
          onColorChange={updateColor}
          defaultOpen={i < 2}
        />
      ))}

      {/* UI Elements — Button Style & Border Radius (admin only) */}
      <Card className="admin-card">
        <CardHeader>
          <CardTitle className="text-base">UI Elements</CardTitle>
          <CardDescription>Button shape and corner rounding (admin only).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label className="text-xs font-medium text-muted-foreground">Button Style</Label>
            <div className="flex gap-2">
              {BUTTON_STYLES.map((bs) => (
                <button
                  key={bs.id}
                  type="button"
                  onClick={() => update("buttonStyle", bs.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                    config.buttonStyle === bs.id
                      ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/20"
                      : "border-border/60 hover:border-primary/40 hover:bg-accent/30"
                  )}
                >
                  <bs.icon className="size-4" />
                  {bs.label}
                </button>
              ))}
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium text-muted-foreground">Border Radius</Label>
              <Badge variant="outline" className="font-mono">{config.radius}px</Badge>
            </div>
            <input
              type="range"
              min={0}
              max={20}
              step={1}
              value={config.radius}
              onChange={(e) => update("radius", parseInt(e.target.value))}
              className="w-full accent-primary"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Sharp (0px)</span>
              <span>Default (12px)</span>
              <span>Round (20px)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Action Bar — scoped to admin theme only */}
      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-xl border border-border/60 bg-background/95 p-3 shadow-premium-lg backdrop-blur-md">
        <Button variant="outline" onClick={handleReset} disabled={saving} className="gap-1.5">
          <RotateCcw className="size-3.5" />
          Restore Defaults
        </Button>
        <Button onClick={handleSave} disabled={saving} className="gap-1.5">
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
          Save Admin Theme
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MAIN COMPONENT — ThemeManagementPanel (alias: AdminThemePanel for back-compat)
// Two tabs: Customer Website | Admin Panel
// ---------------------------------------------------------------------------

export function ThemeManagementPanel() {
  const [tab, setTab] = useState<"customer" | "admin">("customer");

  return (
    <div className="space-y-4">
      {/* Intro card explaining the dual-profile system */}
      <Card className="admin-card bg-premium-gradient">
        <CardContent className="flex items-start gap-3 p-4">
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <PaletteIcon className="size-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">Dual-Profile Theme Management</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              The customer website and admin panel now have <strong>independent</strong> theme
              profiles. Switch tabs below to manage each one separately. Each profile saves
              to its own database key and applies only on its own route.
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
              <Badge variant="outline" className="bg-background/60">
                <ShoppingBag className="mr-1 size-3" />
                customer.theme → /
              </Badge>
              <Badge variant="outline" className="bg-background/60">
                <ShieldCheck className="mr-1 size-3" />
                admin.theme → /admin
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "customer" | "admin")}>
        <TabsList className="grid w-full grid-cols-2 sm:w-auto">
          <TabsTrigger value="customer" className="gap-1.5">
            <ShoppingBag className="size-3.5" />
            Customer Website
          </TabsTrigger>
          <TabsTrigger value="admin" className="gap-1.5">
            <ShieldCheck className="size-3.5" />
            Admin Panel
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customer" className="mt-4">
          <CustomerThemeTab />
        </TabsContent>

        <TabsContent value="admin" className="mt-4">
          <AdminThemeTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * Backward-compatibility export — SettingsView imports `AdminThemePanel`.
 * The component now manages both profiles via internal tabs.
 */
export const AdminThemePanel = ThemeManagementPanel;
