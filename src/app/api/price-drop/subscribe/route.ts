import { db } from "@/lib/db";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface SubscribeBody {
  productId: string;
  targetPrice: number;
  email?: string;
}

export async function POST(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const body = await parseBody<SubscribeBody>(req);
  if (!body?.productId || typeof body.targetPrice !== "number") {
    return err("productId and targetPrice are required");
  }
  if (body.targetPrice <= 0) {
    return err("targetPrice must be greater than 0");
  }

  const product = await db.product.findUnique({
    where: { id: body.productId },
    select: { id: true, sellingPrice: true, name: true },
  });
  if (!product) return err("Product not found");

  const sub = await db.priceDropSubscription.upsert({
    where: { customerId_productId: { customerId: customer.id, productId: body.productId } },
    create: {
      customerId: customer.id,
      productId: body.productId,
      email: body.email || customer.email,
      targetPrice: body.targetPrice,
      status: "active",
    },
    update: {
      targetPrice: body.targetPrice,
      status: "active",
      notifiedAt: null,
    },
  });

  return ok({
    id: sub.id,
    targetPrice: Number(sub.targetPrice),
    currentPrice: Number(product.sellingPrice),
    status: sub.status,
  });
}

export async function DELETE(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");
  if (!productId) return err("productId query param required");

  await db.priceDropSubscription.updateMany({
    where: { customerId: customer.id, productId },
    data: { status: "cancelled" },
  });

  return ok({ cancelled: true });
}
