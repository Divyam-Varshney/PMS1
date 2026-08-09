// ============================================================================
// File: src/app/api/campaigns/route.ts
// Purpose: Public endpoint — returns all published campaigns for display
//          in the navigation. Only returns id, title, slug, type.
// ============================================================================

import { db } from "@/lib/db";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const campaigns = await db.campaign.findMany({
    where: {
      status: "published",
      OR: [
        { startDate: null, endDate: null },
        { startDate: { lte: now }, endDate: null },
        { startDate: null, endDate: { gte: now } },
        { startDate: { lte: now }, endDate: { gte: now } },
      ],
    },
    select: {
      id: true,
      title: true,
      slug: true,
      type: true,
    },
    orderBy: { displayOrder: "asc" },
  });

  return ok({ campaigns });
}
