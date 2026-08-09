import { db } from "@/lib/db";
import { ok, unauthorized } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { processScheduledNotifications } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  await processScheduledNotifications().catch(() => {});

  const count = await db.appNotification.count({
    where: { customerId: customer.id, isRead: false, status: "sent" },
  });

  return ok({ unreadCount: count });
}
