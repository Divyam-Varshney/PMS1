// ============================================================================
// File: src/components/admin/AiStatusIndicator.tsx
// Purpose: Small pill-shaped indicator that shows whether the AI provider is
//          connected (green) or disconnected (red). Displayed in the admin
//          header next to the search bar so admins have immediate visibility
//          into AI service availability.
//
//          The indicator polls /api/admin/ai/status every 60 seconds. It uses
//          a lightweight HEAD-style request to minimize overhead. The status
//          is cached in React Query with a 60s staleTime so navigation between
//          views doesn't re-trigger the check.
//
//          Visual states:
//            🟢 connected  — AI provider is configured and reachable
//            🟡 checking   — Checking status (initial load)
//            🔴 disconnected — AI provider not configured or unreachable
// ============================================================================

"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Sparkles, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface AiStatusResponse {
  enabled: boolean;
  provider: string;
  providerId: string;
  model: string;
  connected: boolean;
  error?: string;
}

export function AiStatusIndicator() {
  const { data, isLoading } = useQuery<AiStatusResponse>({
    queryKey: ["admin-ai-status"],
    queryFn: () => api.get<AiStatusResponse>("/api/admin/ai/status"),
    staleTime: 60 * 1000, // 60s — don't re-check on every view switch
    refetchInterval: 60 * 1000, // Poll every 60s
    retry: 1,
  });

  const connected = data?.connected && data?.enabled;
  const providerLabel = data?.providerId
    ? data.providerId.charAt(0).toUpperCase() + data.providerId.slice(1)
    : "AI";

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
              connected
                ? "border-emerald-200/60 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive/10 dark:bg-destructive/10"
            )}
            aria-label={`AI ${connected ? "connected" : "disconnected"} — ${providerLabel}`}
          >
            {isLoading ? (
              <Loader2 className="size-3 animate-spin" />
            ) : connected ? (
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
              </span>
            ) : (
              <span className="relative flex size-2.5">
                <span className="relative inline-flex size-2.5 rounded-full bg-destructive" />
              </span>
            )}
            <span className="hidden sm:inline">{providerLabel}</span>
            <Sparkles className="size-3 sm:hidden" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" className="text-xs">
          {isLoading ? (
            <span className="flex items-center gap-1.5">
              <Loader2 className="size-3 animate-spin" /> Checking AI status…
            </span>
          ) : connected ? (
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="size-3 text-emerald-500" />
              AI Connected — {providerLabel}
              {data?.model ? ` · ${data.model}` : ""}
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              <XCircle className="size-3 text-destructive" />
              AI Disconnected
              {data?.error ? ` — ${data.error.slice(0, 60)}` : " — Check Settings → AI"}
            </span>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
