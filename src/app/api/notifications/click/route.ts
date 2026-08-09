import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { markAsClicked } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

interface Body { notificationId: string }

export async function POST(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const body = await parseBody<Body>(req);
  if (!body?.notificationId) return err("notificationId required");

  await markAsClicked(body.notificationId, customer.id);
  return ok({ clicked: true });
}
