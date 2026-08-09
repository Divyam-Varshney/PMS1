// ============================================================================
// File: src/components/customer/campaign-view.tsx
// Purpose: Customer-facing campaign/landing page. Displays a published
//          campaign with hero banner, featured products, and categories.
// ============================================================================

"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { useUI } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/shared/product-card";
import { ProductImage } from "@/components/shared/product-image";
import { ArrowRight, Calendar, Tag, ChevronLeft, Megaphone } from "lucide-react";
import { formatCurrency } from "@/lib/format";

interface CampaignData {
  id: string;
  title: string;
  slug: string;
  type: string;
  bannerImage: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroCtaText: string | null;
  heroCtaLink: string | null;
  promoText: string | null;
  startDate: string | null;
  endDate: string | null;
  products: any[];
  categories: any[];
}

export function CampaignView({ slug }: { slug: string }) {
  const navigate = useUI((s) => s.navigate);

  const { data: campaign, isLoading } = useQuery({
    queryKey: ["campaign", slug],
    queryFn: () => api.get<CampaignData>(`/api/campaigns/${slug}`),
    enabled: !!slug,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border bg-card p-12 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-muted">
            <Megaphone className="size-8 text-muted-foreground" />
          </div>
          <h1 className="text-xl font-bold">Campaign not found</h1>
          <p className="text-sm text-muted-foreground">This campaign may have ended or been removed.</p>
          <Button onClick={() => navigate({ name: "shop" })} className="gap-1.5">
            Browse Products <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
      {/* Back */}
      <button
        onClick={() => navigate({ name: "home" })}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> Back to Home
      </button>

      {/* Hero banner */}
      <section className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 p-6 text-white shadow-lg sm:p-10">
        {campaign.bannerImage && (
          <div className="absolute inset-0 z-0 opacity-20">
            <img src={campaign.bannerImage} alt="" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="relative z-10">
          <Badge className="mb-2 bg-white/20 text-white hover:bg-white/20">
            <Tag className="mr-1 size-3" />
            {campaign.type.replace("-", " ").toUpperCase()}
          </Badge>
          <h1 className="text-2xl font-bold sm:text-3xl">
            {campaign.heroTitle || campaign.title}
          </h1>
          {campaign.heroSubtitle && (
            <p className="mt-2 text-sm text-emerald-50 sm:text-base">{campaign.heroSubtitle}</p>
          )}
          {campaign.heroCtaText && (
            <Button
              onClick={() => {
                if (campaign.heroCtaLink === "shop" || !campaign.heroCtaLink) {
                  navigate({ name: "shop" });
                } else {
                  window.open(campaign.heroCtaLink, "_blank", "noopener,noreferrer");
                }
              }}
              className="mt-4 gap-1.5 bg-white text-foreground hover:bg-white/90"
            >
              {campaign.heroCtaText} <ArrowRight className="size-4" />
            </Button>
          )}
          {campaign.endDate && (
            <p className="mt-3 flex items-center gap-1 text-xs text-emerald-50/80">
              <Calendar className="size-3" /> Ends on {new Date(campaign.endDate).toLocaleDateString("en-IN")}
            </p>
          )}
        </div>
      </section>

      {/* Promotional text */}
      {campaign.promoText && (
        <div className="mb-6 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          {campaign.promoText}
        </div>
      )}

      {/* Featured categories */}
      {campaign.categories.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-lg font-bold">Featured Categories</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {campaign.categories.map((c) => (
              <button
                key={c.id}
                onClick={() => navigate({ name: "shop", categoryId: c.id })}
                className="flex flex-col items-center gap-2 rounded-xl border p-4 transition-all hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex size-12 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <Tag className="size-5" />
                </div>
                <span className="text-sm font-medium">{c.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Featured products */}
      {campaign.products.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Featured Products</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {campaign.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {campaign.products.length === 0 && campaign.categories.length === 0 && (
        <div className="py-12 text-center text-muted-foreground">
          No products or categories featured in this campaign yet.
        </div>
      )}
    </div>
  );
}
