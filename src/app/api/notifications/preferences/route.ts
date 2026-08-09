import { db } from "@/lib/db";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getCustomerFromRequest } from "@/lib/auth";
import { getOrCreatePreference } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

// GET — return the customer's notification preferences
export async function GET() {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const pref = await getOrCreatePreference(customer.id);
  return ok(pref);
}

// PUT — update preferences
interface UpdateBody {
  enabled?: boolean;
  transactional?: boolean;
  promotional?: boolean;
  system?: boolean;
}

export async function PUT(req: Request) {
  const customer = await getCustomerFromRequest();
  if (!customer) return unauthorized();

  const body = await parseBody<UpdateBody>(req);
  if (!body) return err("No body provided");

  const updated = await db.appNotificationPreference.upsert({
    where: { customerId: customer.id },
    create: {
      customerId: customer.id,
      enabled: body.enabled ?? true,
      transactional: body.transactional ?? true,
      promotional: body.promotional ?? true,
      system: body.system ?? true,
    },
    update: {
      ...(body.enabled !== undefined && { enabled: body.enabled }),
      ...(body.transactional !== undefined && { transactional: body.transactional }),
      ...(body.promotional !== undefined && { promotional: body.promotional }),
      ...(body.system !== undefined && { system: body.system }),
    },
  });

  return ok(updated);
}
