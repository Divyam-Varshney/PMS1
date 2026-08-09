// ============================================================================
// File: src/components/customer/abandoned-cart-banner.tsx
// Purpose: Dismissible banner that reminds returning customers about items
//          left in their cart. Shows when:
//            - Customer is logged in
//            - Cart has 1+ items
//            - Cart was last updated >1 hour ago (i.e., "abandoned")
//            - Banner hasn't been dismissed in the current session
//
//          This is a FRONTEND-ONLY nudge (no email/SMS). The cart's
//          `updatedAt` timestamp comes from the /api/cart response, so we
//          can detect staleness without any backend changes.
//
//          Placement: rendered at the top of the HomeView, above the hero.
// ============================================================================

"use client";

import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShoppingCart, X, ArrowRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, qk, Cart } from "./api";
import { useUI } from "@/lib/store";
import { formatCurrency } from "@/lib/format";
import { motion, AnimatePresence } from "framer-motion";

const ABANDONED_THRESHOLD_MINUTES = 60; // 1 hour
const DISMISS_KEY = "pms_abandoned_cart_dismissed";

interface CartData {
  cart: Cart | null;
}

export function AbandonedCartBanner() {
  const navigate = useUI((s) => s.navigate);
  const setOpen = useUI((s) => s.setCartOpen);
  const [dismissed, setDismissed] = useState(false);
  const [isStale, setIsStale] = useState(false);

  // Fetch cart — uses the same query key as the cart sheet so it's cached
  const { data } = useQuery({
    queryKey: qk.cart,
    queryFn: () => api<CartData>("/api/cart"),
  });

  const cart = data?.cart;
  const itemCount = cart?.items?.reduce((s, i) => s + i.quantity, 0) || 0;
  const subtotal = cart?.items?.reduce((s, i) => s + Number(i.product?.sellingPrice || 0) * i.quantity, 0) || 0;

  // Check if cart is "abandoned" (last updated >1 hour ago)
  useEffect(() => {
    if (!cart?.updatedAt || itemCount === 0) {
      setIsStale(false);
      return;
    }
    const lastUpdated = new Date(cart.updatedAt).getTime();
    const minutesSinceUpdate = (Date.now() - lastUpdated) / (1000 * 60);
    setIsStale(minutesSinceUpdate >= ABANDONED_THRESHOLD_MINUTES);
  }, [cart?.updatedAt, itemCount]);

  // Check if banner was dismissed this session
  useEffect(() => {
    try {
      const dismissedAt = sessionStorage.getItem(DISMISS_KEY);
      if (dismissedAt) {
        const dismissedTime = parseInt(dismissedAt, 10);
        // Re-show after 24 hours
        if (Date.now() - dismissedTime < 24 * 60 * 60 * 1000) {
          setDismissed(true);
        }
      }
    } catch { /* ignore */ }
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, Date.now().toString());
    } catch { /* ignore */ }
  };

  const shouldShow =
    !dismissed &&
    isStale &&
    itemCount > 0;

  if (!shouldShow) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="relative overflow-hidden rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 p-3 shadow-sm dark:border-amber-900 dark:from-amber-950/40 dark:via-orange-950/40 dark:to-amber-950/40 sm:p-4"
      >
        {/* Decorative pattern */}
        <div
          className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage: "radial-gradient(circle, #f59e0b 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div className="relative flex items-center gap-3">
          {/* Icon */}
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm sm:size-12">
            <ShoppingCart className="size-5 sm:size-6" />
          </div>

          {/* Text */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              You left {itemCount} item{itemCount !== 1 ? "s" : ""} in your cart
            </p>
            <p className="truncate text-xs text-amber-700 dark:text-amber-300">
              <Clock className="inline size-3 mr-0.5" />
              {formatCurrency(subtotal)} worth of medicines waiting · Complete your order before they sell out
            </p>
          </div>

          {/* CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={() => {
                setOpen(true);
                dismiss();
              }}
              className="gap-1.5 bg-amber-600 text-white hover:bg-amber-700"
            >
              View Cart <ArrowRight className="size-3.5" />
            </Button>
            <button
              onClick={dismiss}
              className="flex size-8 items-center justify-center rounded-full text-amber-600 transition-colors hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
