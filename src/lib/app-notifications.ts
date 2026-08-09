// ============================================================================
// File: src/lib/app-notifications.ts
// Purpose: Central in-app notification service for PMS.
//   - sendAppNotification() — send to one customer (transactional or promo)
//   - broadcastAppNotification() — send to all eligible customers
//   - sendToCustomers() — send to a list of customer IDs
//   - renderTemplate() — replace {{variables}} in title/body/description
//   - getOrCreatePreference() — ensure a customer has a preference row
//   - Scheduled notifications are sent when their scheduledFor time passes
//
// Notifications are stored in the AppNotification table with full lifecycle:
//   pending → sent (delivered in-app) → isRead → isClicked
//
// Customers can disable notifications via AppNotificationPreference.
// Per-template disable is via AppNotificationTemplate.isEnabled.
// ============================================================================

import { db } from "@/lib/db";
import { DEFAULT_APP_NOTIF_TEMPLATES } from "@/lib/app-notif-templates";

// ----------------------------------------------------------------------------
// Types
// ----------------------------------------------------------------------------

export interface NotifVariables {
  [key: string]: string | number | undefined;
}

export interface SendNotifOptions {
  customerId: string;
  templateKey: string;
  variables?: NotifVariables;
  metadata?: Record<string, unknown>;
  scheduledFor?: Date;
}

export interface BroadcastOptions {
  templateKey: string;
  variables?: NotifVariables;
  metadata?: Record<string, unknown>;
  scheduledFor?: Date;
  category?: "transactional" | "promotional" | "system";
}

// ----------------------------------------------------------------------------
// Template rendering — replace {{var}} placeholders
// ----------------------------------------------------------------------------

export function renderTemplate(text: string, vars: NotifVariables): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = vars[key];
    return val !== undefined ? String(val) : `{{${key}}}`;
  });
}

// ----------------------------------------------------------------------------
// Ensure the default templates exist in the DB (idempotent — called on first
// API hit). This avoids needing a separate seed step.
// ----------------------------------------------------------------------------

let templatesSeeded = false;

export async function ensureTemplatesSeeded(): Promise<void> {
  if (templatesSeeded) return;
  try {
    const existing = await db.appNotificationTemplate.count();
    if (existing === 0) {
      await db.appNotificationTemplate.createMany({
        data: DEFAULT_APP_NOTIF_TEMPLATES.map((t) => ({
          key: t.key,
          name: t.name,
          title: t.title,
          shortMessage: t.shortMessage,
          description: t.description || null,
          icon: t.icon || null,
          bannerImage: t.bannerImage || null,
          deepLink: t.deepLink || null,
          ctaLabel: t.ctaLabel || null,
          ctaUrl: t.ctaUrl || null,
          variables: JSON.stringify(t.variables || []),
          category: t.category || "transactional",
          priority: t.priority || "normal",
          isEnabled: true,
          isAutoSend: t.isAutoSend !== false,
        })),
      });
      console.log(
        `[app-notifications] seeded ${DEFAULT_APP_NOTIF_TEMPLATES.length} default templates`
      );
    }
    templatesSeeded = true;
  } catch (err) {
    console.error("[app-notifications] seed failed:", err);
    templatesSeeded = true; // don't retry on every call
  }
}

// ----------------------------------------------------------------------------
// Ensure a customer has a preference row (defaults: all enabled)
// ----------------------------------------------------------------------------

export async function getOrCreatePreference(customerId: string) {
  let pref = await db.appNotificationPreference.findUnique({
    where: { customerId },
  });
  if (!pref) {
    pref = await db.appNotificationPreference.create({
      data: { customerId },
    });
  }
  return pref;
}

// ----------------------------------------------------------------------------
// Check if a customer should receive a notification of a given category
// ----------------------------------------------------------------------------

async function canReceiveNotification(
  customerId: string,
  category: string
): Promise<boolean> {
  const pref = await getOrCreatePreference(customerId);
  if (!pref.enabled) return false;
  if (category === "transactional" && !pref.transactional) return false;
  if (category === "promotional" && !pref.promotional) return false;
  if (category === "system" && !pref.system) return false;
  return true;
}

// ----------------------------------------------------------------------------
// Get a template by key; return null if not found or disabled
// ----------------------------------------------------------------------------

export async function getTemplate(templateKey: string) {
  const tpl = await db.appNotificationTemplate.findUnique({
    where: { key: templateKey },
  });
  if (!tpl || !tpl.isEnabled) return null;
  return tpl;
}

// ----------------------------------------------------------------------------
// Send a notification to a single customer (transactional or promotional).
// Respects customer preferences and template isEnabled flag.
// Returns the created AppNotification or null if skipped.
// ----------------------------------------------------------------------------

export async function sendAppNotification(
  opts: SendNotifOptions
): Promise<{ id: string; sent: boolean; skipped: boolean; reason?: string }> {
  await ensureTemplatesSeeded();

  const tpl = await getTemplate(opts.templateKey);
  if (!tpl) {
    return { id: "", sent: false, skipped: true, reason: "template_not_found_or_disabled" };
  }

  const canReceive = await canReceiveNotification(opts.customerId, tpl.category);
  if (!canReceive) {
    return { id: "", sent: false, skipped: true, reason: "customer_preference_disabled" };
  }

  const vars = opts.variables || {};
  const title = renderTemplate(tpl.title, vars);
  const shortMessage = renderTemplate(tpl.shortMessage, vars);
  const description = tpl.description ? renderTemplate(tpl.description, vars) : null;
  const ctaUrl = tpl.ctaUrl ? renderTemplate(tpl.ctaUrl, vars) : null;
  const deepLink = tpl.deepLink ? renderTemplate(tpl.deepLink, vars) : null;

  const notif = await db.appNotification.create({
    data: {
      customerId: opts.customerId,
      templateId: tpl.id,
      title,
      shortMessage,
      description,
      icon: tpl.icon,
      bannerImage: tpl.bannerImage,
      deepLink,
      ctaLabel: tpl.ctaLabel,
      ctaUrl,
      category: tpl.category,
      priority: tpl.priority,
      status: opts.scheduledFor ? "pending" : "sent",
      scheduledFor: opts.scheduledFor || null,
      sentAt: opts.scheduledFor ? null : new Date(),
      metadata: opts.metadata ? JSON.stringify(opts.metadata) : null,
    },
  });

  return { id: notif.id, sent: !opts.scheduledFor, skipped: false };
}

// ----------------------------------------------------------------------------
// Send to a list of customer IDs (for targeted campaigns)
// ----------------------------------------------------------------------------

export async function sendToCustomers(
  customerIds: string[],
  opts: Omit<SendNotifOptions, "customerId">
): Promise<{ sent: number; skipped: number; failed: number }> {
  let sent = 0, skipped = 0, failed = 0;
  // Process in batches of 50 to avoid overwhelming the DB
  const batchSize = 50;
  for (let i = 0; i < customerIds.length; i += batchSize) {
    const batch = customerIds.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (cid) => {
        try {
          const result = await sendAppNotification({ ...opts, customerId: cid });
          if (result.sent) sent++;
          else if (result.skipped) skipped++;
          else failed++;
        } catch {
          failed++;
        }
      })
    );
  }
  return { sent, skipped, failed };
}

// ----------------------------------------------------------------------------
// Broadcast to ALL customers who have notifications enabled for the category
// ----------------------------------------------------------------------------

export async function broadcastAppNotification(
  opts: BroadcastOptions
): Promise<{ sent: number; skipped: number; failed: number; total: number }> {
  await ensureTemplatesSeeded();

  const tpl = await getTemplate(opts.templateKey);
  if (!tpl) {
    return { sent: 0, skipped: 0, failed: 0, total: 0 };
  }

  const category = opts.category || tpl.category;

  // Find all customers with notifications enabled for this category
  const prefs = await db.appNotificationPreference.findMany({
    where: {
      enabled: true,
      ...(category === "transactional" && { transactional: true }),
      ...(category === "promotional" && { promotional: true }),
      ...(category === "system" && { system: true }),
    },
    select: { customerId: true },
  });

  const customerIds = prefs.map((p) => p.customerId);
  const result = await sendToCustomers(customerIds, {
    templateKey: opts.templateKey,
    variables: opts.variables,
    metadata: opts.metadata,
    scheduledFor: opts.scheduledFor,
  });

  return { ...result, total: customerIds.length };
}

// ----------------------------------------------------------------------------
// Process scheduled notifications (called periodically or on API hit)
// Sends all pending notifications whose scheduledFor time has passed
// ----------------------------------------------------------------------------

export async function processScheduledNotifications(): Promise<number> {
  const now = new Date();
  const pending = await db.appNotification.findMany({
    where: {
      status: "pending",
      scheduledFor: { lte: now },
    },
    select: { id: true },
    take: 100,
  });

  if (pending.length === 0) return 0;

  await db.appNotification.updateMany({
    where: { id: { in: pending.map((p) => p.id) } },
    data: { status: "sent", sentAt: now },
  });

  return pending.length;
}

// ----------------------------------------------------------------------------
// Mark notification as read
// ----------------------------------------------------------------------------

export async function markAsRead(notificationId: string, customerId: string): Promise<void> {
  await db.appNotification.updateMany({
    where: { id: notificationId, customerId },
    data: { isRead: true, readAt: new Date() },
  });
}

// ----------------------------------------------------------------------------
// Mark all as read for a customer
// ----------------------------------------------------------------------------

export async function markAllAsRead(customerId: string): Promise<void> {
  await db.appNotification.updateMany({
    where: { customerId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
}

// ----------------------------------------------------------------------------
// Mark notification as clicked (when customer clicks the CTA)
// ----------------------------------------------------------------------------

export async function markAsClicked(notificationId: string, customerId: string): Promise<void> {
  await db.appNotification.updateMany({
    where: { id: notificationId, customerId },
    data: { isClicked: true, clickedAt: new Date(), isRead: true, readAt: new Date() },
  });
}

// ----------------------------------------------------------------------------
// Get analytics summary for admin dashboard
// ----------------------------------------------------------------------------

export async function getAnalytics(days: number = 30) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const [total, sent, failed, read, clicked] = await Promise.all([
    db.appNotification.count({ where: { createdAt: { gte: since } } }),
    db.appNotification.count({ where: { createdAt: { gte: since }, status: "sent" } }),
    db.appNotification.count({ where: { createdAt: { gte: since }, status: "failed" } }),
    db.appNotification.count({ where: { createdAt: { gte: since }, isRead: true } }),
    db.appNotification.count({ where: { createdAt: { gte: since }, isClicked: true } }),
  ]);

  const openRate = sent > 0 ? Math.round((read / sent) * 100) : 0;
  const clickRate = sent > 0 ? Math.round((clicked / sent) * 100) : 0;

  // By category
  const byCategory = await db.appNotification.groupBy({
    by: ["category"],
    where: { createdAt: { gte: since } },
    _count: true,
  });

  // By template (top 5)
  const byTemplate = await db.appNotification.groupBy({
    by: ["templateId"],
    where: { createdAt: { gte: since } },
    _count: true,
    orderBy: { _count: { templateId: "desc" } },
    take: 5,
  });

  // Get template names for the top 5
  const templateIds = byTemplate.map((t) => t.templateId).filter(Boolean) as string[];
  const templates = templateIds.length > 0
    ? await db.appNotificationTemplate.findMany({
        where: { id: { in: templateIds } },
        select: { id: true, name: true, key: true },
      })
    : [];
  const templateMap = new Map(templates.map((t) => [t.id, t]));

  return {
    total,
    sent,
    failed,
    read,
    clicked,
    openRate,
    clickRate,
    byCategory: byCategory.map((c) => ({ category: c.category, count: c._count })),
    byTemplate: byTemplate.map((t) => ({
      templateId: t.templateId,
      name: t.templateId ? templateMap.get(t.templateId)?.name || "Unknown" : "Custom",
      key: t.templateId ? templateMap.get(t.templateId)?.key || "" : "",
      count: t._count,
    })),
  };
}
