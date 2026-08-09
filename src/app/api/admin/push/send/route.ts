import { db } from "@/lib/db";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getAdminFromRequest } from "@/lib/auth";
import {
  sendPushToCustomer,
  broadcastPush,
  isPushConfigured,
  type PushPayload,
} from "@/lib/push-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface SendBody {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  tag?: string;
  audience: "all" | "customer";
  customerId?: string;
}

export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  if (!isPushConfigured()) {
    return err("Push notifications not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY env vars.");
  }

  const body = await parseBody<SendBody>(req);
  if (!body?.title || !body?.body) {
    return err("Title and body are required");
  }

  const payload: PushPayload = {
    title: body.title,
    body: body.body,
    url: body.url || "/",
    icon: body.icon,
    tag: body.tag || `admin-${Date.now()}`,
  };

  if (body.audience === "customer") {
    if (!body.customerId) return err("customerId required for single-customer send");
    const result = await sendPushToCustomer(body.customerId, payload);
    return ok({ ...result, audience: "customer", customerId: body.customerId });
  }

  const result = await broadcastPush(payload);
  return ok({ ...result, audience: "all" });
}
