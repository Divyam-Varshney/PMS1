import { db } from "@/lib/db";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getAdminFromRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface Body {
  templateId: string;
  isEnabled: boolean;
}

// PUT — toggle a template's isEnabled flag (admin can enable/disable per-template)
export async function PUT(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const body = await parseBody<Body>(req);
  if (!body?.templateId) return err("templateId required");

  const updated = await db.appNotificationTemplate.update({
    where: { id: body.templateId },
    data: { isEnabled: body.isEnabled },
  });

  return ok({ id: updated.id, isEnabled: updated.isEnabled });
}
