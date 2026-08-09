import { db } from "@/lib/db";
import { ok, unauthorized } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { isPushConfigured } from "@/lib/push-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const count = await db.pushSubscription.count({
    where: { customerId: customer.id, isActive: true },
  });

  return ok({
    configured: isPushConfigured(),
    activeSubscriptions: count,
    subscribed: count > 0,
  });
}
