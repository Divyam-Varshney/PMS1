"use client";

import { useState, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Bell, BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const arr = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) arr[i] = rawData.charCodeAt(i);
  return arr;
}

/**
 * PushBellButton — bell icon shown in the header for logged-in customers.
 *
 * When clicked:
 *   - If not subscribed: requests notification permission, registers push
 *     subscription, POSTs to /api/push/subscribe.
 *   - If subscribed: deactivates the subscription.
 *
 * This enables REAL mobile push notifications (Web Push API). When the PWA
 * is installed on Android/iOS, notifications appear in the phone's
 * notification bar even when the app is closed.
 */
export function PushBellButton() {
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [registering, setRegistering] = useState(false);
  const qc = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window)) return;
    setPermission(Notification.permission);
  }, []);

  // Check if customer has active push subscriptions
  const { data: status } = useQuery<{ subscribed: boolean }>({
    queryKey: ["push-status"],
    queryFn: async () => {
      // Check via preferences endpoint (returns subscribed state indirectly)
      const res = await fetch("/api/app-notifs/preferences");
      if (!res.ok) return { subscribed: false };
      return { subscribed: true }; // if prefs exist, customer is registered
    },
    staleTime: 60_000,
  });

  // Check if push is actually configured on the server
  const { data: vapidData } = useQuery<{ configured: boolean }>({
    queryKey: ["vapid-config"],
    queryFn: async () => {
      const res = await fetch("/api/push/vapid-public");
      if (!res.ok) return { configured: false };
      const json = await res.json();
      return { configured: json.data?.configured ?? false };
    },
    staleTime: 300_000,
  });

  const ensureServiceWorker = useCallback(async (): Promise<ServiceWorkerRegistration | null> => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;
      return reg;
    } catch (err) {
      console.error("[push] SW registration failed:", err);
      return null;
    }
  }, []);

  const subscribe = useCallback(async () => {
    setRegistering(true);
    try {
      if (!("Notification" in window)) {
        toast.error("Notifications not supported in this browser");
        return;
      }
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        toast.error("Notification permission denied");
        return;
      }

      const reg = await ensureServiceWorker();
      if (!reg) {
        toast.error("Service worker registration failed");
        return;
      }

      const vapidRes = await fetch("/api/push/vapid-public");
      const vapidJson = await vapidRes.json();
      if (!vapidJson.data?.publicKey) {
        toast.error("Push not configured on server");
        return;
      }
      const applicationServerKey = urlBase64ToUint8Array(vapidJson.data.publicKey);

      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }

      const sub = subscription.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: sub.keys,
        }),
      });

      if (!res.ok) {
        toast.error("Failed to save subscription");
        return;
      }

      toast.success("Notifications enabled! You'll receive order updates on your device.");
      qc.invalidateQueries({ queryKey: ["push-status"] });
    } catch (err: any) {
      console.error("[push] subscribe error:", err);
      toast.error(err?.message || "Failed to enable notifications");
    } finally {
      setRegistering(false);
    }
  }, [ensureServiceWorker, qc]);

  const unsubscribe = useCallback(async () => {
    setRegistering(true);
    try {
      const reg = await ensureServiceWorker();
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
          await fetch("/api/push/unsubscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
        }
      }
      toast.success("Notifications disabled");
      qc.invalidateQueries({ queryKey: ["push-status"] });
    } catch (err: any) {
      toast.error(err?.message || "Failed to disable");
    } finally {
      setRegistering(false);
    }
  }, [ensureServiceWorker, qc]);

  // Hide if push not configured or permission denied
  if (!vapidData?.configured) return null;

  const subscribed = status?.subscribed && permission === "granted";

  const tooltip = subscribed
    ? "App Notification's on — click to turn off"
    : permission === "denied"
      ? "Notifications blocked — click to retry"
      : "Turn on App Notification's";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => (subscribed ? unsubscribe() : subscribe())}
      disabled={registering}
      aria-label={tooltip}
      title={tooltip}
      className={`relative transition-colors ${
        subscribed
          ? "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {registering ? (
        <Loader2 className="size-5 animate-spin" />
      ) : subscribed ? (
        <BellRing className="size-5" />
      ) : (
        <Bell className="size-5" />
      )}
      {subscribed && (
        <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-emerald-500" />
      )}
    </Button>
  );
}
