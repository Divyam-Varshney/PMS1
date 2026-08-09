// ============================================================================
// File: src/components/admin/views/AppNotificationsView.tsx
// Purpose: Admin panel → App Notification System. Compose and send in-app
//          notifications to customers, browse delivery history with filters,
//          manage 17 default templates (enable/disable per-template), and
//          view delivery analytics (open rate, click rate, top templates).
//
// 4 Tabs:
//   1. Send Notification  — compose + send to audience (all/selected/individual)
//   2. History            — full notification log with filters + pagination
//   3. Templates          — grid of cards with enable/disable toggles
//   4. Analytics          — stat cards + category breakdown + top templates
//
// API endpoints (already implemented server-side):
//   GET    /api/admin/notifications/templates
//   POST   /api/admin/notifications/send
//   GET    /api/admin/notifications/history
//   GET    /api/admin/notifications/analytics
//   PUT    /api/admin/notifications/template-toggle
// ============================================================================

"use client";

import { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, run } from "../api";
import { PageHeader, TableSkeleton, EmptyState, StatusBadge } from "../ui";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Bell,
  Send,
  History,
  FileText,
  BarChart3,
  Users,
  User,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Tag,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { toast } from "sonner";

// ----------------------------------------------------------------------------
// Types — match the API responses
// ----------------------------------------------------------------------------

interface Template {
  id: string;
  key: string;
  name: string;
  title: string;
  shortMessage: string;
  description?: string | null;
  icon?: string | null;
  deepLink?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  variables?: string | null; // JSON-stringified string[] from Prisma
  category: string;
  priority: string;
  isEnabled: boolean;
  isAutoSend: boolean;
  createdAt: string;
  updatedAt: string;
}

interface NotificationItem {
  id: string;
  customerId: string;
  templateId: string | null;
  title: string;
  shortMessage: string;
  category: string;
  priority: string;
  status: string; // pending | sent | failed
  isRead: boolean;
  isClicked: boolean;
  sentAt: string | null;
  scheduledFor: string | null;
  createdAt: string;
  customer: { id: string; name: string | null; email: string | null } | null;
  template: { id: string; name: string; key: string } | null;
}

interface Customer {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
}

interface AnalyticsResponse {
  total: number;
  sent: number;
  failed: number;
  read: number;
  clicked: number;
  openRate: number;
  clickRate: number;
  byCategory: { category: string; count: number }[];
  byTemplate: {
    templateId: string | null;
    name: string;
    key: string;
    count: number;
  }[];
}

interface SendResult {
  sent?: number;
  skipped?: number;
  failed?: number;
  total?: number;
  audience: "all" | "selected" | "individual";
  id?: string;
  reason?: string;
}

type AudienceMode = "all" | "selected" | "individual";

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

/** Parse the JSON-stringified `variables` field on a Template into a string[].
 *  Returns [] for null / invalid JSON / non-array values. */
function parseVariables(v: string | null | undefined): string[] {
  if (!v) return [];
  try {
    const arr = JSON.parse(v);
    return Array.isArray(arr) ? arr.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

/** Render a template string by replacing {{var}} placeholders with the values
 *  from `vars`. Used for the live preview panel on the Send tab. */
function renderPreview(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

/** Replace `{{var}}` placeholders with a clean — dash for the templates list
 *  preview so unreplaced variables don't show as `{{customerName}}`. */
function renderClean(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? "—");
}

const CATEGORY_BADGE: Record<string, string> = {
  transactional: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40",
  promotional: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/40",
  system: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/40",
};

const PRIORITY_BADGE: Record<string, string> = {
  low: "bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800/40 dark:text-stone-300 dark:border-stone-700/40",
  normal: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/40",
  high: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/40",
  urgent: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/40",
};

function CategoryBadge({ category }: { category: string }) {
  return (
    <Badge variant="outline" className={`text-[10px] uppercase tracking-wide ${CATEGORY_BADGE[category] || CATEGORY_BADGE.transactional}`}>
      {category}
    </Badge>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  return (
    <Badge variant="outline" className={`text-[10px] uppercase tracking-wide ${PRIORITY_BADGE[priority] || PRIORITY_BADGE.normal}`}>
      {priority}
    </Badge>
  );
}

// ============================================================================
// MAIN VIEW
// ============================================================================

export function AppNotificationsView() {
  const [activeTab, setActiveTab] = useState("send");

  return (
    <div>
      <PageHeader
        title="App Notifications"
        description="Send in-app notifications to customers, manage templates, and track delivery performance."
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="mb-4 overflow-x-auto">
          <TabsList className="h-auto w-full sm:w-auto">
            <TabsTrigger value="send" className="gap-1.5 py-1.5">
              <Send className="size-3.5" /> Send
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-1.5 py-1.5">
              <History className="size-3.5" /> History
            </TabsTrigger>
            <TabsTrigger value="templates" className="gap-1.5 py-1.5">
              <FileText className="size-3.5" /> Templates
            </TabsTrigger>
            <TabsTrigger value="analytics" className="gap-1.5 py-1.5">
              <BarChart3 className="size-3.5" /> Analytics
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="send">
          <SendTab onSent={() => setActiveTab("history")} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab />
        </TabsContent>
        <TabsContent value="templates">
          <TemplatesTab />
        </TabsContent>
        <TabsContent value="analytics">
          <AnalyticsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ============================================================================
// TAB 1 — SEND NOTIFICATION
// ============================================================================

function SendTab({ onSent }: { onSent: () => void }) {
  const qc = useQueryClient();

  // Load all templates for the selector
  const { data: templatesData, isLoading: templatesLoading } = useQuery({
    queryKey: ["admin-app-notif-templates"],
    queryFn: () => api.get<{ templates: Template[] }>("/api/admin/notifications/templates"),
  });
  const templates = templatesData?.templates ?? [];

  // Local form state
  const [templateKey, setTemplateKey] = useState("");
  const [audience, setAudience] = useState<AudienceMode>("all");
  const [selectedCustomers, setSelectedCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [scheduledFor, setScheduledFor] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);

  // The currently-selected template object (so we can show its variables +
  // live preview). When the template changes, reset the variables map so we
  // don't carry stale inputs across templates.
  const selectedTemplate = useMemo(
    () => templates.find((t) => t.key === templateKey) || null,
    [templates, templateKey]
  );

  useEffect(() => {
    setVariables({});
    setResult(null);
  }, [templateKey]);

  const variableList = selectedTemplate ? parseVariables(selectedTemplate.variables) : [];

  async function onSend() {
    if (!selectedTemplate) {
      toast.error("Select a template first");
      return;
    }
    if (audience === "individual" && !customerId.trim()) {
      toast.error("Enter a customer ID for individual send");
      return;
    }
    if (audience === "selected" && selectedCustomers.length === 0) {
      toast.error("Pick at least one customer for selected audience");
      return;
    }

    // Confirm broadcasts (could be hundreds of customers)
    if (audience === "all") {
      const ok = confirm(
        "Send this notification to ALL customers with notifications enabled? This cannot be undone."
      );
      if (!ok) return;
    }

    setSending(true);
    setResult(null);

    const body: Record<string, unknown> = {
      templateKey,
      variables,
      audience,
    };
    if (audience === "selected") {
      body.customerIds = selectedCustomers.map((c) => c.id);
    } else if (audience === "individual") {
      body.customerId = customerId.trim();
    }
    if (scheduledFor) {
      body.scheduledFor = new Date(scheduledFor).toISOString();
    }

    const r = await run(
      () => api.post<SendResult>("/api/admin/notifications/send", body),
      { error: "Send failed" }
    );
    setSending(false);

    if (r) {
      setResult(r);
      // Invalidate downstream queries so the History + Analytics tabs show the
      // freshly created notification without a manual refresh.
      qc.invalidateQueries({ queryKey: ["admin-app-notif-history"] });
      qc.invalidateQueries({ queryKey: ["admin-app-notif-analytics"] });
      toast.success(
        audience === "all" || audience === "selected"
          ? `Sent — ${r.sent ?? 0} delivered, ${r.skipped ?? 0} skipped`
          : "Notification sent"
      );
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* COMPOSE FORM */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Send className="size-4 text-emerald-600" /> Compose Notification
          </CardTitle>
          <CardDescription>
            Pick a template, choose your audience, fill in any variables, and send or schedule.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Template Selector */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Template</Label>
            {templatesLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading templates…
              </div>
            ) : (
              <Select value={templateKey} onValueChange={setTemplateKey}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a template" />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.key}>
                      <span className="flex items-center gap-2">
                        <Tag className="size-3 text-muted-foreground" />
                        {t.name}
                        <span className="text-[10px] text-muted-foreground">({t.category})</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Audience Selector */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Audience</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: "all", label: "All Customers", icon: Users },
                  { id: "selected", label: "Selected", icon: Users },
                  { id: "individual", label: "Individual", icon: User },
                ] as { id: AudienceMode; label: string; icon: typeof Users }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const selected = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudience(opt.id)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                      selected
                        ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                        : "border-border text-muted-foreground hover:border-emerald-300 hover:text-foreground"
                    }`}
                  >
                    <Icon className="size-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audience-specific input */}
          {audience === "selected" && (
            <CustomerPicker selected={selectedCustomers} onChange={setSelectedCustomers} />
          )}
          {audience === "individual" && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Customer ID</Label>
              <Input
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                placeholder="cus_xxxxx (from /admin customers list)"
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Open the Customers page, copy the customer ID, and paste it here.
              </p>
            </div>
          )}
          {audience === "all" && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/20 dark:text-amber-300">
              <Bell className="mr-1 inline size-3.5" />
              Broadcast — sends to every customer who has notifications enabled for this template's category.
            </div>
          )}

          {/* Variables */}
          {variableList.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs font-medium">
                Variables ({variableList.length})
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {variableList.map((v) => (
                  <div key={v} className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground font-mono">{`{{${v}}}`}</Label>
                    <Input
                      value={variables[v] ?? ""}
                      onChange={(e) =>
                        setVariables((prev) => ({ ...prev, [v]: e.target.value }))
                      }
                      placeholder={`Enter ${v}`}
                      className="h-9 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          {selectedTemplate && variableList.length === 0 && (
            <p className="text-xs text-muted-foreground">This template has no variables.</p>
          )}

          {/* Schedule */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">
              Schedule (optional)
            </Label>
            <Input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="sm:w-64"
            />
            <p className="text-xs text-muted-foreground">
              Leave blank to send immediately. Scheduled notifications are delivered when their time arrives.
            </p>
          </div>

          {/* Send Button */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Button
              onClick={onSend}
              disabled={sending || !selectedTemplate}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {sending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              {scheduledFor ? "Schedule" : "Send"} Notification
            </Button>
            {result && (
              <Button variant="outline" onClick={() => onSent()} className="gap-1.5">
                <History className="size-4" /> View History
              </Button>
            )}
          </div>

          {/* Delivery Report */}
          {result && <DeliveryReport result={result} />}
        </CardContent>
      </Card>

      {/* PREVIEW PANEL */}
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="size-4 text-emerald-600" /> Preview
          </CardTitle>
          <CardDescription>Live preview of the rendered notification.</CardDescription>
        </CardHeader>
        <CardContent>
          {!selectedTemplate ? (
            <EmptyState
              title="No template selected"
              description="Pick a template on the left to see a live preview."
              icon={<FileText className="size-6" />}
            />
          ) : (
            <div className="space-y-3">
              {/* Phone-ish notification card */}
              <div className="rounded-xl border border-border/60 bg-gradient-to-b from-emerald-50/40 to-background p-3 dark:from-emerald-950/20">
                <div className="flex items-start gap-2">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
                    <Bell className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Pradeep Medical Store
                      </span>
                      <span className="text-[10px] text-muted-foreground">now</span>
                    </div>
                    <div className="mt-0.5 text-sm font-semibold leading-snug">
                      {renderPreview(selectedTemplate.title, variables)}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground leading-relaxed line-clamp-4">
                      {renderClean(selectedTemplate.shortMessage, variables)}
                    </div>
                    {selectedTemplate.ctaLabel && (
                      <div className="mt-2">
                        <span className="inline-flex items-center rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white">
                          {selectedTemplate.ctaLabel}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Template metadata */}
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Template</span>
                  <span className="font-mono text-foreground">{selectedTemplate.key}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Category</span>
                  <CategoryBadge category={selectedTemplate.category} />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Priority</span>
                  <PriorityBadge priority={selectedTemplate.priority} />
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Variables</span>
                  <span>{variableList.length}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Delivery Report — shown after a successful send
// ----------------------------------------------------------------------------

function DeliveryReport({ result }: { result: SendResult }) {
  const isBatch = result.audience === "all" || result.audience === "selected";
  if (!isBatch) {
    // Individual send — single record
    const success = (result.sent ?? 0) > 0 || (result.id ?? "") !== "";
    return (
      <div
        className={`mt-2 rounded-lg border p-3 ${
          success
            ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800/40 dark:bg-emerald-950/20"
            : "border-amber-200 bg-amber-50 dark:border-amber-800/40 dark:bg-amber-950/20"
        }`}
      >
        <div className="flex items-center gap-2">
          {success ? (
            <CheckCircle2 className="size-4 text-emerald-600" />
          ) : (
            <XCircle className="size-4 text-amber-600" />
          )}
          <span className="text-sm font-semibold">
            {success ? "Notification sent" : "Skipped"}
          </span>
        </div>
        {result.reason && (
          <p className="mt-1 text-xs text-muted-foreground">{result.reason}</p>
        )}
      </div>
    );
  }

  // Batch send — show sent / skipped / failed
  const total = result.total ?? (result.sent ?? 0) + (result.skipped ?? 0) + (result.failed ?? 0);
  return (
    <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800/40 dark:bg-emerald-950/20">
      <div className="mb-2 flex items-center gap-2">
        <CheckCircle2 className="size-4 text-emerald-600" />
        <span className="text-sm font-semibold">Delivery Report</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-background/60 p-2">
          <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
            {result.sent ?? 0}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Sent</div>
        </div>
        <div className="rounded-md bg-background/60 p-2">
          <div className="text-lg font-bold text-amber-700 dark:text-amber-300">
            {result.skipped ?? 0}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Skipped</div>
        </div>
        <div className="rounded-md bg-background/60 p-2">
          <div className="text-lg font-bold text-rose-700 dark:text-rose-300">
            {result.failed ?? 0}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Failed</div>
        </div>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        Audience size: {total} customer{total === 1 ? "" : "s"}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Customer Picker — multi-select with debounced search
// ----------------------------------------------------------------------------

function CustomerPicker({
  selected,
  onChange,
}: {
  selected: Customer[];
  onChange: (c: Customer[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isFetching } = useQuery({
    queryKey: ["admin-customers-search", debouncedSearch],
    queryFn: () =>
      api.get<{ items: Customer[]; total: number }>(
        `/api/admin/customers?search=${encodeURIComponent(debouncedSearch)}&pageSize=20`
      ),
    enabled: open && debouncedSearch.length >= 0,
  });

  const customers = data?.items ?? [];
  const selectedIds = new Set(selected.map((c) => c.id));

  function toggle(c: Customer) {
    if (selectedIds.has(c.id)) {
      onChange(selected.filter((x) => x.id !== c.id));
    } else {
      onChange([...selected, c]);
    }
  }

  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium">
        Selected Customers ({selected.length})
      </Label>

      {/* Selected chips */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((c) => (
            <Badge key={c.id} variant="secondary" className="gap-1 pr-1">
              <span className="truncate max-w-32">{c.name || c.email || c.id}</span>
              <button
                type="button"
                onClick={() => toggle(c)}
                className="rounded-full hover:bg-background/60 hover:text-destructive"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {/* Search box */}
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search by name, email, or phone…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className="pl-8"
        />
      </div>

      {/* Dropdown results */}
      {open && (
        <Card className="max-h-64 overflow-y-auto">
          <CardContent className="p-1">
            {isFetching ? (
              <div className="p-3 text-xs text-muted-foreground flex items-center gap-2">
                <Loader2 className="size-3.5 animate-spin" /> Searching…
              </div>
            ) : customers.length === 0 ? (
              <div className="p-3 text-xs text-muted-foreground">
                {debouncedSearch ? "No customers found." : "Start typing to search customers."}
              </div>
            ) : (
              customers.map((c) => {
                const checked = selectedIds.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggle(c)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent transition-colors"
                  >
                    <Checkbox checked={checked} className="pointer-events-none" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{c.name || "—"}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {c.email || c.phone || c.id}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// TAB 2 — HISTORY
// ============================================================================

function HistoryTab() {
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [templateKey, setTemplateKey] = useState("all");
  const [offset, setOffset] = useState(0);
  const limit = 25;

  // Load templates for the template filter dropdown
  const { data: templatesData } = useQuery({
    queryKey: ["admin-app-notif-templates"],
    queryFn: () => api.get<{ templates: Template[] }>("/api/admin/notifications/templates"),
  });
  const templates = templatesData?.templates ?? [];

  const query = useMemo(() => {
    const p = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (category !== "all") p.set("category", category);
    if (status !== "all") p.set("status", status);
    if (templateKey !== "all") p.set("templateKey", templateKey);
    return `?${p.toString()}`;
  }, [offset, category, status, templateKey]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["admin-app-notif-history", category, status, templateKey, offset],
    queryFn: () =>
      api.get<{ items: NotificationItem[]; total: number; limit: number; offset: number }>(
        `/api/admin/notifications/history${query}`
      ),
    placeholderData: (prev) => prev,
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const showingFrom = total === 0 ? 0 : offset + 1;
  const showingTo = Math.min(offset + limit, total);

  function resetPaging() {
    setOffset(0);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4 text-emerald-600" /> Notification History
        </CardTitle>
        <CardDescription>
          Full log of every notification sent. Filter by category, status, or template.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Category</Label>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v);
                resetPaging();
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                <SelectItem value="transactional">Transactional</SelectItem>
                <SelectItem value="promotional">Promotional</SelectItem>
                <SelectItem value="system">System</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Status</Label>
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                resetPaging();
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Template</Label>
            <Select
              value={templateKey}
              onValueChange={(v) => {
                setTemplateKey(v);
                resetPaging();
              }}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All templates</SelectItem>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.key}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Table */}
        {isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No notifications found"
            description="Try adjusting the filters above, or send a new notification from the Send tab."
            icon={<Bell className="size-6" />}
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/60">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Read</TableHead>
                  <TableHead>Clicked</TableHead>
                  <TableHead>Sent Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">
                          {n.customer?.name || "Unknown"}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {n.customer?.email || "—"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="max-w-56 truncate text-sm font-medium" title={n.title}>
                          {n.title}
                        </span>
                        <span
                          className="max-w-56 truncate text-[11px] text-muted-foreground"
                          title={n.shortMessage}
                        >
                          {n.shortMessage}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <CategoryBadge category={n.category} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={n.status} />
                    </TableCell>
                    <TableCell>
                      {n.isRead ? (
                        <CheckCircle2 className="size-4 text-emerald-600" />
                      ) : (
                        <XCircle className="size-4 text-muted-foreground/50" />
                      )}
                    </TableCell>
                    <TableCell>
                      {n.isClicked ? (
                        <CheckCircle2 className="size-4 text-emerald-600" />
                      ) : (
                        <XCircle className="size-4 text-muted-foreground/50" />
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-xs text-foreground">
                          {formatDateTime(n.sentAt || n.createdAt)}
                        </span>
                        {n.scheduledFor && n.status === "pending" && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400">
                            <Clock className="mr-0.5 inline size-2.5" />
                            {formatDateTime(n.scheduledFor)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Pagination */}
        {total > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-muted-foreground">
            <span>
              {isFetching ? "Loading…" : `Showing ${showingFrom}–${showingTo} of ${total}`}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - limit))}
                className="gap-1"
              >
                <ChevronLeft className="size-3.5" /> Prev
              </Button>
              <Badge variant="outline">
                Page {Math.floor(offset / limit) + 1} of {Math.max(1, Math.ceil(total / limit))}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                disabled={offset + limit >= total}
                onClick={() => setOffset((o) => o + limit)}
                className="gap-1"
              >
                Next <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// TAB 3 — TEMPLATES
// ============================================================================

function TemplatesTab() {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState("all");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-app-notif-templates"],
    queryFn: () => api.get<{ templates: Template[] }>("/api/admin/notifications/templates"),
  });
  const templates = data?.templates ?? [];

  const filtered = useMemo(() => {
    if (filterCategory === "all") return templates;
    return templates.filter((t) => t.category === filterCategory);
  }, [templates, filterCategory]);

  const enabledCount = templates.filter((t) => t.isEnabled).length;

  async function toggle(t: Template) {
    setBusyId(t.id);
    const r = await run(
      () => api.put(`/api/admin/notifications/template-toggle`, {
        templateId: t.id,
        isEnabled: !t.isEnabled,
      }),
      {
        success: `${t.name} ${t.isEnabled ? "disabled" : "enabled"}`,
        error: "Toggle failed",
      }
    );
    setBusyId(null);
    if (r) {
      qc.invalidateQueries({ queryKey: ["admin-app-notif-templates"] });
    }
  }

  return (
    <div className="space-y-4">
      {/* Stat + filter row */}
      <Card>
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <FileText className="size-5" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Templates</div>
              <div className="text-xl font-semibold tabular-nums">
                {enabledCount} / {templates.length} active
              </div>
            </div>
          </div>
          <div className="w-full sm:w-48">
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                <SelectItem value="transactional">Transactional</SelectItem>
                <SelectItem value="promotional">Promotional</SelectItem>
                <SelectItem value="system">System</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card>
          <CardContent className="pt-4">
            <TableSkeleton rows={4} cols={2} />
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No templates found"
          description="Templates are seeded on first API hit. Try reloading."
          icon={<FileText className="size-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((t) => {
            const vars = parseVariables(t.variables);
            return (
              <Card
                key={t.id}
                className={`relative transition-all ${
                  t.isEnabled
                    ? "border-border/70 hover:border-emerald-300/70 hover:shadow-md"
                    : "border-border/40 opacity-70"
                }`}
              >
                <CardContent className="pt-5">
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold leading-tight">{t.name}</h3>
                      </div>
                      <code className="mt-0.5 inline-block text-[10px] font-mono text-muted-foreground bg-muted/50 rounded px-1 py-0.5">
                        {t.key}
                      </code>
                    </div>
                    <Switch
                      checked={t.isEnabled}
                      disabled={busyId === t.id}
                      onCheckedChange={() => toggle(t)}
                      aria-label={`Toggle ${t.name}`}
                    />
                  </div>

                  {/* Badges */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <CategoryBadge category={t.category} />
                    <PriorityBadge priority={t.priority} />
                    {t.isAutoSend && (
                      <Badge variant="outline" className="text-[10px] uppercase tracking-wide bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/40">
                        Auto
                      </Badge>
                    )}
                  </div>

                  {/* Title preview */}
                  <div className="mt-3 space-y-1.5">
                    <div>
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Title
                      </div>
                      <div className="text-sm font-medium leading-snug line-clamp-2">
                        {renderClean(t.title, {})}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Message
                      </div>
                      <div className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {renderClean(t.shortMessage, {})}
                      </div>
                    </div>
                  </div>

                  {/* Variables footer */}
                  {vars.length > 0 && (
                    <div className="mt-3 border-t border-border/40 pt-2">
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Variables ({vars.length})
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {vars.map((v) => (
                          <code
                            key={v}
                            className="rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
                          >{`{{${v}}}`}</code>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Busy overlay */}
                  {busyId === t.id && (
                    <div className="absolute right-3 top-3">
                      <Loader2 className="size-3.5 animate-spin text-emerald-600" />
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB 4 — ANALYTICS
// ============================================================================

function AnalyticsTab() {
  const [days, setDays] = useState(30);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-app-notif-analytics", days],
    queryFn: () => api.get<AnalyticsResponse>(`/api/admin/notifications/analytics?days=${days}`),
  });

  // Also fetch templates count for the "Active Templates" stat card
  const { data: templatesData } = useQuery({
    queryKey: ["admin-app-notif-templates"],
    queryFn: () => api.get<{ templates: Template[] }>("/api/admin/notifications/templates"),
  });
  const activeTemplates = templatesData?.templates.filter((t) => t.isEnabled).length ?? 0;

  const a = data;
  const maxCat = a ? Math.max(...a.byCategory.map((c) => c.count), 1) : 1;
  const maxTpl = a ? Math.max(...a.byTemplate.map((t) => t.count), 1) : 1;

  return (
    <div className="space-y-4">
      {/* Header row with range selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <BarChart3 className="size-5 text-emerald-600" /> Delivery Analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            Performance over the last {days} days.
          </p>
        </div>
        <div className="w-full sm:w-40">
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          label="Total Sent"
          value={a?.total ?? 0}
          icon={<Send className="size-4" />}
          loading={isLoading}
          tone="emerald"
        />
        <StatCard
          label="Delivered"
          value={a?.sent ?? 0}
          icon={<CheckCircle2 className="size-4" />}
          loading={isLoading}
          tone="emerald"
        />
        <StatCard
          label="Open Rate"
          value={a ? `${a.openRate}%` : "—"}
          icon={<Bell className="size-4" />}
          loading={isLoading}
          tone="amber"
        />
        <StatCard
          label="Click Rate"
          value={a ? `${a.clickRate}%` : "—"}
          icon={<Tag className="size-4" />}
          loading={isLoading}
          tone="cyan"
        />
        <StatCard
          label="Failed"
          value={a?.failed ?? 0}
          icon={<XCircle className="size-4" />}
          loading={isLoading}
          tone="rose"
        />
        <StatCard
          label="Active Templates"
          value={activeTemplates}
          icon={<FileText className="size-4" />}
          loading={isLoading}
          tone="emerald"
        />
      </div>

      {/* Breakdown cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* By category */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Tag className="size-4 text-emerald-600" /> By Category
            </CardTitle>
            <CardDescription>Distribution of notifications sent.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : !a || a.byCategory.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data for this range.</p>
            ) : (
              <div className="space-y-3">
                {a.byCategory.map((c) => {
                  const pct = Math.round((c.count / maxCat) * 100);
                  return (
                    <div key={c.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5">
                          <CategoryBadge category={c.category} />
                        </span>
                        <span className="font-semibold tabular-nums">{c.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top templates */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="size-4 text-emerald-600" /> Top Templates
            </CardTitle>
            <CardDescription>Top 5 templates by usage.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : !a || a.byTemplate.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data for this range.</p>
            ) : (
              <div className="space-y-3">
                {a.byTemplate.map((t, i) => {
                  const pct = Math.round((t.count / maxTpl) * 100);
                  return (
                    <div key={t.templateId || `tpl-${i}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded bg-emerald-100 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            {i + 1}
                          </span>
                          <span className="truncate font-medium">{t.name}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{t.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {t.key && (
                        <code className="text-[10px] font-mono text-muted-foreground">{t.key}</code>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Stat Card — small reusable card for the analytics grid
// ----------------------------------------------------------------------------

const STAT_TONES: Record<string, string> = {
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  cyan: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
};

function StatCard({
  label,
  value,
  icon,
  loading,
  tone = "emerald",
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  loading?: boolean;
  tone?: keyof typeof STAT_TONES | string;
}) {
  return (
    <Card className="admin-stat-card">
      <CardContent className="flex items-center gap-3 pt-5">
        <div className={`flex size-10 items-center justify-center rounded-lg ${STAT_TONES[tone] || STAT_TONES.emerald}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground truncate">{label}</div>
          <div className="text-xl font-semibold tabular-nums">
            {loading ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : value}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
