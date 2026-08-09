import { db } from "@/lib/db";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getAdminFromRequest } from "@/lib/auth";
import {
  sendAppNotification,
  broadcastAppNotification,
  sendToCustomers,
  ensureTemplatesSeeded,
} from "@/lib/app-notifications";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface SendBody {
  templateKey: string;
  variables?: Record<string, string | number>;
  audience: "all" | "selected" | "individual";
  customerIds?: string[];
  customerId?: string;
  scheduledFor?: string; // ISO date string
  metadata?: Record<string, unknown>;
}

export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  await ensureTemplatesSeeded();

  const body = await parseBody<SendBody>(req);
  if (!body?.templateKey) return err("templateKey required");
  if (!body.audience) return err("audience required");

  const scheduledFor = body.scheduledFor ? new Date(body.scheduledFor) : undefined;
  const variables = body.variables || {};

  if (body.audience === "individual") {
    if (!body.customerId) return err("customerId required for individual audience");
    const result = await sendAppNotification({
      customerId: body.customerId,
      templateKey: body.templateKey,
      variables,
      scheduledFor,
      metadata: body.metadata,
    });
    return ok({ ...result, audience: "individual" });
  }

  if (body.audience === "selected") {
    if (!body.customerIds || body.customerIds.length === 0) {
      return err("customerIds required for selected audience");
    }
    const result = await sendToCustomers(body.customerIds, {
      templateKey: body.templateKey,
      variables,
      scheduledFor,
      metadata: body.metadata,
    });
    return ok({ ...result, audience: "selected", total: body.customerIds.length });
  }

  // Broadcast to all
  const result = await broadcastAppNotification({
    templateKey: body.templateKey,
    variables,
    scheduledFor,
    metadata: body.metadata,
  });
  return ok({ ...result, audience: "all" });
}
