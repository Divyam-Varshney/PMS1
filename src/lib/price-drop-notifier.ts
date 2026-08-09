// ============================================================================
// File: src/lib/price-drop-notifier.ts
// Purpose: When a product's selling price is updated, check for active
//          PriceDropSubscriptions whose targetPrice >= new price. Notify
//          those customers via email + push, then mark them as "notified".
// ============================================================================

import { db } from "@/lib/db";
import { sendPushToCustomer } from "@/lib/push-service";
import { sendOrderNotification } from "@/lib/notifications";
import { formatCurrency } from "@/lib/format";

export async function notifyPriceDrops(
  productId: string,
  oldPrice: number,
  newPrice: number
): Promise<void> {
  if (newPrice >= oldPrice) return;

  try {
    const subs = await db.priceDropSubscription.findMany({
      where: {
        productId,
        status: "active",
        targetPrice: { gte: newPrice },
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, name: true, slug: true, primaryImage: true } },
      },
    });

    if (subs.length === 0) return;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await sendOrderNotification(sub.customer, "price_drop_alert", {
            name: sub.customer.name,
            productName: sub.product.name,
            oldPrice: formatCurrency(oldPrice),
            newPrice: formatCurrency(newPrice),
            targetPrice: formatCurrency(Number(sub.targetPrice)),
            savings: formatCurrency(oldPrice - newPrice),
          }).catch(() => {});

          await sendPushToCustomer(sub.customer.id, {
            title: "💰 Price Drop Alert!",
            body: `${sub.product.name} is now ${formatCurrency(newPrice)} (was ${formatCurrency(oldPrice)}). Grab it before the offer ends!`,
            url: `/?view=product&productId=${sub.product.id}&slug=${sub.product.slug}#v=product&productId=${sub.product.id}&slug=${sub.product.slug}`,
            tag: `price-drop-${sub.product.id}`,
            icon: sub.product.primaryImage || "/logo.png",
          }).catch(() => {});

          await db.priceDropSubscription.update({
            where: { id: sub.id },
            data: { status: "notified", notifiedAt: new Date() },
          });
        } catch (err) {
          console.error(`[price-drop] failed for sub ${sub.id}:`, err);
        }
      })
    );

    console.log(
      `[price-drop] notified ${subs.length} subscriber(s) for product ${productId}`
    );
  } catch (err) {
    console.error("[price-drop] notifier failed:", err);
  }
}
