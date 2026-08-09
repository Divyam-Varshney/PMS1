// ============================================================================
// File: src/app/api/admin/ai/status/route.ts
// Purpose: Lightweight AI provider status check. Returns whether AI is
//          configured and enabled, plus the provider info — WITHOUT making
//          an actual API call. This is polled every 60s by the header's
//          AI Status Indicator, so it must be fast.
//
//          For a full connection test (which sends a real chat completion
//          request), use POST /api/admin/ai/providers/test instead.
// ============================================================================

import { getAdminFromRequest } from "@/lib/auth";
import { ok, unauthorized } from "@/lib/api";
import { getAIConfig } from "@/lib/ai-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getAdminFromRequest();
  if (!admin) return unauthorized();

  try {
    const config = await getAIConfig();

    // "Connected" means: AI is enabled AND either:
    //   (a) Z.AI SDK is available (hardcoded in dev, or env vars in prod), OR
    //   (b) An OpenAI-compatible provider has an API key configured.
    const hasZai = !config.enabled ? false : (
      // In dev, Z.AI SDK is always available via the hardcoded token.
      // In prod, it's available if Z_AI_BASE_URL + Z_AI_API_KEY env vars are set,
      // OR if the DB has zai.baseUrl + zai.apiKey settings.
      process.env.NODE_ENV !== "production" ||
      !!(process.env.Z_AI_BASE_URL && process.env.Z_AI_API_KEY)
    );
    const hasOpenAiKey = !!(config.apiKey && config.apiKey.length > 10 && !config.apiKey.includes("••••"));

    const connected = config.enabled && (hasZai || hasOpenAiKey);

    return ok({
      enabled: config.enabled,
      provider: config.provider,
      providerId: config.providerId,
      model: config.model || "",
      connected,
      error: connected ? undefined : (
        !config.enabled
          ? "AI is disabled in settings"
          : !hasZai && !hasOpenAiKey
            ? "No AI provider configured"
            : undefined
      ),
    });
  } catch (e: any) {
    return ok({
      enabled: false,
      provider: "unknown",
      providerId: "unknown",
      model: "",
      connected: false,
      error: e?.message?.slice(0, 100) || "Failed to check AI status",
    });
  }
}
