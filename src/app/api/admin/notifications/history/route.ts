import { db } from "@/lib/db";
import { ok, err, unauthorized } from "@/lib/api";
import { getAdminFromRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET — notification history with filters
export async function GET(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50", 10), 200);
  const offset = parseInt(url.searchParams.get("offset") || "0", 10);
  const category = url.searchParams.get("category");
  const status = url.searchParams.get("status");
  const customerId = url.searchParams.get("customerId");
  const templateKey = url.searchParams.get("templateKey");

  const where: any = {};
  if (category) where.category = category;
  if (status) where.status = status;
  if (customerId) where.customerId = customerId;
  if (templateKey) {
    const tpl = await db.appNotificationTemplate.findUnique({ where: { key: templateKey } });
    if (tpl) where.templateId = tpl.id;
  }

  const [items, total] = await Promise.all([
    db.appNotification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      include: {
        customer: { select: { id: true, name: true, email: true } },
        template: { select: { id: true, name: true, key: true } },
      },
    }),
    db.appNotification.count({ where }),
  ]);

  return ok({ items, total, limit, offset });
}
