// ============================================================================
// File: src/app/api/admin/ai/generate-brand-description/route.ts
// Purpose: AI Brand Description Generator — the ONLY AI feature in the brand
//          module (Phase 44.8 design philosophy: 99% manual, 1% AI-assisted).
//
//          Workflow:
//            1. Admin enters brand name in the brand edit dialog
//            2. Clicks "AI Generate" next to the Description field
//            3. API calls aiChatCompletion() to generate 4 variants:
//               a. Professional Brand Description (2-3 sentences)
//               b. Short Summary (1 sentence)
//               c. SEO-Friendly Description (keyword-rich)
//               d. Marketing-Friendly Description (compelling, customer-facing)
//            4. Returns all 4 variants for the admin to pick + edit before saving
//
//  Body: { brandName: string, description?: string }
//  Returns: { variants: Array<{ id, label, description }>, brandName }
// ============================================================================

import { getAdminFromRequest } from "@/lib/auth";
import { ok, err, unauthorized, parseBody } from "@/lib/api";
import { aiChatCompletion } from "@/lib/ai-service";

export const dynamic = "force-dynamic";
export const maxDuration = 45; // AI generation can take 10-20s

export async function POST(req: Request) {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  const body = await parseBody<{ brandName?: string; description?: string }>(req);
  if (!body?.brandName?.trim()) {
    return err("Brand name is required", 400);
  }

  const brandName = body.brandName.trim();
  const existingDescription = body.description?.trim() || "";

  // ---- Build the prompt ----
  // The prompt asks the AI to return STRICT JSON so we can parse it cleanly.
  // We instruct the AI to use the Indian pharmacy context, write in clear
  // professional English, and avoid fabricating product-specific claims.
  const prompt = `You are a senior pharmacy content writer for "Pradeep Medical Store", an Indian online pharmacy based in Mathura, India.

Brand name: "${brandName}"
${existingDescription ? `Existing description (for reference, may be empty): "${existingDescription}"` : ""}

Generate FOUR distinct brand descriptions for "${brandName}" — an Indian pharmaceutical / healthcare brand. Each variant must be original, professional, and written for an Indian pharmacy e-commerce website.

Return STRICT JSON in this exact shape — no markdown, no explanation, no code fences:

{
  "professional": "2-3 sentence professional brand description. Tone: authoritative, factual. Mention the brand's likely category (e.g., pharmaceuticals, wellness, OTC, ayurveda) and its commitment to quality / patient care. Do NOT invent specific product names or founding years.",
  "short": "1 sentence summary (under 120 characters). Tone: crisp, neutral.",
  "seo": "Keyword-rich SEO description (3-4 sentences). Naturally include relevant keywords like 'Indian pharmacy', 'trusted healthcare brand', 'quality medicines', etc. Keep it readable — do not keyword-stuff.",
  "marketing": "Compelling, customer-facing marketing description (2-3 sentences). Tone: warm, persuasive, customer-benefit-focused. Emphasize trust, affordability, and accessibility for Indian families."
}

RULES:
- Use Indian English spelling (e.g., "programme", "speciality", "wellness").
- NEVER mention specific product names, prices, dosages, or medical claims.
- NEVER claim the brand cures, treats, or prevents any disease.
- NEVER invent a founding year, headquarters, or company history.
- Keep each variant under 400 characters.
- Return ONLY the JSON object — no markdown fences, no commentary.`;

  try {
    const result = await aiChatCompletion(
      [
        {
          role: "system",
          content:
            "You are a senior pharmacy content writer specializing in Indian healthcare brands. You write clear, professional, customer-friendly copy in Indian English. You NEVER fabricate product-specific facts, prices, dosages, or medical claims. You ALWAYS return valid JSON when asked.",
        },
        { role: "user", content: prompt },
      ],
      { temperature: 0.7, max_tokens: 1200 }
    );

    const content = result.content?.trim() || "";
    // Strip markdown code fences if the model added them.
    const cleaned = content
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/i, "")
      .trim();

    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return err("AI did not return a valid response. Please try again.", 502);
    }

    let parsed: any;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      return err("AI returned invalid JSON. Please try again.", 502);
    }

    const variants = [
      {
        id: "professional",
        label: "Professional Description",
        description: String(parsed.professional || "").trim(),
      },
      {
        id: "short",
        label: "Short Summary",
        description: String(parsed.short || "").trim(),
      },
      {
        id: "seo",
        label: "SEO-Friendly",
        description: String(parsed.seo || "").trim(),
      },
      {
        id: "marketing",
        label: "Marketing-Friendly",
        description: String(parsed.marketing || "").trim(),
      },
    ].filter((v) => v.description.length > 0);

    if (variants.length === 0) {
      return err("AI returned empty descriptions. Please try again.", 502);
    }

    return ok({ variants, brandName });
  } catch (e: any) {
    console.error("[ai/generate-brand-description] error:", e?.message?.slice(0, 200));
    // Surface a clear, actionable message so the admin knows what to do.
    const msg = e?.message || "unknown error";
    return err(
      `AI description generation failed: ${msg}. Verify your AI provider configuration in Admin → Settings → AI Providers, or write the description manually.`,
      502
    );
  }
}
