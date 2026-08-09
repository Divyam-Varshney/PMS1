import { db } from "@/lib/db";
import { ok, unauthorized } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");

  if (productId) {
    const sub = await db.priceDropSubscription.findUnique({
      where: { customerId_productId: { customerId: customer.id, productId } },
      select: { id: true, targetPrice: true, status: true, createdAt: true },
    });
    return ok({ subscription: sub });
  }

  const subs = await db.priceDropSubscription.findMany({
    where: { customerId: customer.id, status: "active" },
    select: {
      id: true,
      productId: true,
      targetPrice: true,
      createdAt: true,
      product: { select: { name: true, slug: true, sellingPrice: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return ok({
    subscriptions: subs.map((s) => ({
      ...s,
      targetPrice: Number(s.targetPrice),
      product: { ...s.product, sellingPrice: Number(s.product.sellingPrice) },
    })),
  });
}
