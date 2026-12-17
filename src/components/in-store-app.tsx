"use client";

import PendingChoices from "./in-store-pending-choices";
import InStoreSummary from "./in-store-summary";
import InStoreComparison from "./in-store-comparison";
import InStoreItemRow, { lineTotal } from "./in-store-item-row";
import { usePriceNow } from "@/lib/price-age";
import { useEffect, useState } from "react";
import Link from "next/link";
import AppHeader from "./app-header";
import ComparisonStoreContextPanel from "./comparison-store-context";
import ExtensionRefreshControl from "./extension-refresh-control";
import ComparisonPreferences from "./comparison-preferences";
import AccountForm from "./account-form";
import PackDiscoveryControls from "./pack-discovery-controls";
import { useStore } from "zustand";
import {
  createInStoreStore,
  itemGroup as groupByPrice,
} from "@/stores/in-store-store";
import type { InStoreItem } from "@/lib/api-types";

function itemGroup(row: InStoreItem, shopId: number | null) {
  if (row.prices.some(p => p.substitution) && shopId !== null) return row.prices.some(p => p.shopId === shopId && p.price !== null) ? 1 : 4;
  return groupByPrice(
    {
      ...row,
      prices: row.prices.map((p) => ({
        ...p,
        price: p.price === null ? null : lineTotal(p, row.item.quantity),
      })),
    },
    shopId,
  );
}

const button =
  "min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
export default function InStoreApp() {
  const [store] = useState(createInStoreStore);
  const state = useStore(store);
  const now = usePriceNow(state.detail);
  const [signingIn, setSigningIn] = useState(false);
  const { load, dispose } = state;
  useEffect(() => {
    const requested = Number(new URLSearchParams(window.location.search).get("listId"));
    void load(Number.isSafeInteger(requested) && requested > 0 ? requested : null);
    return dispose;
  }, [load, dispose]);
  useEffect(() => {
    const changed = () => {
      setSigningIn(false);
      dispose();
      store.setState({
        session: null,
        lists: [],
        detail: null,
        selectedList: null,
        shopId: null,
        saving: false,
        authBusy: false,
      });
      void load(null);
    };
    window.addEventListener("myshoppinglist-session-changed", changed);
    return () =>
      window.removeEventListener("myshoppinglist-session-changed", changed);
  }, [store, load, dispose]);
  const retailers = state.detail?.retailers ?? [
    ...new Map(
      state.lists.flatMap((l) => l.retailers).map((s) => [s.id, s]),
    ).values(),
  ];
  const selected = retailers.find((s) => s.id === state.shopId);
  const detail = state.detail;
  const disabled = state.loading || state.saving || state.authBusy;
  const rows =
    detail?.items
      .filter((row) => state.showPurchased || !row.item.isPurchased)
      .slice()
      .sort(
        (a, b) =>
          Number(a.item.isPurchased) - Number(b.item.isPurchased) ||
          (selected
            ? itemGroup(a, selected.id) - itemGroup(b, selected.id)
            : 0) || a.item.product.name.localeCompare(b.item.product.name),
      ) ?? [];
  const accountId = state.session?.account.id;
  useEffect(() => {
    if (!state.selectedList || !accountId || state.unauthorized) return;
    const poll = () => {
      if (
        document.visibilityState === "visible" &&
        !store.getState().loading
      )
        void load();
    };
    window.addEventListener("focus", poll);
    return () => {
      window.removeEventListener("focus", poll);
    };
  }, [
    state.selectedList,
    accountId,
    state.unauthorized,
    load,
    store,
  ]);
  if (!state.session || state.session.account.isTrial) return <div className="min-h-screen bg-slate-50 text-slate-900">
    <AppHeader session={null} active="in-store" loading={state.loading} onSignIn={() => setSigningIn(true)} />
    <main className="mx-auto max-w-2xl px-5 py-10">
      {state.loading ? <p role="status">Loading account…</p> : <>
        <h1 className="mb-4 text-3xl font-semibold">Sign in to shop in store</h1>
        <p className="mb-6">An account is required. <Link href="/" className="font-semibold underline">Create a free account</Link> or use Sign in above.</p>
        {signingIn && <AccountForm mode="login" onBusy={state.setAuthBusy} onClose={() => setSigningIn(false)} onSuccess={state.accountReady} />}
      </>}
    </main>
  </div>;
  const labels = [
    `Cheaper at ${selected?.name}`,
    `${selected?.name} price only`,
    "Same price",
    "Better price elsewhere",
    "Price unavailable",
    "Unavailable at this retailer",
  ];
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AppHeader session={state.session} active="in-store" loading={state.loading} disabled={disabled}
        onSignIn={() => setSigningIn(true)}
        onSignOut={async () => { setSigningIn(false); await state.logout(); }} />
      <main className="mx-auto max-w-6xl px-3 py-3 sm:px-6">
        <div hidden={!signingIn}>
          {signingIn && (
            <AccountForm
              mode="login"
              onBusy={state.setAuthBusy}
              onClose={() => setSigningIn(false)}
              onSuccess={(session) => {
                setSigningIn(false);
                state.accountReady(session);
              }}
            />
          )}
        </div>
        {detail ? <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="wrap-anywhere text-xl font-semibold">{detail.name}</h1>
            <p className="text-sm text-slate-600">
              {detail.pendingGroupChoiceCount ? `${detail.remainingCount + detail.pendingGroupChoiceCount} remaining · ${detail.remainingCount} ready to shop` : `${detail.remainingCount} ${detail.remainingCount === 1 ? "item" : "items"} remaining`}
            </p>
          </div>
          <button className={button} disabled={disabled} onClick={() => void load(null)}>← All lists</button>
        </div> : <h1 className="text-2xl font-semibold">Shop in store</h1>}
        <section
          aria-label="Choose retailer"
          className="mb-3 mt-2"
        >
          <label
            htmlFor="retailer"
            className="sr-only"
          >
            Where are you shopping?
          </label>
          <div className="flex flex-wrap gap-3">
            <select
              id="retailer"
              value={state.shopId ?? ""}
              disabled={disabled || !retailers.length}
              onChange={(e) =>
                state.selectShop(e.target.value ? Number(e.target.value) : null)
              }
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3"
            >
              <option value="">All stores</option>
              {retailers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <ExtensionRefreshControl key={`${accountId}-${state.selectedList}`}
              accountId={accountId} listId={state.selectedList} disabled={disabled}
              className={button} onReload={() => load()} />
          </div>
          {!state.loading && !retailers.length && (
            <p className="mt-2 text-sm text-slate-500">
              No retailer matches saved yet.
            </p>
          )}
        </section>
        {state.error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4"
          >
            <p>{state.error}</p>
            {state.unauthorized ? (
              <span className="mt-2 block text-sm">
                Use Sign in above to open your lists here.
              </span>
            ) : (
              <button
                className={`${button} mt-3`}
                onClick={() => void load()}
                disabled={disabled}
              >
                Retry
              </button>
            )}
          </div>
        )}
        {state.loading && (
          <p role="status" className="mb-4">
            Loading your shopping lists…
          </p>
        )}
        {state.notice && (
          <p
            role="status"
            className="mb-4 rounded-xl bg-emerald-50 p-4 text-emerald-900"
          >
            {state.notice}
          </p>
        )}
        {state.saving && (
          <p role="status" className="mb-4">
            Saving changes…
          </p>
        )}
        {!state.selectedList && !state.unauthorized && (
          <section aria-label="Your lists">
            <h2 className="mb-4 text-xl font-semibold">Your lists</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {state.lists.map((list) => (
                <button
                  key={list.id}
                  disabled={disabled}
                  onClick={() => void load(list.id)}
                  className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-primary-300 disabled:opacity-50"
                >
                  <span className="block text-lg font-semibold">
                    {list.name}
                  </span>
                  <span className="mt-2 block text-sm text-slate-500">
                    {list.pendingGroupChoiceCount
                      ? `${list.remainingCount + list.pendingGroupChoiceCount} remaining · ${list.remainingCount} ready · ${list.pendingGroupChoiceCount} pending`
                      : `${list.remainingCount} ${list.remainingCount === 1 ? "item" : "items"} remaining`}
                  </span>
                  <span className="mt-3 block text-xs text-primary-700">
                    {list.retailers.map((s) => s.name).join(" · ") ||
                      "Awaiting retailer matches"}
                  </span>
                </button>
              ))}
            </div>
            {!state.loading && !state.lists.length && (
              <p>
                No shopping lists yet.{" "}
                <Link href="/" className="underline">
                  Add products to get started.
                </Link>
              </p>
            )}
          </section>
        )}
        {detail && <div key={`${accountId}-${detail.id}`} className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
          <div className="min-w-0">
            <PendingChoices detail={detail} disabled={disabled} choose={state.choose} />
            <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {rows.map((row, index) => {
                const group = selected ? itemGroup(row, selected.id) : 4;
                const heading = selected && !row.item.isPurchased &&
                  (index === 0 || itemGroup(rows[index - 1], selected.id) !== group);
                return <div key={row.item.id}>
                  {heading && <h3 className="bg-slate-100 px-4 py-2 text-sm font-semibold">{labels[group]}</h3>}
                  <InStoreItemRow row={row} selected={selected} disabled={disabled} now={now}
                    accountId={accountId} listId={detail.id} purchase={state.purchase}
                    reload={async () => {
                      await store.getState().load(detail.id);
                      if (store.getState().error) throw new Error(store.getState().error);
                    }} />
                </div>;
              })}
              {!rows.length && <p className="p-4 text-sm">
                {detail.pendingGroupChoiceCount ? "Choose a store option to start your checklist."
                  : detail.items.length ? "All done! Your remaining shopping list is empty." : "This list has no visible products yet."}
              </p>}
            </div>
            {detail.items.some(row => row.item.isPurchased) && <button
              className={button + " my-3"} aria-pressed={state.showPurchased} onClick={state.togglePurchasedVisibility}>
              {state.showPurchased ? "Hide purchased" : "Show purchased"}
            </button>}
            <details className="my-3 rounded-xl border border-slate-200 bg-white px-4">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">Compare stores</summary>
              <InStoreComparison detail={detail} />
                {detail.storeContext && (
                  <ComparisonStoreContextPanel context={detail.storeContext} />
                )}
                <ComparisonPreferences
                  key={`${accountId}-${detail.id}`}
                  accountId={accountId}
                  disabled={disabled}
                  onChanged={async () => {
                    await load(detail.id);
                    const latest = store.getState();
                    if (
                      latest.error ||
                      latest.loading ||
                      latest.saving ||
                      latest.authBusy ||
                      latest.detail?.id !== detail.id ||
                      latest.session?.account.id !== accountId
                    )
                      throw new Error("Comparison reload is unavailable.");
                  }}
                />
                {detail.remainingCount > 0 && (
                  <PackDiscoveryControls
                    accountId={state.session?.account.id}
                    listId={detail.id}
                    disabled={disabled}
                    onDiscovered={() => state.load(detail.id)}
                  />
                )}
            </details>
          </div>
          <InStoreSummary detail={detail} shopId={state.shopId} />
        </div>}
      </main>
    </div>
  );
}
