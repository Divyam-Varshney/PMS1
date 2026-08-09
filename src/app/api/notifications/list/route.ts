import { db } from "@/lib/db";
import { ok, unauthorized } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { ensureTemplatesSeeded, processScheduledNotifications } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

// GET — list notifications for the logged-in customer (newest first, paginated)
export async function GET(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  // Process any scheduled notifications that are due (best-effort)
  await processScheduledNotifications().catch(() => {});
  await ensureTemplatesSeeded().catch(() => {});

  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "20", 10), 50);
  const offset = parseInt(url.searchParams.get("offset") || "0", 10);
  const unreadOnly = url.searchParams.get("unreadOnly") === "true";

  const where = {
    customerId: customer.id,
    ...(unreadOnly ? { isRead: false } : {}),
    status: "sent", // only show sent (not pending scheduled)
  };

  const [items, total, unreadCount] = await Promise.all([
    db.appNotification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    db.appNotification.count({ where }),
    db.appNotification.count({ where: { customerId: customer.id, isRead: false, status: "sent" } }),
  ]);

  return ok({ items, total, unreadCount, limit, offset });
}
