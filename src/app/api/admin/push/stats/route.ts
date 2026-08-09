import { db } from "@/lib/db";
import { ok, unauthorized } from "@/lib/api";
import { getAdminFromRequest } from "@/lib/auth";
import { isPushConfigured } from "@/lib/push-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const [total, active] = await Promise.all([
    db.pushSubscription.count(),
    db.pushSubscription.count({ where: { isActive: true } }),
  ]);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const recent = await db.pushSubscription.count({
    where: { createdAt: { gte: sevenDaysAgo } },
  });

  return ok({
    configured: isPushConfigured(),
    total,
    active,
    inactive: total - active,
    recent7d: recent,
  });
}
