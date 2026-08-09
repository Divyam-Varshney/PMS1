// ============================================================================
// File: src/components/customer/notifications-view.tsx
// Purpose: Full-page "Notifications" view — reached via the "View all
//          notifications" link in the bell dropdown. Lists all in-app
//          notifications (newest first) with mark-read / mark-all-read
//          actions and the same deep-link navigation as the bell dropdown.
//          Requires an authenticated customer (auto-redirects to login).
// Role: Companion surface to NotificationCenter — same data, fuller layout.
// ============================================================================

"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bell,
  CheckCheck,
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
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { useUI } from "@/lib/store";
import { useRequireAuth } from "./use-require-auth";
import {
  api,
  qk,
  AppNotificationItem,
  AppNotificationsListResponse,
} from "./api";
import { timeAgo, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// ---------------------------------------------------------------------------
// Icon mapping — kept in sync with notification-center.tsx. (Duplicated rather
// than extracted to a shared module to keep this view self-contained and
// avoid coupling to the bell component's private helpers.)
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
// Deep-link resolver — mirrors notification-center.tsx. Converts the legacy
// `?view=` query param URLs stored on templates into a CustomerView object.
// ---------------------------------------------------------------------------

function resolveDeepLink(link: string | null) {
  if (!link) return null;
  try {
    const url = link.startsWith("http")
      ? new URL(link)
      : new URL(link, typeof window !== "undefined" ? window.location.origin : "http://localhost");
    const view = url.searchParams.get("view");
    switch (view) {
      case "home":           return { name: "home" as const };
      case "shop":           return { name: "shop" as const };
      case "cart":           return { name: "cart" as const };
      case "orders":         return { name: "orders" as const };
      case "account":        return { name: "account" as const };
      case "profile":        return { name: "profile" as const };
      case "addresses":      return { name: "addresses" as const };
      case "wishlist":       return { name: "wishlist" as const };
      case "prescriptions":
      case "prescription":   return { name: "prescription" as const };
      case "manual-requests":
      case "manual-request": return { name: "manual-request" as const };
      case "contact":        return { name: "contact" as const };
      case "about":          return { name: "about" as const };
      case "categories":     return { name: "categories" as const };
      case "compare":        return { name: "compare" as const };
      case "bundles":        return { name: "bundles" as const };
      case "stock-alerts":   return { name: "stock-alerts" as const };
      case "reminders":      return { name: "reminders" as const };
      case "health-tip":
      case "health-tips":
      default:               return { name: "home" as const };
    }
  } catch {
    return { name: "home" as const };
  }
}

// ===========================================================================
// View
// ===========================================================================

export function NotificationsView() {
  const { customer, isLoading } = useRequireAuth();
  const navigate = useUI((s) => s.navigate);
  const back = useUI((s) => s.back);
  const qc = useQueryClient();

  // Full list — fetch up to 50 most recent (the API caps at 50). Auto-refresh
  // every 30s so newly arrived notifications show up without a manual reload,
  // matching the bell's polling cadence.
  const { data, isLoading: listLoading } = useQuery({
    queryKey: qk.notificationsList,
    queryFn: () =>
      api.get<AppNotificationsListResponse>("/api/notifications/list?limit=50"),
    enabled: !!customer,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const notifications = useMemo(() => data?.items ?? [], [data?.items]);
  const total = data?.total ?? 0;
  const unreadCount = data?.unreadCount ?? 0;

  const invalidateAll = useCallback(() => {
    qc.invalidateQueries({ queryKey: qk.notificationsList });
    qc.invalidateQueries({ queryKey: qk.notificationsUnreadCount });
  }, [qc]);

  const handleClick = useCallback(
    (n: AppNotificationItem) => {
      if (!n.isRead) {
        api.post("/api/notifications/mark-read", { notificationId: n.id }).catch(() => {});
      }
      if (!n.isClicked) {
        api.post("/api/notifications/click", { notificationId: n.id }).catch(() => {});
      }
      invalidateAll();
      const target =
        resolveDeepLink(n.ctaUrl) ?? resolveDeepLink(n.deepLink) ?? { name: "home" as const };
      navigate(target);
    },
    [invalidateAll, navigate]
  );

  const handleMarkAllRead = useCallback(async () => {
    try {
      await api.post("/api/notifications/mark-all-read", {});
      invalidateAll();
      toast.success("All notifications marked as read");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to mark all as read");
    }
  }, [invalidateAll]);

  if (isLoading || listLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="size-9 animate-pulse rounded-md bg-accent" />
          <div className="space-y-1.5">
            <div className="h-6 w-44 animate-pulse rounded bg-accent" />
            <div className="h-3 w-32 animate-pulse rounded bg-accent" />
          </div>
        </div>
        {[1, 2, 3, 4, 5].map((i) => (
          <Card key={i} className="mb-3 h-20 animate-pulse bg-accent" />
        ))}
      </div>
    );
  }

  if (!customer) return null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      {/* Header — back button, title, mark-all-read */}
      <div className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={back} aria-label="Go back">
          <ArrowLeft className="size-5" />
        </Button>
        <div className="flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Bell className="size-6 text-emerald-600" /> Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            {total > 0
              ? `${total} total · ${unreadCount} unread`
              : "Order updates, offers, and refill reminders will appear here."}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
            onClick={handleMarkAllRead}
          >
            <CheckCheck className="size-4" /> Mark all read
          </Button>
        )}
      </div>

      {/* Empty state — premium EmptyState component */}
      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Order updates, exclusive offers, and refill reminders will show up here as you shop."
          action={
            <Button onClick={() => navigate({ name: "shop" })} className="gap-1.5">
              Start shopping
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => {
            const cfg = getIconConfig(n.icon);
            const Icon = cfg.icon;
            return (
              <Card
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => handleClick(n)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleClick(n);
                  }
                }}
                className={cn(
                  "group cursor-pointer border-border/60 p-3 transition-all hover:border-emerald-300/60 hover:shadow-md hover:shadow-emerald-500/5",
                  !n.isRead && "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20"
                )}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      cfg.tint
                    )}
                  >
                    <Icon className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          "text-sm",
                          !n.isRead ? "font-semibold text-foreground" : "font-medium text-foreground/90"
                        )}
                      >
                        {n.title}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {n.category === "promotional" && (
                          <Badge
                            variant="secondary"
                            className="bg-amber-100 text-[9px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            Promo
                          </Badge>
                        )}
                        {n.priority === "urgent" && (
                          <Badge
                            variant="secondary"
                            className="bg-rose-100 text-[9px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                          >
                            Urgent
                          </Badge>
                        )}
                        {!n.isRead && (
                          <span
                            aria-label="Unread"
                            className="size-2 rounded-full bg-rose-500"
                          />
                        )}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {n.shortMessage}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
                        <span title={formatDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</span>
                      </p>
                      {n.ctaLabel && (
                        <span className="text-[11px] font-semibold text-emerald-700 opacity-0 transition-opacity group-hover:opacity-100 dark:text-emerald-300">
                          {n.ctaLabel} →
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
