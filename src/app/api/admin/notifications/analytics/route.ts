import { ok, unauthorized } from "@/lib/api";
import { getAdminFromRequest } from "@/lib/auth";
import { getAnalytics } from "@/lib/app-notifications";

export const dynamic = "force-dynamic";

// GET — analytics summary
export async function GET(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const url = new URL(req.url);
  const days = parseInt(url.searchParams.get("days") || "30", 10);

  const analytics = await getAnalytics(days);
  return ok(analytics);
}
