// ============================================================================
// File: src/components/admin/views/HealthBundlesView.tsx
// Purpose: Admin CRUD for Health Bundles — curated combo packs shown on the
//          customer homepage. Admin can create, edit, delete, and reorder
//          bundles. Each bundle has a theme, emoji, gradient, and a list of
//          products.
// ============================================================================

"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, run } from "../api";
import { PageHeader, EmptyState } from "../ui";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Plus, Trash2, Pencil, Loader2, Package, Search, X, Check,
} from "lucide-react";
import { toast } from "sonner";

interface HealthBundle {
  id: string;
  title: string;
  description: string | null;
  emoji: string;
  gradient: string;
  accentColor: string;
  productIds: string; // JSON string
  productCount: number;
  discountPct: number;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
}

interface Product {
  id: string;
  name: string;
  sellingPrice: number;
  brand?: { name: string } | null;
}

// Gradient presets
const GRADIENTS = [
  { value: "from-sky-50 to-cyan-100", label: "Sky → Cyan" },
  { value: "from-emerald-50 to-teal-100", label: "Emerald → Teal" },
  { value: "from-amber-50 to-orange-100", label: "Amber → Orange" },
  { value: "from-pink-50 to-rose-100", label: "Pink → Rose" },
  { value: "from-violet-50 to-purple-100", label: "Violet → Purple" },
  { value: "from-blue-50 to-indigo-100", label: "Blue → Indigo" },
];

const ACCENTS = [
  { value: "text-sky-700", label: "Sky" },
  { value: "text-emerald-700", label: "Emerald" },
  { value: "text-amber-700", label: "Amber" },
  { value: "text-rose-700", label: "Rose" },
  { value: "text-violet-700", label: "Violet" },
  { value: "text-blue-700", label: "Blue" },
];

const EMOJIS = ["🤧", "🩺", "💪", "👶", "💊", "🌿", "❤️", "🦷", "👁️", "🧴", "📦", "⭐"];

export function HealthBundlesView() {
  const qc = useQueryClient();
  const [editingBundle, setEditingBundle] = useState<HealthBundle | null>(null);
  const [showForm, setShowForm] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-health-bundles"],
    queryFn: () => api.get<{ items: HealthBundle[] }>("/api/admin/health-bundles"),
  });

  const bundles = data?.items ?? [];

  async function toggleActive(bundle: HealthBundle) {
    const r = await run(
      () => api.put(`/api/admin/health-bundles/${bundle.id}`, { isActive: !bundle.isActive }),
      { success: `Bundle ${!bundle.isActive ? "activated" : "deactivated"}`, error: "Update failed", silent: true }
    );
    if (r) qc.invalidateQueries({ queryKey: ["admin-health-bundles"] });
  }

  async function deleteBundle(bundle: HealthBundle) {
    if (!confirm(`Delete "${bundle.title}"? This cannot be undone.`)) return;
    const r = await run(
      () => api.del(`/api/admin/health-bundles/${bundle.id}`),
      { success: "Bundle deleted", error: "Delete failed", silent: true }
    );
    if (r) qc.invalidateQueries({ queryKey: ["admin-health-bundles"] });
  }

  return (
    <div>
      <PageHeader
        title="Health Bundles"
        description="Curated combo packs shown on the customer homepage. Each bundle groups complementary products to increase average order value."
        actions={
          <Button
            onClick={() => {
              setEditingBundle(null);
              setShowForm(true);
            }}
            className="gap-1.5"
          >
            <Plus className="size-4" /> New Bundle
          </Button>
        }
      />

      {isLoading ? (
        <Card><CardContent className="pt-6 flex justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </CardContent></Card>
      ) : bundles.length === 0 ? (
        <EmptyState
          title="No health bundles yet"
          description="Create your first bundle to show curated product combos on the homepage."
          icon={<Package className="size-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bundles.map((bundle) => (
            <Card key={bundle.id} className={!bundle.isActive ? "opacity-60" : ""}>
              <CardContent className="pt-5">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-3xl">{bundle.emoji}</span>
                    <div>
                      <h3 className="font-semibold text-sm">{bundle.title}</h3>
                      <p className="text-xs text-muted-foreground">{bundle.productCount} products</p>
                    </div>
                  </div>
                  <Badge variant={bundle.isActive ? "secondary" : "outline"}>
                    {bundle.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                {bundle.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-3">{bundle.description}</p>
                )}
                <div className="flex items-center gap-2 mb-3">
                  <div className={`h-4 flex-1 rounded bg-gradient-to-r ${bundle.gradient}`} />
                  <span className={`text-xs font-medium ${bundle.accentColor}`}>Accent</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={bundle.isActive}
                      onCheckedChange={() => toggleActive(bundle)}
                    />
                    <span className="text-xs text-muted-foreground">
                      {bundle.isActive ? "Visible" : "Hidden"}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      onClick={() => {
                        setEditingBundle(bundle);
                        setShowForm(true);
                      }}
                      title="Edit bundle"
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive"
                      onClick={() => deleteBundle(bundle)}
                      title="Delete bundle"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {showForm && (
        <BundleForm
          bundle={editingBundle}
          onClose={() => {
            setShowForm(false);
            setEditingBundle(null);
          }}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["admin-health-bundles"] });
            setShowForm(false);
            setEditingBundle(null);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bundle Form — create/edit dialog with product selector
// ---------------------------------------------------------------------------

function BundleForm({
  bundle,
  onClose,
  onSaved,
}: {
  bundle: HealthBundle | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(bundle?.title || "");
  const [description, setDescription] = useState(bundle?.description || "");
  const [emoji, setEmoji] = useState(bundle?.emoji || "📦");
  const [gradient, setGradient] = useState(bundle?.gradient || GRADIENTS[0].value);
  const [accentColor, setAccentColor] = useState(bundle?.accentColor || ACCENTS[0].value);
  const [discountPct, setDiscountPct] = useState(bundle ? Number(bundle.discountPct) : 0);
  const [displayOrder, setDisplayOrder] = useState(bundle?.displayOrder || 0);
  const [isActive, setIsActive] = useState(bundle?.isActive ?? true);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(() => {
    if (!bundle) return [];
    try { return JSON.parse(bundle.productIds); } catch { return []; }
  });
  const [productSearch, setProductSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Fetch products for selection
  const { data: productsData } = useQuery({
    queryKey: ["admin-products-for-bundles", productSearch],
    queryFn: () => api.get<{ items: Product[]; total: number }>(
      `/api/admin/products?pageSize=50&search=${encodeURIComponent(productSearch)}`
    ),
  });
  const products = productsData?.items ?? [];

  const toggleProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const selectedProducts = products.filter((p) => selectedProductIds.includes(p.id));

  async function save() {
    if (!title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (selectedProductIds.length < 2) {
      toast.error("At least 2 products are required");
      return;
    }

    setSaving(true);
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      emoji,
      gradient,
      accentColor,
      productIds: selectedProductIds,
      discountPct,
      displayOrder,
      isActive,
    };

    const r = bundle
      ? await run(() => api.put(`/api/admin/health-bundles/${bundle.id}`, payload), {
          success: "Bundle updated",
          error: "Update failed",
          silent: true,
        })
      : await run(() => api.post("/api/admin/health-bundles", payload), {
          success: "Bundle created",
          error: "Create failed",
          silent: true,
        });

    setSaving(false);
    if (r) onSaved();
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{bundle ? "Edit Bundle" : "New Health Bundle"}</DialogTitle>
          <DialogDescription>
            Create a curated combo of products. Customers can add the entire bundle to cart.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Title + Emoji */}
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <div>
              <Label className="text-xs">Title *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Cold & Flu Kit"
                maxLength={100}
              />
            </div>
            <div>
              <Label className="text-xs">Emoji</Label>
              <Select value={emoji} onValueChange={setEmoji}>
                <SelectTrigger className="w-20 text-2xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {EMOJIS.map((e) => (
                    <SelectItem key={e} value={e} className="text-2xl">{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Description */}
          <div>
            <Label className="text-xs">Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Everything you need to fight off the seasonal cold"
              rows={2}
              maxLength={200}
            />
          </div>

          {/* Gradient + Accent */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Gradient</Label>
              <Select value={gradient} onValueChange={setGradient}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {GRADIENTS.map((g) => (
                    <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className={`mt-1 h-3 rounded bg-gradient-to-r ${gradient}`} />
            </div>
            <div>
              <Label className="text-xs">Accent Color</Label>
              <Select value={accentColor} onValueChange={setAccentColor}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ACCENTS.map((a) => (
                    <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className={`mt-1 text-xs font-medium ${accentColor}`}>Sample text</p>
            </div>
          </div>

          {/* Discount + Order + Active */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Discount %</Label>
              <Input
                type="number"
                value={discountPct}
                onChange={(e) => setDiscountPct(Number(e.target.value) || 0)}
                min={0}
                max={100}
                step={0.1}
              />
            </div>
            <div>
              <Label className="text-xs">Display Order</Label>
              <Input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value) || 0)}
                min={0}
              />
            </div>
            <div className="flex flex-col justify-end">
              <Label className="text-xs">Active</Label>
              <div className="flex items-center gap-2 h-9">
                <Switch checked={isActive} onCheckedChange={setIsActive} />
                <span className="text-xs text-muted-foreground">
                  {isActive ? "Visible" : "Hidden"}
                </span>
              </div>
            </div>
          </div>

          {/* Product Selector */}
          <div>
            <Label className="text-xs">Products * (select 2+)</Label>
            {selectedProductIds.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {selectedProducts.map((p) => (
                  <Badge key={p.id} variant="secondary" className="gap-1">
                    {p.name}
                    <button onClick={() => toggleProduct(p.id)} className="ml-0.5">
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search products to add..."
                className="pl-8"
              />
            </div>
            <div className="mt-2 max-h-48 overflow-y-auto rounded-md border">
              {products
                .filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase()))
                .slice(0, 20)
                .map((p) => {
                  const selected = selectedProductIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => toggleProduct(p.id)}
                      className={`flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm transition-colors last:border-0 hover:bg-accent ${
                        selected ? "bg-emerald-50 dark:bg-emerald-950/30" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-medium truncate block">{p.name}</span>
                        {p.brand?.name && (
                          <span className="text-xs text-muted-foreground">{p.brand.name}</span>
                        )}
                      </div>
                      {selected && <Check className="size-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={saving} className="gap-1.5">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              {bundle ? "Save Changes" : "Create Bundle"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
