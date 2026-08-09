// ============================================================================
// File: src/app/api/admin/ai/generate-images/route.ts
// Purpose: AI-powered product image generation (BATCH). Generates 1, 3, or 5
//          product images from different angles using the Z.AI SDK.
//
//          Now uses Promise.allSettled() to generate all images IN PARALLEL
//          instead of sequentially — this cuts total time from 5 × 30s = 150s
//          down to ~30-40s for 5 images.
//
//          NOTE: For new code, prefer the singular endpoint
//          /api/admin/ai/generate-image which lets the frontend manage
//          parallelism + per-image progress UI. This endpoint is kept for
//          backwards compatibility.
// ============================================================================

import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getAIConfig } from "@/lib/ai-service";

export const dynamic = "force-dynamic";
export const maxDuration = 120; // up to 5 images × 30s = 150s, but parallel is ~30s

interface GeneratedImage {
  base64: string;
  angle: string;
  angleKey: string;
  prompt: string;
}

export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const body = await parseBody<{
    productName?: string;
    count?: number; // 1, 3, or 5
    brand?: string;
    composition?: string;
  }>(req);

  if (!body?.productName?.trim()) {
    return err("Product name is required", 400);
  }

  const count = [1, 3, 5].includes(body.count || 0) ? body.count! : 3;

  try {
    const config = await getAIConfig();
    if (!config.enabled) {
      return err("AI service is disabled. Enable it in Admin → Settings → AI Providers.", 400);
    }

    if (config.provider !== "z-ai-sdk") {
      return err("Image generation is currently only supported with the Z.AI SDK provider. Switch to Z.AI SDK in Settings → AI Providers.", 400);
    }

    const ZAI = (await import("z-ai-web-dev-sdk")).default;
    const zai = await ZAI.create();

    const anglePrompts = buildAnglePrompts(body.productName, body.brand, body.composition, count);

    // ── Concurrency-limited parallel generation ──
    // Z.AI rate-limits (429) when too many parallel requests fire. We cap
    // concurrency at 2 — 5 images = 3 batches × ~30s = ~90s instead of
    // either sequential (~150s) or all-parallel (429 errors).
    const images: GeneratedImage[] = [];
    const errors: string[] = [];
    const MAX_CONCURRENT = 2;
    let queueIdx = 0;

    async function worker() {
      while (queueIdx < anglePrompts.length) {
        const myIdx = queueIdx++;
        const ap = anglePrompts[myIdx];
        try {
          const base64 = await generateWithRetry(zai, ap.prompt);
          if (base64) {
            images.push({
              base64,
              angle: ap.angle,
              angleKey: ap.angleKey,
              prompt: ap.prompt,
            });
          } else {
            errors.push(`${ap.angle}: no data after retries`);
          }
        } catch (e: any) {
          const reason = e instanceof Error ? e.message : String(e);
          console.error(`[ai/generate-images] ${ap.angle} failed:`, reason?.slice(0, 100));
          errors.push(`${ap.angle}: ${reason?.slice(0, 80) || "failed"}`);
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(MAX_CONCURRENT, anglePrompts.length) }, () => worker())
    );

    if (images.length === 0) {
      return err(`All image generations failed. ${errors.join("; ")}`, 500);
    }

    return ok({ images, count: images.length, errors });
  } catch (e: any) {
    console.error("[ai/generate-images] error:", e);
    return err("Image generation failed: " + (e?.message || "unknown error"), 500);
  }
}

// Helper: call Z.AI image gen with retry on 429 (rate limit) and 5xx.
async function generateWithRetry(zai: any, prompt: string): Promise<string | null> {
  const MAX_ATTEMPTS = 4;
  const BASE_DELAY_MS = 1000;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await zai.images.generations.create({
        prompt,
        size: "1024x1024",
      });
      const b64 = res.data?.[0]?.base64;
      if (b64) return b64;
      if (attempt === MAX_ATTEMPTS) return null;
    } catch (e: any) {
      const msg = e?.message || "";
      const isRateLimit = msg.includes("429") || msg.toLowerCase().includes("too many requests");
      const isServerError = msg.includes("status 5") || msg.includes("502") || msg.includes("503") || msg.includes("504");

      if (!isRateLimit && !isServerError) throw e;
      if (attempt === MAX_ATTEMPTS) return null;

      const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1);
      console.warn(`[ai/generate-images] attempt ${attempt} got ${isRateLimit ? "429" : "5xx"}, retrying in ${delayMs}ms`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return null;
}

function buildAnglePrompts(
  productName: string,
  brand?: string,
  composition?: string,
  count: number = 3
): Array<{ angle: string; angleKey: string; prompt: string }> {
  const base = `${productName}${brand ? ` by ${brand}` : ""}${composition ? ` (${composition})` : ""}`;
  const style = "professional pharmaceutical product photography, clean white background, studio lighting, high quality, sharp focus, centered composition, no text overlay, photorealistic";

  const allAngles = [
    { angleKey: "front", angle: "Front View", prompt: `Front view of ${base}, ${style}` },
    { angleKey: "back", angle: "Back View", prompt: `Back view of ${base}, showing the back of the packaging, ${style}` },
    { angleKey: "left", angle: "Left Side", prompt: `Left side view of ${base}, showing the side of the packaging, ${style}` },
    { angleKey: "right", angle: "Right Side", prompt: `Right side view of ${base}, showing the opposite side of the packaging, ${style}` },
    { angleKey: "angled", angle: "Angled/3D", prompt: `Three-quarter angled view of ${base}, showing front and side at 45 degrees, ${style}` },
  ];

  if (count === 1) return [allAngles[0]];
  if (count === 3) return [allAngles[0], allAngles[3], allAngles[4]]; // Front, Right, Angled
  return allAngles; // count === 5
}
