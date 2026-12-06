"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api-client";
import { checkWebsitePrice, verificationItems, recoveryKey, recoverCheck, rememberCheck, clearCheckRecovery, type VerificationItem, type WebsiteVerification,
  type WebsiteVerificationRequest } from "@/lib/website-price-verification";

const action = "min-h-11 rounded-xl border border-slate-300 px-4 py-2 font-semibold disabled:opacity-50";
export default function WebsitePriceVerification({ accountId, listId, candidateId, productId, initialResult }: {
  accountId: number; listId: number; candidateId?: string; productId?: string; initialResult?: WebsiteVerification | null;
}) {
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [itemId, setItemId] = useState("");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<WebsiteVerification | null>(initialResult ?? null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState<WebsiteVerificationRequest | null>(null);
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const storageKey = recoveryKey(accountId, listId, candidateId);
  useEffect(() => {
    alive.current = true;
    const load = new AbortController();
    const clearRecovery = () => clearCheckRecovery();
    window.addEventListener("myshoppinglist-session-changed", clearRecovery);
    void verificationItems(listId, accountId, load.signal).then(rows => {
      if (load.signal.aborted) return;
      const available = productId ? rows.filter(i => String(i.product.id) === productId) : rows;
      const recovery = recoverCheck(storageKey, accountId, listId, candidateId);
      setItems(available); setItemId(recovery ? String(recovery.itemId) : available.length === 1 ? String(available[0].id) : "");
      if (recovery) { setPending(recovery); setUrl(recovery.url ?? ""); }
    }).catch(e => { if (!load.signal.aborted) setError(e instanceof Error ? e.message : "Unable to load list items."); })
      .finally(() => { if (!load.signal.aborted) setLoading(false); });
    return () => { alive.current = false; load.abort(); controller.current?.abort(); window.removeEventListener("myshoppinglist-session-changed", clearRecovery); };
  }, [accountId, listId, productId, candidateId, storageKey, reload]);

  async function check(retry = false) {
    const target = items.find(i => String(i.id) === itemId);
    if (!retry && !target) return;
    const request = retry ? pending : { requestId: crypto.randomUUID(), listId, itemId: target!.id,
      expectedUpdatedDate: target!.updatedDate, ...(candidateId ? { candidateId } : { url: url.trim() }) };
    if (!request) return;
    setPending(request);
    rememberCheck(storageKey, request);
    const run = new AbortController(); controller.current = run; setBusy(true); setError(""); setResult(null);
    try {
      const response = await checkWebsitePrice(request, accountId, run.signal);
      if (!run.signal.aborted && alive.current) { setResult(response); if (response.status !== "Checking") { setPending(null); rememberCheck(storageKey, null); } }
    } catch (e) {
      if (!run.signal.aborted && alive.current) {
        setError(e instanceof Error ? e.message : "Check interrupted. Retry the same request to recover its result.");
        if (e instanceof ApiError && [400, 401, 403, 404, 409, 413, 415, 422, 429].includes(e.status)) {
          setPending(null); rememberCheck(storageKey, null);
        }
      }
    } finally { if (!run.signal.aborted && alive.current) setBusy(false); }
  }
  async function readResult() {
    if (!result) return;
    const run = new AbortController(); controller.current = run; setBusy(true); setError("");
    try {
      const response = await api<WebsiteVerification>(`/website-price-verifications/${result.id}`, { signal: run.signal,
        headers: { "X-MyShoppingList-Account": String(accountId) } });
      if (!run.signal.aborted && alive.current) { setResult(response); if (response.status !== "Checking") { setPending(null); rememberCheck(storageKey, null); } }
    } catch(e) { if (!run.signal.aborted && alive.current) setError(e instanceof Error ? e.message : "Unable to read this check."); }
    finally { if (!run.signal.aborted && alive.current) setBusy(false); }
  }
  return <section aria-label={candidateId ? "Check candidate price" : "Check a retailer price"} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-semibold">Check retailer price</h3>
    <p className="text-sm text-slate-600">Check one public Coles, Woolworths or ALDI product page against an item already in your list. This does not add items or change quantities.</p>
    {loading ? <p role="status">Loading list items…</p> : <>
      {!items.length ? <p>Add your chosen product to this list first, then reload items.</p> : <label className="block text-sm">List item
        <select className="mt-1 block w-full rounded-lg border p-3" value={itemId} disabled={busy || !!pending}
          onChange={e => { setItemId(e.target.value); setResult(null); }}>
          <option value="">Choose an item</option>{items.map(i => <option key={i.id} value={i.id}>{i.product.name}</option>)}
        </select></label>}
      {!candidateId && <label className="block text-sm">Retailer product URL<input type="url" className="mt-1 block w-full rounded-lg border p-3" maxLength={2048}
        value={url} disabled={busy || !!pending} onChange={e => { setUrl(e.target.value); setResult(null); }} placeholder="https://www.coles.com.au/product/…" /></label>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={action} disabled={busy || !itemId || (!candidateId && !url.trim()) || !!pending} onClick={() => void check()}>Check retailer price</button>
        {!busy && !pending && <button type="button" className={action} onClick={() => { setLoading(true); setError(""); setReload(n => n + 1); }}>Reload items</button>}
        {!busy && pending && <button type="button" className={action} onClick={() => void check(true)}>Recover check result</button>}
        {busy && <button type="button" className={action} onClick={() => { controller.current?.abort(); setBusy(false); setError("Stopped waiting. The server may have saved the check. Recover its result before checking again."); }}>Stop waiting</button>}
      </div>
    </>}
    {busy && <p role="status">Checking the chosen retailer page…</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {result && <div role="status" className="space-y-2 text-sm">
      <p className="font-semibold">{result.status === "Saved" ? "Saved price observation" : result.status === "NotComparable" ? "Observed price excluded from totals" : result.status}</p>
      <p>{result.message}</p>
      {result.product && <p>{result.product.name} · {result.product.packQuantity ?? "Unknown pack count"} · {result.product.packSize ?? "Unknown size"} {result.product.packUnit}</p>}
      {result.price != null && <p>Observed: {new Intl.NumberFormat("en-AU", { style: "currency", currency: result.currency }).format(result.price)} · Scope: {result.priceScope}</p>}
      {result.conditions && <p>Observed conditions: {result.conditions}</p>}
      <p>{result.includedInComparison ? "Eligible for the comparison when saved; freshness and availability rules still apply." : "No comparable price was saved by this check. Missing prices remain unknown."}</p>
      {result.checkedAt && <p>Checked {new Date(result.checkedAt).toLocaleString("en-AU")}</p>}
      {!result.checkedAt && <p>Attempted {new Date(result.createdAt).toLocaleString("en-AU")}</p>}
      <a className="text-primary-700 underline" href={result.url} target="_blank" rel="noopener noreferrer">Retailer source</a>
      {result.status === "Checking" && <button type="button" className={action} disabled={busy} onClick={() => void readResult()}>Refresh check status</button>}
      <Link href={`/?listId=${listId}`} className="block text-primary-700 underline">Open this shopping list</Link>
    </div>}
  </section>;
}
