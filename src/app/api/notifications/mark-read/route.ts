import { db } from "@/lib/db";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { markAsRead } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

interface Body { notificationId: string }

export async function POST(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const body = await parseBody<Body>(req);
  if (!body?.notificationId) return err("notificationId required");

  await markAsRead(body.notificationId, customer.id);
  return ok({ marked: true });
}
