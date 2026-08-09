"use client";

import { useState, useEffect, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type Permission = "default" | "granted" | "denied" | "unsupported";

interface PushStatus {
  configured: boolean;
  activeSubscriptions: number;
  subscribed: boolean;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const arr = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) arr[i] = rawData.charCodeAt(i);
  return arr;
}

export function usePushNotifications() {
  const [permission, setPermission] = useState<Permission>("default");
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission as Permission);
  }, []);

  const { data, refetch, isLoading } = useQuery<PushStatus>({
    queryKey: ["push-status"],
    queryFn: async () => {
      const res = await fetch("/api/push/status");
      if (!res.ok) throw new Error("not-auth");
      const json = await res.json();
      return json.data;
    },
    enabled: permission !== "unsupported",
    staleTime: 30_000,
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

  const subscribe = useCallback(async (): Promise<boolean> => {
    setError(null);
    setRegistering(true);
    try {
      if (permission === "unsupported") {
        setError("Notifications not supported in this browser");
        return false;
      }
      const perm = await Notification.requestPermission();
      setPermission(perm as Permission);
      if (perm !== "granted") {
        setError("Notification permission denied");
        return false;
      }
      const reg = await ensureServiceWorker();
      if (!reg) {
        setError("Service worker registration failed");
        return false;
      }
      const vapidRes = await fetch("/api/push/vapid-public");
      const vapidJson = await vapidRes.json();
      if (!vapidJson.data?.publicKey) {
        setError("Push not configured on server");
        return false;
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
          expirationTime: sub.expirationTime,
        }),
      });
      if (!res.ok) {
        setError("Failed to save subscription on server");
        return false;
      }
      await refetch();
      await queryClient.invalidateQueries({ queryKey: ["push-status"] });
      return true;
    } catch (err: any) {
      console.error("[push] subscribe error:", err);
      setError(err?.message || "Failed to enable notifications");
      return false;
    } finally {
      setRegistering(false);
    }
  }, [permission, ensureServiceWorker, refetch, queryClient]);

  const unsubscribe = useCallback(async (): Promise<boolean> => {
    setError(null);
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
      await refetch();
      await queryClient.invalidateQueries({ queryKey: ["push-status"] });
      return true;
    } catch (err: any) {
      setError(err?.message || "Failed to disable notifications");
      return false;
    } finally {
      setRegistering(false);
    }
  }, [ensureServiceWorker, refetch, queryClient]);

  return {
    permission,
    supported: permission !== "unsupported",
    configured: data?.configured ?? false,
    subscribed: data?.subscribed ?? false,
    activeSubscriptions: data?.activeSubscriptions ?? 0,
    isLoading,
    registering,
    error,
    subscribe,
    unsubscribe,
  };
}
