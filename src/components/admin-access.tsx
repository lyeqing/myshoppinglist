"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AccountForm from "./account-form";
import { api, ApiError } from "@/lib/api-client";
import type { Session } from "@/lib/api-types";
import type { AdministratorSessionStatus } from "@/lib/admin-session";

export default function AdminAccess({ status }: { status: AdministratorSessionStatus }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(status === "forbidden");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (status !== "forbidden") return;
    const controller = new AbortController();
    api<Session>("/auth/me", { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setSession(value);
    }).catch(cause => {
      if (!controller.signal.aborted && !(cause instanceof ApiError && cause.status === 401))
        setError("We couldn’t check your account. Please retry.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [status]);
  async function switchAccount() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      try { await api("/auth/logout", { method: "POST" }); }
      catch (cause) { if (!(cause instanceof ApiError && cause.status === 401)) throw cause; }
      setSession(null); setClosed(false);
      window.dispatchEvent(new Event("myshoppinglist-session-changed"));
    } catch { setError("Could not sign out. Please retry."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-2xl p-6 sm:p-8">
    <h1 className="text-2xl font-semibold">Administrator access required</h1>
    <p className="mt-3">Sign in with an authorised administrator account. Signing in does not grant administrator access.</p>
    {status === "unavailable" && <p role="alert" className="mt-4">Administrator access could not be checked. Please retry when the service is available.</p>}
    {loading && <p role="status" className="mt-4">Checking your account…</p>}
    {error && <p role="alert" className="mt-4">{error}</p>}
    {error || status === "unavailable" ? <button className="mt-4 min-h-11 underline" onClick={() => window.location.reload()}>Retry account check</button> : null}
    {!loading && session && <section className="mt-6 rounded-xl border p-5">
      <p>Signed in as {session.account.displayName || session.account.email || "your current account"}.</p>
      <p className="mt-2">This account cannot open this administrator page.</p>
      <button className="mt-4 min-h-11 font-semibold underline" disabled={busy} onClick={() => void switchAccount()}>{busy ? "Signing out…" : "Sign out and use another account"}</button>
    </section>}
    {status !== "unavailable" && !loading && !session && !error && !closed && <div className="mt-6"><AccountForm mode="login" onBusy={setBusy}
      onSuccess={() => router.refresh()} onClose={() => setClosed(true)} /></div>}
    {!loading && !session && closed && <button className="mt-4 min-h-11 underline" onClick={() => setClosed(false)}>Sign in</button>}
    <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-semibold underline">Return to MyShoppingList</Link>
  </main>;
}
