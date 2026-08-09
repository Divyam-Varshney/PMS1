// ============================================================================
// File: src/app/api/admin/ai/generate-image/route.ts
// Purpose: AI-powered SINGLE product image generation. Generates ONE image
//          for a specific angle (front, back, left, right, angled) using the
//          Z.AI SDK's image generation API.
//
//          This singular endpoint enables the frontend to fire N parallel
//          requests (one per angle) and show real-time per-angle progress
//          instead of waiting minutes for a single sequential request.
// ============================================================================

import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { getAIConfig } from "@/lib/ai-service";

export const dynamic = "force-dynamic";
export const maxDuration = 120; // image gen (~30-60s) + retry backoff (~15s) worst case

interface GenerateImageBody {
  productName?: string;
  brand?: string;
  composition?: string;
  angle?: string; // "front" | "back" | "left" | "right" | "angled" | "top"
  category?: string;
  form?: string; // tablet / syrup / strip / bottle / tube
}

// All supported angles + their prompt templates. Keeping this server-side
// ensures consistent prompt engineering regardless of frontend caller.
const ANGLE_PROMPTS: Record<string, (ctx: { name: string; brand?: string; comp?: string; form?: string }) => string> = {
  front: ({ name, brand, comp, form }) =>
    `Front view of ${name}${brand ? ` by ${brand}` : ""}${comp ? ` (${comp})` : ""}, ${form ? `${form} format, ` : ""}professional pharmaceutical product photography, clean white background, studio lighting, sharp focus, centered composition, label clearly readable, no text overlay, photorealistic`,
  back: ({ name, brand, comp }) =>
    `Back view of ${name}${brand ? ` by ${brand}` : ""}${comp ? ` (${comp})` : ""}, showing the back of the packaging with manufacturer details and usage instructions, professional pharmaceutical product photography, clean white background, studio lighting, sharp focus, photorealistic`,
  left: ({ name, brand, comp }) =>
    `Left side view of ${name}${brand ? ` by ${brand}` : ""}${comp ? ` (${comp})` : ""}, showing the side of the packaging, professional pharmaceutical product photography, clean white background, studio lighting, sharp focus, photorealistic`,
  right: ({ name, brand, comp }) =>
    `Right side view of ${name}${brand ? ` by ${brand}` : ""}${comp ? ` (${comp})` : ""}, showing the opposite side of the packaging, professional pharmaceutical product photography, clean white background, studio lighting, sharp focus, photorealistic`,
  angled: ({ name, brand, comp }) =>
    `Three-quarter angled view of ${name}${brand ? ` by ${brand}` : ""}${comp ? ` (${comp})` : ""}, showing front and side at 45 degrees, professional pharmaceutical product photography, clean white background, studio lighting, sharp focus, photorealistic, depth of field`,
  top: ({ name, brand, comp }) =>
    `Top-down view of ${name}${brand ? ` by ${brand}` : ""}${comp ? ` (${comp})` : ""}, looking down at the packaging from above, professional pharmaceutical product photography, clean white background, studio lighting, sharp focus, photorealistic`,
};

const ANGLE_LABELS: Record<string, string> = {
  front: "Front View",
  back: "Back View",
  left: "Left Side",
  right: "Right Side",
  angled: "Angled/3D",
  top: "Top View",
};

export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const body = await parseBody<GenerateImageBody>(req);

  if (!body?.productName?.trim()) {
    return err("Product name is required", 400);
  }

  const angleKey = (body.angle || "front").toLowerCase();
  const promptBuilder = ANGLE_PROMPTS[angleKey];
  if (!promptBuilder) {
    return err(`Invalid angle. Supported: ${Object.keys(ANGLE_PROMPTS).join(", ")}`, 400);
  }

  try {
    const config = await getAIConfig();
    if (!config.enabled) {
      return err("AI service is disabled. Enable it in Admin → Settings → AI Providers.", 400);
    }

    // Only Z.AI SDK supports image generation in this project
    if (config.provider !== "z-ai-sdk") {
      return err(
        "Image generation is currently only supported with the Z.AI SDK provider. Switch to Z.AI SDK in Settings → AI Providers.",
        400
      );
    }

    const prompt = promptBuilder({
      name: body.productName,
      brand: body.brand,
      comp: body.composition,
      form: body.form,
    });

    const ZAI = (await import("z-ai-web-dev-sdk")).default;
    const zai = await ZAI.create();

    // The Z.AI image generation API can rate-limit (HTTP 429) when too many
    // parallel requests are fired. We retry with exponential backoff:
    // 1s, 2s, 4s, 8s — up to 4 attempts total.
    const base64 = await generateWithRetry(zai, prompt, angleKey);
    if (!base64) {
      return err("Image generation failed after multiple retries (rate-limited). Please try again in a minute.", 500);
    }

    return ok({
      image: {
        base64,
        angle: ANGLE_LABELS[angleKey],
        angleKey,
        prompt,
      },
    });
  } catch (e: any) {
    console.error(`[ai/generate-image] angle=${angleKey} failed:`, e?.message?.slice(0, 200));
    return err("Image generation failed: " + (e?.message || "unknown error"), 500);
  }
}

// Helper: call Z.AI image gen with retry on 429 (rate limit) and 5xx.
async function generateWithRetry(zai: any, prompt: string, angleKey: string): Promise<string | null> {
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
      // No data but no error either — treat as transient and retry.
      if (attempt === MAX_ATTEMPTS) return null;
    } catch (e: any) {
      const msg = e?.message || "";
      const isRateLimit = msg.includes("429") || msg.toLowerCase().includes("too many requests");
      const isServerError = msg.includes("status 5") || msg.includes("502") || msg.includes("503") || msg.includes("504");

      if (!isRateLimit && !isServerError) {
        // Don't retry on 4xx (except 429) — they won't succeed.
        throw e;
      }
      if (attempt === MAX_ATTEMPTS) {
        console.error(`[ai/generate-image] angle=${angleKey} exhausted retries:`, msg.slice(0, 100));
        return null;
      }
      const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1);
      console.warn(`[ai/generate-image] angle=${angleKey} attempt ${attempt} got ${isRateLimit ? "429" : "5xx"}, retrying in ${delayMs}ms`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return null;
}

// GET — returns supported angles + presets. Frontend can use this to stay in
// sync with the backend's prompt templates without hardcoding them.
export async function GET() {
  return ok({
    angles: Object.entries(ANGLE_LABELS).map(([key, label]) => ({ key, label })),
    presets: {
      1: ["front"],
      3: ["front", "right", "angled"],
      5: ["front", "back", "left", "right", "angled"],
      6: ["front", "back", "left", "right", "angled", "top"],
    },
    estimatedSecondsPerImage: "10-40",
  });
}
