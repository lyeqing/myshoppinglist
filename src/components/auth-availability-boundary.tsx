"use client";

import { Fragment, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import ServiceUnavailable from "./service-unavailable";

export default function AuthAvailabilityBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [epoch, setEpoch] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  const [switching, setSwitching] = useState(false);
  useEffect(() => {
    const key = "myshoppinglist-session-notification";
    let last = "";
    try { last = localStorage.getItem(key) || ""; } catch { /* Storage can be unavailable. */ }
    let channel: BroadcastChannel | null = null;
    try { if (typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(key); } catch { /* Use storage/focus fallback. */ }
    function receive(value: unknown) {
      if (typeof value !== "string" || !/^[a-f0-9-]{36}$/.test(value) || value === last) return;
      last = value;
      setSwitching(true);
      window.dispatchEvent(new CustomEvent("myshoppinglist-session-changed", { detail: { remote: true } }));
      startRefresh(() => {
        setEpoch(previous => previous + 1);
        router.refresh();
        setSwitching(false);
      });
    }
    const changed = (event: Event) => {
      if (event instanceof CustomEvent && event.detail?.remote) return;
      last = crypto.randomUUID();
      try { localStorage.setItem(key, last); } catch { /* No credentials are stored. */ }
      channel?.postMessage(last);
      if (/^\/(?:admin|superadmin)(?:\/|$)/.test(window.location.pathname)) startRefresh(() => router.refresh());
    };
    const storage = (event: StorageEvent) => { if (event.key === key) receive(event.newValue); };
    const focused = () => { try { receive(localStorage.getItem(key)); } catch { /* Storage is optional. */ } };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) receive(crypto.randomUUID()); };
    if (channel) channel.onmessage = event => receive(event.data);
    window.addEventListener("myshoppinglist-session-changed", changed);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", focused);
    window.addEventListener("pageshow", restored);
    return () => {
      channel?.close();
      window.removeEventListener("myshoppinglist-session-changed", changed);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", focused);
      window.removeEventListener("pageshow", restored);
    };
  }, [router]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    const unavailable = () => setError("The account service could not be reached or returned an unexpected response.");
    window.addEventListener("myshoppinglist-auth-unavailable", unavailable);
    return () => {
      window.removeEventListener("myshoppinglist-auth-unavailable", unavailable);
      request.current?.abort();
    };
  }, []);
  async function retry() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      try { await api("/auth/me", { signal: controller.signal }); }
      catch (cause) { if (!(cause instanceof ApiError && cause.status === 401)) throw cause; }
      if (!controller.signal.aborted) setError(null);
    } catch {
      if (!controller.signal.aborted) setError("The account service is still unavailable. Please try again later.");
    } finally {
      pending.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return error === null ? (switching || refreshing ? <main role="status" className="p-8">Refreshing your account…</main> : <Fragment key={epoch}>{children}</Fragment>) : <ServiceUnavailable error={error} busy={busy} retry={() => void retry()} />;
}
