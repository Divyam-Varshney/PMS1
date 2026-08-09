import { ok, unauthorized } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { markAllAsRead } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

export async function POST() {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  await markAllAsRead(customer.id);
  return ok({ marked: true });
}
