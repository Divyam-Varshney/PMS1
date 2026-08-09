"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { PageHeader } from "../ui";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "sonner";
import {
  Bell, Send, Users, User, Smartphone, Sparkles, AlertCircle,
  CheckCircle2, TrendingUp, Loader2,
} from "lucide-react";

interface PushStats {
  configured: boolean;
  total: number;
  active: number;
  inactive: number;
  recent7d: number;
}

interface PushResult {
  sent: number;
  failed: number;
  pruned: number;
  total?: number;
  audience: "all" | "customer";
}

const TEMPLATES = [
  { id: "order", name: "Order Update", title: "📦 Order Status Updated", body: "Your order #{orderId} is now {status}. Track delivery in the app.", url: "/" },
  { id: "back-in-stock", name: "Back in Stock", title: "✅ Back in Stock!", body: "{productName} is now available. Order before it sells out again!", url: "/" },
  { id: "festival", name: "Festival Offer", title: "🎉 Festival Special — {discount}% OFF!", body: "Celebrate with {discount}% off on all wellness products. Use code {code}.", url: "/" },
  { id: "refill", name: "Refill Reminder", title: "💊 Time to Refill", body: "Your {productName} may be running low. Reorder now for same-day delivery.", url: "/" },
  { id: "flash-sale", name: "Flash Sale", title: "⚡ Flash Sale — 24 Hours Only!", body: "Up to 40% off on pain relief & fever medicines. Limited stock, hurry!", url: "/" },
  { id: "welcome", name: "Welcome", title: "👋 Welcome to PMS!", body: "Use code WELCOME100 for ₹100 off your first order. Fast delivery in Mathura!", url: "/" },
];

export function PushSenderView() {
  const [audience, setAudience] = useState<"all" | "customer">("all");
  const [customerId, setCustomerId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [tag, setTag] = useState("");
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<PushResult | null>(null);

  const { data: stats, isLoading: statsLoading } = useQuery<PushStats>({
    queryKey: ["admin-push-stats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/push/stats");
      const json = await res.json();
      return json.data;
    },
    refetchInterval: 30_000,
  });

  const applyTemplate = (tplId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setTitle(tpl.title);
    setBody(tpl.body);
    setUrl(tpl.url);
    setTag(`admin-${tplId}-${Date.now()}`);
  };

  const handleSend = async () => {
    if (!title.trim() || !body.trim()) {
      toast.error("Missing fields", { description: "Title and body are required." });
      return;
    }
    if (audience === "customer" && !customerId.trim()) {
      toast.error("Customer ID required", { description: "Enter a customer ID or switch to broadcast mode." });
      return;
    }
    setSending(true);
    setLastResult(null);
    try {
      const result = await api.post<PushResult>("/api/admin/push/send", {
        title, body, url,
        tag: tag || undefined,
        audience,
        customerId: audience === "customer" ? customerId : undefined,
      });
      setLastResult(result);
      toast.success(
        result.sent > 0 ? "Push sent" : "No recipients",
        result.sent > 0
          ? `Delivered to ${result.sent} device${result.sent === 1 ? "" : "s"}${
              result.failed > 0 ? `, ${result.failed} failed` : ""
            }${result.pruned > 0 ? `, ${result.pruned} stale removed` : ""}`
          : "No active subscriptions found for this audience."
      );
    } catch (err: any) {
      toast.error("Send failed", err?.message || "Unknown error");
    } finally {
      setSending(false);
    }
  };

  if (!stats?.configured) {
    return (
      <div className="space-y-6">
        <PageHeader title="Push Notifications" description="Send browser push notifications to your customers" icon={Bell} />
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="flex items-start gap-3 pt-6">
            <AlertCircle className="size-5 text-amber-600 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h3 className="font-semibold text-amber-900">Push not configured</h3>
              <p className="text-sm text-amber-800">
                VAPID keys are missing. Add <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">VAPID_PUBLIC_KEY</code> and{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">VAPID_PRIVATE_KEY</code> to your .env file. Run{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">bun run scripts/gen-vapid.mjs</code> to generate keys.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Push Notifications" description="Send browser push notifications to your customers" icon={Bell} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label="Total Subscribers" value={stats?.total ?? 0} color="emerald" loading={statsLoading} />
        <StatCard icon={CheckCircle2} label="Active Devices" value={stats?.active ?? 0} color="emerald" loading={statsLoading} />
        <StatCard icon={TrendingUp} label="New (7 days)" value={stats?.recent7d ?? 0} color="teal" loading={statsLoading} />
        <StatCard icon={AlertCircle} label="Inactive / Pruned" value={stats?.inactive ?? 0} color="amber" loading={statsLoading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="size-5 text-emerald-600" />
              Compose Notification
            </CardTitle>
            <CardDescription>
              Push notifications appear on customers&apos; devices even when they&apos;re not on the website.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">Quick Templates</Label>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((tpl) => (
                  <Button key={tpl.id} type="button" variant="outline" size="sm" onClick={() => applyTemplate(tpl.id)} className="h-8 gap-1.5 text-xs">
                    <Sparkles className="size-3" />
                    {tpl.name}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">Audience</Label>
              <RadioGroup value={audience} onValueChange={(v) => setAudience(v as "all" | "customer")} className="flex gap-4">
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="all" id="aud-all" />
                  <Label htmlFor="aud-all" className="cursor-pointer font-normal">
                    <Users className="inline size-4 mr-1" />
                    All subscribers ({stats?.active ?? 0})
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="customer" id="aud-one" />
                  <Label htmlFor="aud-one" className="cursor-pointer font-normal">
                    <User className="inline size-4 mr-1" />
                    Single customer
                  </Label>
                </div>
              </RadioGroup>
              {audience === "customer" && (
                <Input placeholder="Customer ID (e.g. cmsxxxxx)" value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="mt-2" />
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="title">Title <span className="text-destructive">*</span></Label>
              <Input id="title" placeholder="e.g. 📦 Order Status Updated" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
              <p className="text-xs text-muted-foreground">{title.length}/80 characters</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="body">Message <span className="text-destructive">*</span></Label>
              <Textarea id="body" placeholder="Notification body text..." value={body} onChange={(e) => setBody(e.target.value)} maxLength={200} rows={3} />
              <p className="text-xs text-muted-foreground">{body.length}/200 characters</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="url">Click-through URL</Label>
                <Input id="url" placeholder="/" value={url} onChange={(e) => setUrl(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tag">Tag (grouping)</Label>
                <Input id="tag" placeholder="auto-generated" value={tag} onChange={(e) => setTag(e.target.value)} />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button onClick={handleSend} disabled={sending || !title.trim() || !body.trim()} className="bg-emerald-600 hover:bg-emerald-700">
                {sending ? (
                  <><Loader2 className="size-4 animate-spin" /> Sending...</>
                ) : (
                  <><Send className="size-4" /> Send Push Notification</>
                )}
              </Button>
              <span className="text-xs text-muted-foreground">
                {audience === "all"
                  ? `Will deliver to ${stats?.active ?? 0} active device${(stats?.active ?? 0) === 1 ? "" : "s"}`
                  : "Will deliver to that customer's devices"}
              </span>
            </div>

            {lastResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="size-5 text-emerald-600 mt-0.5" />
                  <div className="flex-1 space-y-1">
                    <p className="font-semibold text-emerald-900">Delivery Report</p>
                    <div className="grid grid-cols-2 gap-2 text-sm text-emerald-800 sm:grid-cols-4">
                      <div><span className="font-medium">Sent:</span> {lastResult.sent}</div>
                      <div><span className="font-medium">Failed:</span> {lastResult.failed}</div>
                      <div><span className="font-medium">Pruned:</span> {lastResult.pruned}</div>
                      {lastResult.total !== undefined && (
                        <div><span className="font-medium">Total:</span> {lastResult.total}</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="size-5 text-emerald-600" />
              Live Preview
            </CardTitle>
            <CardDescription>How the notification appears on a phone</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mx-auto w-full max-w-[260px]">
              <div className="rounded-[2rem] border-4 border-gray-800 bg-gray-900 p-2 shadow-xl">
                <div className="rounded-[1.5rem] bg-gradient-to-br from-emerald-50 to-teal-100 p-4">
                  <div className="mb-4 flex items-center justify-between text-[10px] font-medium text-gray-600">
                    <span>9:41</span><span>PMS</span><span>100%</span>
                  </div>
                  <div className="rounded-xl bg-white p-3 shadow-md">
                    <div className="flex items-start gap-2">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
                        <Bell className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="truncate text-xs font-semibold text-gray-900">PMS</p>
                          <span className="text-[9px] text-gray-500">now</span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-gray-900 leading-tight">
                          {title || "Notification title"}
                        </p>
                        <p className="mt-1 text-[11px] text-gray-600 leading-snug line-clamp-3">
                          {body || "Notification body will appear here. Keep it concise and actionable."}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-6 text-center text-[10px] font-medium text-gray-500">
                    🔒 Slide to unlock
                  </div>
                </div>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Push notifications appear on the lock screen and notification tray.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon, label, value, color, loading,
}: {
  icon: typeof Bell; label: string; value: number;
  color: "emerald" | "teal" | "amber"; loading?: boolean;
}) {
  const colors = {
    emerald: "from-emerald-500 to-teal-600 text-emerald-50",
    teal: "from-teal-500 to-cyan-600 text-teal-50",
    amber: "from-amber-500 to-orange-600 text-amber-50",
  };
  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${colors[color]}`}>
            <Icon className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            {loading ? (
              <div className="mt-1 h-6 w-12 animate-pulse rounded bg-muted" />
            ) : (
              <p className="text-2xl font-bold leading-tight">{value.toLocaleString()}</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
