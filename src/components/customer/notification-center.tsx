// ============================================================================
// File: src/components/customer/notification-center.tsx
// Purpose: Customer-facing notification bell + dropdown. Shows in the header
//          for logged-in customers. Renders a Popover dropdown on desktop and
//          a full-width Sheet on mobile. Polls the unread count every 30s via
//          TanStack Query so the badge stays fresh. Tapping a notification
//          marks it read, fires a click event (for analytics), and navigates
//          to the notification's deepLink/ctaUrl. "Mark all read" and "View
//          all" actions are surfaced in the panel header/footer.
// Role: Primary in-app notification surface for the customer SPA.
// ============================================================================

"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  ChevronRight,
  Package,
  Truck,
  CheckCircle,
  XCircle,
  Tag,
  Zap,
  Sparkles,
  Gift,
  HeartPulse,
  Clock,
  Pill,
  FileText,
  Eye,
  ShoppingCart,
  PartyPopper,
  RefreshCw,
  PackageCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useUI, type CustomerView } from "@/lib/store";
import { useIsMobile } from "@/hooks/use-mobile";
import { useCallback, useMemo, useState } from "react";
import {
  api,
  qk,
  AppNotificationItem,
  AppNotificationsListResponse,
  AppUnreadCountResponse,
} from "./api";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

// ---------------------------------------------------------------------------
// Icon mapping — translates the lucide icon *name string* stored on each
// AppNotification (e.g. "Package", "Truck") into the actual LucideIcon
// component. Falls back to `Bell` for unknown/missing names. Tints use the
// emerald accent family (per project standard) with category-aware variants
// for promotional / urgent items.
// ---------------------------------------------------------------------------

const NOTIFICATION_ICONS: Record<string, { icon: LucideIcon; tint: string }> = {
  Package:       { icon: Package,       tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  PackageCheck:  { icon: PackageCheck,  tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  Truck:         { icon: Truck,         tint: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" },
  CheckCircle:   { icon: CheckCircle,   tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  XCircle:       { icon: XCircle,       tint: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" },
  Tag:           { icon: Tag,           tint: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  Zap:           { icon: Zap,           tint: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  Sparkles:      { icon: Sparkles,      tint: "bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300" },
  Gift:          { icon: Gift,          tint: "bg-pink-100 text-pink-700 dark:bg-pink-950/40 dark:text-pink-300" },
  HeartPulse:    { icon: HeartPulse,    tint: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" },
  Clock:         { icon: Clock,         tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  Pill:          { icon: Pill,          tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  FileText:      { icon: FileText,      tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  Eye:           { icon: Eye,           tint: "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300" },
  ShoppingCart:  { icon: ShoppingCart,  tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  PartyPopper:   { icon: PartyPopper,   tint: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  RefreshCw:     { icon: RefreshCw,     tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  Bell:          { icon: Bell,          tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
};

const DEFAULT_ICON = { icon: Bell, tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" };

function getIconConfig(name: string | null) {
  if (!name) return DEFAULT_ICON;
  return NOTIFICATION_ICONS[name] ?? DEFAULT_ICON;
}

// ---------------------------------------------------------------------------
// Deep-link resolver — the templates store URLs like `/?view=orders`,
// `/?view=shop`, `/?view=contact`, `/?view=prescriptions`,
// `/?view=manual-requests`, `/?view=health-tips`. The customer SPA uses
// hash-based navigation (`#v=orders`), so we convert the legacy `view=`
// query param into a `CustomerView` object. Unknown / missing views fall
// back to `home`. An absolute URL with no `view` param also falls back home.
// ---------------------------------------------------------------------------

function resolveDeepLink(link: string | null): CustomerView | null {
  if (!link) return null;
  try {
    // Allow either a path-only string (`/?view=orders`) or a full URL.
    const url = link.startsWith("http")
      ? new URL(link)
      : new URL(link, typeof window !== "undefined" ? window.location.origin : "http://localhost");
    const view = url.searchParams.get("view");
    switch (view) {
      case "home":           return { name: "home" };
      case "shop":           return { name: "shop" };
      case "cart":           return { name: "cart" };
      case "orders":         return { name: "orders" };
      case "account":        return { name: "account" };
      case "profile":        return { name: "profile" };
      case "addresses":      return { name: "addresses" };
      case "wishlist":       return { name: "wishlist" };
      case "prescriptions":
      case "prescription":   return { name: "prescription" };
      case "manual-requests":
      case "manual-request": return { name: "manual-request" };
      case "contact":        return { name: "contact" };
      case "about":          return { name: "about" };
      case "categories":     return { name: "categories" };
      case "compare":        return { name: "compare" };
      case "bundles":        return { name: "bundles" };
      case "stock-alerts":   return { name: "stock-alerts" };
      case "reminders":      return { name: "reminders" };
      case "health-tip":
      case "health-tips":    return { name: "home" }; // no list view; land on home
      default:               return { name: "home" };
    }
  } catch {
    return { name: "home" };
  }
}

// ---------------------------------------------------------------------------
// Shared list rendering — used by both the desktop Popover and the mobile
// Sheet so the notification rows look identical across form factors.
// ---------------------------------------------------------------------------

interface NotificationRowProps {
  notification: AppNotificationItem;
  onClick: (n: AppNotificationItem) => void;
}

function NotificationRow({ notification: n, onClick }: NotificationRowProps) {
  const cfg = getIconConfig(n.icon);
  const Icon = cfg.icon;
  return (
    <button
      type="button"
      onClick={() => onClick(n)}
      className={cn(
        "flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-accent/50",
        !n.isRead ? "bg-emerald-50/60 dark:bg-emerald-950/20" : "bg-card"
      )}
    >
      <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", cfg.tint)}>
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-1.5">
          <p
            className={cn(
              "line-clamp-1 text-sm",
              !n.isRead ? "font-semibold text-foreground" : "font-medium text-foreground/90"
            )}
          >
            {n.title}
          </p>
          {!n.isRead && (
            <span
              aria-label="Unread"
              className="mt-1 size-2 shrink-0 rounded-full bg-rose-500"
            />
          )}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
          {n.shortMessage}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
            {timeAgo(n.createdAt)}
          </p>
          {n.category === "promotional" && (
            <span className="rounded-full bg-amber-100 px-1.5 py-px text-[9px] font-semibold uppercase text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              Promo
            </span>
          )}
          {n.priority === "urgent" && (
            <span className="rounded-full bg-rose-100 px-1.5 py-px text-[9px] font-semibold uppercase text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              Urgent
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Empty state — premium look matching the rest of the customer SPA. Rendered
// inside both the Popover and the Sheet so customers always see a friendly
// message when there are no notifications yet.
// ---------------------------------------------------------------------------

function NotificationEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="relative mb-3 flex size-14 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-emerald-400/15 animate-ping" />
        <div className="relative flex size-12 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30">
          <Bell className="size-6" strokeWidth={1.75} />
        </div>
      </div>
      <p className="text-sm font-semibold text-foreground">You&apos;re all caught up</p>
      <p className="mt-1 max-w-[220px] text-xs leading-relaxed text-muted-foreground">
        Order updates, offers, and refill reminders will appear here.
      </p>
    </div>
  );
}

// ===========================================================================
// Main component
// ===========================================================================

export function NotificationCenter() {
  const navigate = useUI((s) => s.navigate);
  const qc = useQueryClient();
  const isMobile = useIsMobile();

  // Single source of truth for whether the dropdown/sheet is open. We keep it
  // as one state because only one surface renders at a time (mobile → Sheet,
  // desktop → Popover) and the row click handler closes whichever is open.
  const [open, setOpen] = useState(false);

  // Poll unread count every 30s — always enabled while the customer is logged
  // in (the parent Header gates this component on `{customer && ...}`). This
  // is what makes the bell badge update in near-real-time without reopening
  // the dropdown.
  const { data: unreadData } = useQuery({
    queryKey: qk.notificationsUnreadCount,
    queryFn: () => api.get<AppUnreadCountResponse>("/api/notifications/unread-count"),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
  const unreadCount = unreadData?.unreadCount ?? 0;

  // Fetch the recent list ONLY when the panel is open — avoids hammering the
  // backend on every customer page load. The list query also returns the
  // latest unreadCount, so we use it to keep the badge in sync after
  // mark-read / mark-all-read.
  const { data: listData, isLoading: listLoading } = useQuery({
    queryKey: qk.notificationsList,
    queryFn: () => api.get<AppNotificationsListResponse>("/api/notifications/list?limit=10"),
    enabled: open,
    staleTime: 10_000,
  });

  const notifications = useMemo(
    () => listData?.items ?? [],
    [listData?.items]
  );
  const total = listData?.total ?? 0;

  // ---- Mutation helpers --------------------------------------------------

  const invalidateAll = useCallback(() => {
    qc.invalidateQueries({ queryKey: qk.notificationsUnreadCount });
    qc.invalidateQueries({ queryKey: qk.notificationsList });
  }, [qc]);

  // Mark a single notification read + record the click event for analytics.
  // Both calls are fire-and-forget with silent error handling so a flaky
  // network doesn't block the customer from navigating.
  const handleNotificationClick = useCallback(
    (n: AppNotificationItem) => {
      setOpen(false);
      // Fire both requests in parallel without awaiting — navigation should
      // feel instant.
      if (!n.isRead) {
        api
          .post("/api/notifications/mark-read", { notificationId: n.id })
          .catch(() => {});
      }
      if (!n.isClicked) {
        api
          .post("/api/notifications/click", { notificationId: n.id })
          .catch(() => {});
      }
      invalidateAll();

      // Resolve deep link — prefer ctaUrl, fall back to deepLink, then home.
      const target = resolveDeepLink(n.ctaUrl) ?? resolveDeepLink(n.deepLink) ?? { name: "home" };
      navigate(target);
    },
    [invalidateAll, navigate]
  );

  const handleMarkAllRead = useCallback(async () => {
    try {
      await api.post("/api/notifications/mark-all-read", {});
      invalidateAll();
    } catch {
      // Silent — badge will reconcile on next poll.
    }
  }, [invalidateAll]);

  const handleViewAll = useCallback(() => {
    setOpen(false);
    navigate({ name: "notifications" });
  }, [navigate]);

  // ---- Render helpers ----------------------------------------------------

  const BellTrigger = (
    <Button
      variant="ghost"
      size="icon"
      className="relative"
      aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
    >
      <Bell className="size-5" />
      {unreadCount > 0 && (
        <motion.span
          key={unreadCount}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 25 }}
          className="absolute -right-0.5 -top-0.5 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-sm shadow-rose-500/40"
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </motion.span>
      )}
    </Button>
  );

  const PanelHeader = (
    <div className="flex items-center justify-between gap-2 border-b border-border/60 p-3">
      <div className="flex items-center gap-2">
        <Bell className="size-4 text-emerald-600" />
        <span className="text-sm font-semibold">Notifications</span>
        {unreadCount > 0 && (
          <Badge
            variant="secondary"
            className="bg-rose-100 text-rose-700 text-[10px] dark:bg-rose-950/40 dark:text-rose-300"
          >
            {unreadCount} unread
          </Badge>
        )}
      </div>
      {unreadCount > 0 && (
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1 text-xs text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
          onClick={handleMarkAllRead}
        >
          <CheckCheck className="size-3.5" />
          Mark all read
        </Button>
      )}
    </div>
  );

  const PanelBody = (
    <div
      className={cn(
        "max-h-[60vh] overflow-y-auto",
        "[&::-webkit-scrollbar]:w-1.5",
        "[&::-webkit-scrollbar-track]:bg-transparent",
        "[&::-webkit-scrollbar-thumb]:rounded-full",
        "[&::-webkit-scrollbar-thumb]:bg-border",
        "[&::-webkit-scrollbar-thumb:hover]:bg-muted-foreground/40"
      )}
    >
      {listLoading && notifications.length === 0 ? (
        <div className="space-y-2 p-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-start gap-3 p-2">
              <div className="size-9 shrink-0 animate-pulse rounded-lg bg-accent" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-2/3 animate-pulse rounded bg-accent" />
                <div className="h-2.5 w-full animate-pulse rounded bg-accent" />
                <div className="h-2 w-1/3 animate-pulse rounded bg-accent" />
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <NotificationEmptyState />
      ) : (
        <div className="divide-y divide-border/60">
          {notifications.map((n) => (
            <NotificationRow key={n.id} notification={n} onClick={handleNotificationClick} />
          ))}
        </div>
      )}
    </div>
  );

  const PanelFooter =
    total > 0 ? (
      <div className="border-t border-border/60 p-1.5">
        <button
          type="button"
          onClick={handleViewAll}
          className="flex w-full items-center justify-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
        >
          View all notifications
          <ChevronRight className="size-4" />
        </button>
        <p className="px-3 pb-1 text-center text-[10px] text-muted-foreground/70">
          Updates automatically every 30 seconds
        </p>
      </div>
    ) : null;

  // ---- Mobile: full-width right-side Sheet -------------------------------
  // The Sheet slides in from the right and is constrained to sm:max-w-sm
  // (per the shadcn sheet component). Header/body/footer mirror the desktop
  // Popover so the UX is consistent.

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{BellTrigger}</SheetTrigger>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-sm">
          <SheetHeader className="space-y-0 p-0">
            <SheetTitle className="sr-only">Notifications</SheetTitle>
            {PanelHeader}
          </SheetHeader>
          <div className="flex-1 overflow-hidden">{PanelBody}</div>
          {PanelFooter}
        </SheetContent>
      </Sheet>
    );
  }

  // ---- Desktop: Popover dropdown -----------------------------------------
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{BellTrigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-80 p-0 sm:w-96"
      >
        {PanelHeader}
        {PanelBody}
        {PanelFooter}
      </PopoverContent>
    </Popover>
  );
}
