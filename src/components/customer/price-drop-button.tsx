"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Tag, Bell, BellRing, X, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  productId: string;
  currentPrice: number;
  productName: string;
}

interface SubStatus {
  subscription: {
    id: string;
    targetPrice: number;
    status: string;
    createdAt: string;
  } | null;
}

export function PriceDropButton({ productId, currentPrice, productName }: Props) {
  const [open, setOpen] = useState(false);
  const [targetPrice, setTargetPrice] = useState<string>(
    (Math.floor(currentPrice * 0.9 * 100) / 100).toFixed(2)
  );
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery<SubStatus>({
    queryKey: ["price-drop-status", productId],
    queryFn: async () => {
      const res = await fetch(`/api/price-drop/status?productId=${productId}`);
      if (!res.ok) throw new Error("not-auth");
      const json = await res.json();
      return json.data;
    },
    retry: false,
  });

  const isSubscribed =
    data?.subscription?.status === "active" ||
    data?.subscription?.status === "notified";

  const handleSubscribe = async () => {
    const target = parseFloat(targetPrice);
    if (isNaN(target) || target <= 0) {
      toast.error("Please enter a valid price");
      return;
    }
    if (target >= currentPrice) {
      toast.error("Target price must be below current price");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/price-drop/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, targetPrice: target }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to subscribe");
      }
      toast.success(`We'll notify you when the price drops to ₹${target.toFixed(2)}`);
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["price-drop-status", productId] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to set up alert");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/price-drop/subscribe?productId=${productId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to cancel");
      toast.success("Price alert cancelled");
      qc.invalidateQueries({ queryKey: ["price-drop-status", productId] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to cancel");
    } finally {
      setSaving(false);
    }
  };

  if (isSubscribed && data?.subscription) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-900/40 dark:bg-emerald-950/20">
        <BellRing className="size-4 text-emerald-600" />
        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
          Tracking — alert at ₹{Number(data.subscription.targetPrice).toFixed(2)}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCancel}
          disabled={saving}
          className="ml-auto h-7 px-2 text-xs text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
        >
          {saving ? <Loader2 className="size-3 animate-spin" /> : <X className="size-3" />}
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={isLoading}
        className="w-full gap-2 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:border-emerald-900/40 dark:text-emerald-300 dark:hover:bg-emerald-950/20"
      >
        <Tag className="size-4" />
        Notify me when price drops
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="size-5 text-emerald-600" />
              Price Drop Alert
            </DialogTitle>
            <DialogDescription>
              Get notified by email + push notification when{" "}
              <span className="font-medium text-foreground">{productName}</span> drops to your target price.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-xs text-muted-foreground">Current Price</p>
              <p className="text-2xl font-bold text-foreground">₹{currentPrice.toFixed(2)}</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="target-price">Notify me when price drops to</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
                <Input
                  id="target-price"
                  type="number"
                  step="0.01"
                  min="1"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="pl-7"
                  placeholder="0.00"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                We&apos;ll send a one-time alert when the price reaches or drops below your target. No spam.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className="text-xs text-muted-foreground mr-1">Quick set:</span>
              {[0.95, 0.9, 0.8, 0.7].map((mult) => {
                const val = (Math.floor(currentPrice * mult * 100) / 100).toFixed(2);
                return (
                  <Badge
                    key={mult}
                    variant="outline"
                    className="cursor-pointer hover:bg-emerald-50 hover:text-emerald-700"
                    onClick={() => setTargetPrice(val)}
                  >
                    ₹{val}
                  </Badge>
                );
              })}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={handleSubscribe}
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Setting up...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  Set Alert
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
