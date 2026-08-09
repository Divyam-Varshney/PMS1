// ============================================================================
// File: src/components/customer/health-bundles-section.tsx
// Purpose: Homepage section showing curated "Health Bundles" — themed combos
//          of real products. Now fetches from DB via /api/health-bundles
//          (admin-managed via Admin Panel → Catalog → Health Bundles).
//
//          Each bundle shows 2-3 product thumbnails, combined price, savings,
//          and an "Add Bundle to Cart" CTA.
// ============================================================================

"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Sparkles, Plus, ShoppingCart, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api, qk, Product } from "./api";
import { ProductImage } from "@/components/shared/product-image";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/format";

// ---------------------------------------------------------------------------
// Types — matches the API response from /api/health-bundles
// ---------------------------------------------------------------------------

type BundleProduct = Product;

interface HealthBundle {
  id: string;
  title: string;
  description: string | null;
  emoji: string;
  gradient: string;
  accentColor: string;
  discountPct: number;
  products: BundleProduct[];
  combinedPrice: number;
  combinedMrp: number;
  savings: number;
  savingsPct: number;
  itemCount: number;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function HealthBundlesSection() {
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["customer", "health-bundles"],
    queryFn: () => api<{ items: HealthBundle[] }>("/api/health-bundles"),
    staleTime: 5 * 60 * 1000, // 5 min
  });

  const bundles = data?.items ?? [];

  if (bundles.length === 0) return null;

  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <Badge className="mb-2 gap-1 bg-amber-100 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300">
            <Sparkles className="size-3" /> Save more
          </Badge>
          <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Health Bundles
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Curated combos of complementary products — buy together and save time
          </p>
        </div>
      </div>

      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-60px" }}
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1 } } }}
        className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-4"
      >
        {bundles.map((bundle) => (
          <BundleCard key={bundle.id} bundle={bundle} />
        ))}
      </motion.div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Single bundle card
// ---------------------------------------------------------------------------

function BundleCard({ bundle }: { bundle: HealthBundle }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);

  const addBundleMutation = useMutation({
    mutationFn: async () => {
      // Use the dedicated add-bundle endpoint — adds all products in one
      // API call (faster than N sequential calls) and handles bundle discounts.
      return api.post<{ bundleAdded: { bundleTitle: string; productCount: number; discountPct: number } }>(
        "/api/cart/add-bundle",
        { bundleId: bundle.id }
      );
    },
    onMutate: () => setAdding(true),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: qk.cart });
      const discountNote = data?.bundleAdded?.discountPct > 0
        ? ` · ${data.bundleAdded.discountPct}% bundle discount applied`
        : "";
      toast.success(`Added ${bundle.title} to cart`, {
        description: `${bundle.itemCount} items · ${formatCurrency(bundle.combinedPrice)}${discountNote}`,
      });
    },
    onError: (e: Error) => {
      if (e.message.includes("Unauthorized") || e.message.includes("401")) {
        toast.info("Please login to add items to your cart");
      } else {
        toast.error(e.message || "Failed to add bundle to cart");
      }
    },
    onSettled: () => setAdding(false),
  });

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
      }}
      whileHover={{ y: -4 }}
      className={`group flex w-72 shrink-0 flex-col overflow-hidden rounded-3xl border border-amber-200/60 bg-gradient-to-br ${bundle.gradient} p-4 shadow-sm transition-shadow hover:shadow-xl hover:shadow-amber-200/40 sm:w-auto`}
    >
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-3xl" role="img" aria-hidden>{bundle.emoji}</span>
          <div>
            <h3 className="text-sm font-bold leading-tight text-foreground sm:text-base">
              {bundle.title}
            </h3>
            {bundle.description && (
              <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground sm:text-xs">
                {bundle.description}
              </p>
            )}
          </div>
        </div>
        {bundle.savingsPct > 0 && (
          <Badge className="shrink-0 bg-amber-500 text-[10px] text-white">
            Save {bundle.savingsPct}%
          </Badge>
        )}
        {bundle.discountPct > 0 && (
          <Badge className="shrink-0 bg-violet-600 text-[10px] text-white">
            {bundle.discountPct}% Bundle Off
          </Badge>
        )}
      </div>

      {/* Product thumbnails */}
      <div className="mb-3 flex items-center justify-center gap-1.5 rounded-2xl bg-white/60 p-2 backdrop-blur-sm">
        {bundle.products.map((p, i) => (
          <div key={p.id} className="flex items-center">
            <div className="size-12 overflow-hidden rounded-lg bg-white shadow-sm sm:size-14">
              <ProductImage
                name={p.name}
                brandName={p.brand?.name}
                primaryImage={p.primaryImage}
                images={p.images}
                size="sm"
                className="!h-full !w-full !text-lg"
              />
            </div>
            {i < bundle.products.length - 1 && (
              <Plus className="mx-0.5 size-3 text-muted-foreground" />
            )}
          </div>
        ))}
      </div>

      {/* Price + CTA */}
      <div className="mt-auto space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-bold text-foreground">
                {formatCurrency(bundle.combinedPrice)}
              </span>
              {bundle.savings > 0 && (
                <span className="text-xs text-muted-foreground line-through">
                  {formatCurrency(bundle.combinedMrp)}
                </span>
              )}
            </div>
            {bundle.savings > 0 && (
              <p className={`text-[11px] font-semibold ${bundle.accentColor}`}>
                Save {formatCurrency(bundle.savings)}
              </p>
            )}
          </div>
          <span className="text-[10px] text-muted-foreground">
            {bundle.itemCount} items
          </span>
        </div>
        <Button
          size="sm"
          onClick={() => addBundleMutation.mutate()}
          disabled={adding}
          className="w-full gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
        >
          {adding ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ShoppingCart className="size-3.5" />
          )}
          {adding ? "Adding..." : "Add Bundle to Cart"}
        </Button>
      </div>
    </motion.div>
  );
}
