// ============================================================================
// File: src/app/api/admin/ai/search-product-images/route.ts
// Purpose: "Search Product Images" — searches trusted pharmacy sources for
//          REAL product packaging photos.
//
//  Phase 45: COMPLETE REWRITE — Provider-Aware Image Search
//
//  ARCHITECTURE:
//    The image search uses the Z.AI SDK's native web image search (backed by
//    Google). This is a SEPARATE capability from chat completion — it works
//    regardless of which chat provider (Gemini, Groq, OpenAI) is configured.
//
//  HOW IT WORKS:
//    1. The Z.AI SDK's `images.search.create()` queries Google Images and
//       returns REAL, accessible image URLs hosted on z-cdn.chatglm.cn.
//    2. In the dev sandbox, the hardcoded ZAI token makes this work instantly.
//    3. In production (Vercel), the admin must set Z_AI_BASE_URL + Z_AI_API_KEY
//       + Z_AI_TOKEN env vars, OR this endpoint returns a helpful message
//       with a "Search on Google Images" link so the admin can find images
//       manually.
//
//  WHAT WAS REMOVED:
//    The previous "PATH 2" fallback asked the chat LLM (Gemini/Groq) to
//    GENERATE image URLs. LLMs cannot reliably generate real image URLs —
//    they fabricate URLs that look valid but 404. This caused the
//    "Images unavailable – Retry" error the user reported.
//
//  ERROR HANDLING:
//    - If Z.AI SDK fails, returns a clear error with the exact reason
//    - Includes a Google Images search URL so the admin can find images manually
//    - Frontend shows a "Search on Google" button as fallback
// ============================================================================

import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getAIConfig, searchProductImages, getTrustedSources } from "@/lib/ai-service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface SearchRequest {
  productName?: string;
  brand?: string;
  composition?: string;
  source?: string;
  count?: number;
}

function buildResponse(
  results: Array<{ url: string; source: string; width?: string; height?: string }>,
  query: string,
  sourceId: string,
  sourceLabel: string,
  provider?: string
) {
  const grouped: Record<string, typeof results> = {};
  for (const r of results) {
    const key = r.source || "Unknown";
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(r);
  }
  return ok({
    results: results.map((r) => ({ ...r, selected: false })),
    grouped,
    count: results.length,
    query,
    source: sourceId,
    sourceLabel,
    sourceCount: Object.keys(grouped).length,
    ...(provider ? { provider } : {}),
  });
}

export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const body = await parseBody<SearchRequest>(req);

  if (!body?.productName?.trim()) {
    return err("Product name is required", 400);
  }

  const sourceId = (body.source || "all-pharmacy").toLowerCase();
  const count = Math.min(30, Math.max(1, body.count || 15));

  try {
    const config = await getAIConfig();
    if (!config.enabled) {
      return err("AI service is disabled. Enable it in Admin → Settings → AI.", 400);
    }

    // Build the search query
    const queryParts = [body.productName.trim()];
    if (body.brand?.trim()) queryParts.push(body.brand.trim());
    const searchQuery = queryParts.join(" ");

    // ─────────────────────────────────────────────────────────────────────
    // Z.AI SDK Native Image Search (the ONLY reliable method)
    //
    // The Z.AI SDK's `images.search.create()` is a TRUE web image search
    // (backed by Google). It returns REAL, accessible image URLs hosted on
    // z-cdn.chatglm.cn. This is completely independent from the chat
    // completion provider (Gemini, Groq, OpenAI, etc.).
    //
    // In the dev sandbox, the hardcoded ZAI token makes this work instantly.
    // In production, the admin must set Z_AI_* env vars on Vercel.
    // ─────────────────────────────────────────────────────────────────────
    try {
      const { results, sourceLabel } = await searchProductImages(
        body.productName,
        body.brand,
        sourceId,
        count
      );

      if (results.length > 0) {
        return buildResponse(results, body.productName, sourceId, sourceLabel, "z-ai-sdk");
      }

      // Z.AI SDK returned 0 results — return empty with Google Images link
      const googleImagesUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(searchQuery + " medicine packaging")}`;
      return ok({
        results: [],
        grouped: {},
        count: 0,
        query: body.productName,
        source: sourceId,
        sourceLabel: "Google Images (manual)",
        sourceCount: 0,
        googleImagesUrl,
        message: "No images found via automated search. Use the Google Images link to find images manually, then upload them via the gallery.",
      });
    } catch (zaiError: any) {
      // Z.AI SDK failed — return a helpful error with Google Images link
      const errorMessage = zaiError?.message || "Unknown error";
      const googleImagesUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(searchQuery + " medicine packaging")}`;

      // Don't return a 500 — return 200 with empty results + fallback link
      // so the frontend can show the "Search on Google" button
      return ok({
        results: [],
        grouped: {},
        count: 0,
        query: body.productName,
        source: sourceId,
        sourceLabel: "Google Images (manual)",
        sourceCount: 0,
        googleImagesUrl,
        message: `Automated image search is unavailable (${errorMessage.slice(0, 100)}). Use the Google Images link to find images manually, then upload them via the gallery.`,
        error: errorMessage.slice(0, 200),
      });
    }
  } catch (e: any) {
    console.error("[ai/search-product-images] error:", e?.message?.slice(0, 200));
    return err("Image search failed: " + (e?.message || "unknown error"), 500);
  }
}

// GET — returns trusted sources for the frontend source selector
export async function GET() {
  const sources = getTrustedSources();
  return ok({
    sources: sources.map((s) => ({
      id: s.id,
      label: s.label,
      badgeColor: s.badgeColor,
    })),
    defaultSource: "all-pharmacy",
    defaultCount: 15,
    maxCount: 30,
  });
}
