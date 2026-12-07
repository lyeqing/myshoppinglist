"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AdminAccount, defaultAdminQuery, useAdminStore } from "@/stores/admin-store";

const field = "h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 disabled:opacity-50";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-40";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-40";
const paths = {
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  bag: "M6 7h12l2 14H4L6 7ZM9 7V5a3 3 0 0 1 6 0v2",
  map: "m9 18-6 3V6l6-3 6 3 6-3v15l-6 3-6-3ZM9 3v15M15 6v15",
  box: "m12 3 9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  search: "m21 21-4.5-4.5M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  arrow: "M5 12h14m-5-5 5 5-5 5",
  close: "m6 6 12 12M6 18 18 6",
  lock: "M5 11h14v10H5V11ZM8 11V7a4 4 0 0 1 8 0v4",
} as const;
function Icon({ name, className = "h-5 w-5" }: { name: keyof typeof paths; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}><path d={paths[name]} /></svg>;
}
function date(value?: string | null) { return value ? new Date(value).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "Not recorded"; }
function Status({ account }: { account: AdminAccount }) {
  const label = !account.isActive ? "Suspended" : account.isTrial ? "Trial" : account.isPaid ? "Paid / complimentary" : "Free";
  const tone = !account.isActive ? "bg-rose-50 text-rose-700 ring-rose-600/15" : account.isTrial ? "bg-amber-50 text-amber-800 ring-amber-600/15" : account.isPaid ? "bg-teal-50 text-teal-800 ring-teal-600/15" : "bg-slate-100 text-slate-600 ring-slate-500/10";
  return <span className={"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset " + tone}><span className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>;
}
function Avatar({ account }: { account: AdminAccount }) {
  return <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-sm font-semibold text-teal-800">{(account.displayName || "?").trim().split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span>;
}
function Usage() {
  const { usage, usageBusy, usageError, loadUsage, openedAccountId } = useAdminStore();
  return <div className="space-y-6">
    <div><h3 className="text-lg font-semibold text-slate-900">Recorded usage</h3><p className="mt-1 text-sm text-slate-500">Account activity from available records.</p></div>
    {usageBusy && <p role="status" className="py-8 text-sm text-slate-500">Loading usage…</p>}
    {usageError && <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800"><p>{usageError}</p><button type="button" onClick={() => void loadUsage(openedAccountId)} className={button + " mt-3"}>Retry usage</button></div>}
    {usage && <>
      <dl className="grid grid-cols-2 gap-3">
        {Object.entries({ "Current lists": usage.currentLists, "Archived lists": usage.archivedLists, "Saved-item records": usage.savedItemRecords, "Active sessions": usage.activeSessions }).map(([label, value]) =>
          <div key={label} className="rounded-xl border border-slate-200 p-4"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value.toLocaleString()}</dd></div>)}
      </dl>
      <dl className="space-y-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-slate-500">Linked extension devices</dt><dd className="font-medium">{usage.linkedExtensionDevices}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Last session contact</dt><dd className="text-right font-medium">{date(usage.lastSessionContact)}</dd></div></dl>
      <div className="overflow-hidden rounded-xl border border-slate-200"><table className="w-full text-left text-sm"><caption className="px-4 py-3 text-left font-semibold text-slate-900">Recent activity</caption><thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500"><tr><th scope="col" className="px-4 py-3 font-medium">Recorded activity</th>{usage.windows.map(w => <th key={w.days} scope="col" className="px-3 py-3 text-right font-medium">Last {w.days} days</th>)}</tr></thead><tbody className="divide-y divide-slate-100">
        {([["Saved items", "savedItemRecords"], ["Completed imports", "importsCompleted"], ["Partial imports", "importsPartial"], ["Failed imports", "importsFailed"], ["Queued imports", "importsQueued"], ["Processing imports", "importsProcessing"], ["Cancelled imports", "importsCancelled"]] as const).map(([label, key]) => <tr key={key}><th scope="row" className="px-4 py-3 font-normal text-slate-600">{label}</th>{usage.windows.map(w => <td key={w.days} className="px-3 py-3 text-right font-medium tabular-nums text-slate-900">{w[key]}</td>)}</tr>)}
      </tbody></table></div>
      <details className="rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500"><summary className="cursor-pointer font-medium text-slate-600">How these figures are counted</summary><p className="mt-2">Counts reflect stored records; saved items are records rather than quantities or clicks. Imports use request creation time and current outcomes. Linked devices have an active source session. Optional event history has separate collection and retention limits.</p><p className="mt-2">Updated {new Date(usage.checkedAt).toLocaleString()}.</p></details>
    </>}
  </div>;
}
const tabs = ["Overview", "Usage", "Access", "History"] as const;
type Tab = typeof tabs[number];
function AccountPanel({ account }: { account: AdminAccount }) {
  const { openAccount, loadUsage, inspect, review, selected, busy, saving, error, save } = useAdminStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [draft, setDraft] = useState(account);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [discard, setDiscard] = useState(false);
  const dirty = draft.isPaid !== account.isPaid || draft.isActive !== account.isActive || draft.contributionBlocked !== account.contributionBlocked || !!reason.trim();
  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    return () => {
      document.body.style.overflow = previousOverflow;
      element?.close();
      requestAnimationFrame(() => {
        if (document.querySelector("dialog[open]")) return;
        const triggers = document.querySelectorAll<HTMLButtonElement>('button[aria-label="View account ' + account.id + '"]');
        [...triggers].find(trigger => trigger.getClientRects().length > 0)?.focus();
      });
    };
  }, [account.id]);
  const close = () => { if (saving) return; if (dirty) setDiscard(true); else openAccount(null); };
  const choose = (next: Tab) => { setTab(next); if (next === "Usage") void loadUsage(account.id); if (next === "History") void inspect(account.id); };
  const keyboard = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault(); choose(tabs[next]); document.getElementById("account-tab-" + tabs[next])?.focus();
  };
  const update = (changes: Partial<AdminAccount>) => { setDraft({ ...draft, ...changes }); setConfirm(false); };
  return <dialog ref={dialog} aria-labelledby="account-panel-title" onCancel={event => { event.preventDefault(); close(); }} className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl border-0 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/35">
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="flex items-start gap-3 px-5 py-5 sm:px-7"><Avatar account={account} /><div className="min-w-0 flex-1"><h2 id="account-panel-title" className="break-words text-lg font-semibold text-slate-900">{account.displayName || "Unnamed account"}</h2><p className="mt-0.5 break-all text-sm text-slate-500">{account.email || "Trial account"}</p><p className="mt-2 text-xs text-slate-500">Account #{account.id}</p></div><button type="button" aria-label="Close account details" disabled={saving} onClick={close} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-40"><Icon name="close" /></button></div>
        <div role="tablist" aria-label="Account details" className="flex px-5 sm:px-7">{tabs.map((name, i) => <button key={name} id={"account-tab-" + name} role="tab" aria-selected={tab === name} aria-controls={"account-panel-" + name} tabIndex={tab === name ? 0 : -1} disabled={saving} onKeyDown={e => keyboard(e, i)} onClick={() => choose(name)} className={"min-h-12 flex-1 border-b-2 px-2 text-sm font-medium outline-offset-[-3px] focus-visible:outline-2 focus-visible:outline-teal-600 " + (tab === name ? "border-teal-700 text-teal-800" : "border-transparent text-slate-500 hover:text-slate-900")}>{name}</button>)}</div>
      </header>
      <div className="flex-1 space-y-5 p-5 sm:p-7">
        {discard && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><p className="font-semibold text-amber-950">Discard unsaved changes?</p><p className="mt-1 text-amber-800">Your changes have not been saved.</p><div className="mt-3 flex flex-wrap gap-2"><button className={button} onClick={() => setDiscard(false)}>Keep editing</button><button className={primary} onClick={() => openAccount(null)}>Discard changes</button></div></div>}
        {error && <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        <section hidden={tab !== "Overview"} role="tabpanel" id="account-panel-Overview" aria-labelledby="account-tab-Overview" tabIndex={0} className="space-y-6">
          <div className="flex items-center justify-between gap-3"><h3 className="text-lg font-semibold text-slate-900">Account overview</h3><Status account={account} /></div>
          <dl className="divide-y divide-slate-100 text-sm">{Object.entries({ "Registered": date(account.createdDate), "Last session contact": date(account.lastSessionContact), "Last item saved": date(account.lastItemSave), "Shared collection": account.contributionEnabled ? "Enabled" : "Off", "Contributions": account.contributionBlocked ? "Blocked" : "Allowed" }).map(([label, value]) => <div key={label} className="flex justify-between gap-6 py-4"><dt className="text-slate-500">{label}</dt><dd className="text-right font-medium text-slate-800">{value}</dd></div>)}</dl>
          <div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Lists, including archived</p><p className="mt-2 text-2xl font-semibold text-slate-900">{account.listCount}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Saved-item records</p><p className="mt-2 text-2xl font-semibold text-slate-900">{account.savedItemCount}</p></div></div>
          <button type="button" className={button + " w-full"} onClick={() => choose("Usage")}>View usage details<Icon name="arrow" className="h-4 w-4" /></button>
        </section>
        <section hidden={tab !== "Usage"} role="tabpanel" id="account-panel-Usage" aria-labelledby="account-tab-Usage" tabIndex={0}>{tab === "Usage" && <Usage />}</section>
        <section hidden={tab !== "Access"} role="tabpanel" id="account-panel-Access" aria-labelledby="account-tab-Access" tabIndex={0} className="space-y-5">
          <div><h3 className="text-lg font-semibold text-slate-900">Account access</h3><p className="mt-1 text-sm text-slate-500">Changes require a reason and your confirmation.</p></div>
          <form className="space-y-5" onSubmit={event => { event.preventDefault(); if (!confirm) setConfirm(true); else void save(draft, reason); }}>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {([{ key: "isPaid", label: "Paid / complimentary entitlement", help: "Manual entitlement. No charge is made.", checked: draft.isPaid }, { key: "contributionBlocked", label: "Block contributions", help: "Keep shopping access while preventing shared contributions.", checked: draft.contributionBlocked }, { key: "isActive", label: "Suspend account", help: "End sign-in sessions and prevent account access.", checked: !draft.isActive }] as const).map(control => <label key={control.key} className="flex cursor-pointer items-start gap-3 p-4"><input aria-label={control.label} type="checkbox" disabled={busy} checked={control.checked} onChange={e => update({ [control.key]: control.key === "isActive" ? !e.target.checked : e.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700" /><span><span className="block text-sm font-medium text-slate-800">{control.label}</span><span className="mt-1 block text-xs leading-relaxed text-slate-500">{control.help}</span></span></label>)}
            </div>
            {!draft.isActive && <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Suspension signs this customer out. Restoring access requires a new sign-in.</p>}
            <label className="block text-sm font-medium text-slate-700">Review reason<textarea required maxLength={1000} disabled={busy} value={reason} onChange={e => { setReason(e.target.value); setConfirm(false); }} placeholder="Explain why this change is needed" className="mt-2 min-h-28 w-full resize-y rounded-lg border border-slate-200 p-3 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15" /></label>
            {account.restrictionReason && <p className="text-xs leading-relaxed text-slate-500">Previous reason: {account.restrictionReason}</p>}
            {confirm && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Confirm this account change. {draft.isActive ? "The account will be active." : "Suspension ends its sessions and stops account access."}</div>}
            <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy || !reason.trim() || draft.isPaid === account.isPaid && draft.isActive === account.isActive && draft.contributionBlocked === account.contributionBlocked} className={primary}>{saving ? "Saving…" : confirm ? "Confirm changes" : "Review changes"}</button>{confirm && <button type="button" disabled={busy} onClick={() => setConfirm(false)} className={button}>Cancel change</button>}</div>
          </form>
        </section>
        <section hidden={tab !== "History"} role="tabpanel" id="account-panel-History" aria-labelledby="account-tab-History" tabIndex={0} className="space-y-5">
          <div><h3 className="text-lg font-semibold text-slate-900">Contributions & history</h3><p className="mt-1 text-sm text-slate-500">Review evidence before making access changes.</p></div>
          {busy && <p role="status" className="text-sm text-slate-500">Loading history…</p>}
          {!busy && !review && <button className={button} onClick={() => void inspect(account.id)}>Retry history</button>}
          {review && selected === account.id && <><section><h4 className="text-sm font-semibold text-slate-800">Latest observations</h4>{!review.observations.length && <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No observations recorded.</p>}<div className="mt-3 divide-y divide-slate-100">{review.observations.map(o => <div key={o.id} className="space-y-1 py-4 text-xs text-slate-500"><p className="break-words font-medium text-slate-800">{o.outcome}</p><p>{date(o.receivedAt)} · {o.source} · v{o.extensionVersion}</p><p className="break-all">{o.url}</p></div>)}</div></section><section><h4 className="text-sm font-semibold text-slate-800">Administrator decisions</h4>{!review.actions.length && <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No administrator actions recorded.</p>}{review.actions.map(a => <div key={a.id} className="mt-3 rounded-xl border border-slate-200 p-4 text-sm"><p className="text-xs text-slate-500">{date(a.createdAt)} · Administrator #{a.administratorId}</p><p className="mt-2 break-words text-slate-800">{a.reason}</p><details className="mt-3 text-xs text-slate-500"><summary className="cursor-pointer">Change details</summary><p className="mt-2 break-all">Before: {a.beforeJson}</p><p className="mt-1 break-all">After: {a.afterJson}</p></details></div>)}</section></>}
          <Link href={"/superadmin/account/" + account.id} className={button + " w-full"}>Open operational event history<Icon name="arrow" className="h-4 w-4" /></Link><p className="text-xs leading-relaxed text-slate-500">Event history depends on enabled collection and retained data. Only the latest 100 observations and decisions are shown here.</p>
        </section>
      </div>
    </div>
  </dialog>;
}
export function AdminAccounts() {
  const { accounts, busy, error, load, query, total, totalPages, openedAccountId, openAccount } = useAdminStore();
  const [filters, setFilters] = useState({ ...defaultAdminQuery });
  useEffect(() => {
    const changed = () => { setFilters({ ...defaultAdminQuery }); useAdminStore.getState().clear(); void load(); };
    window.addEventListener("myshoppinglist-session-changed", changed); void load();
    return () => { window.removeEventListener("myshoppinglist-session-changed", changed); useAdminStore.getState().clear(); };
  }, [load]);
  const active = accounts.find(account => account.id === openedAccountId);
  const links = [{ href: "/admin", label: "Accounts", icon: "users" }, { href: "/admin/shop-locations", label: "Store locations", icon: "map" }, { href: "/admin/product-alternatives", label: "Product alternatives", icon: "box" }, { href: "/admin/health", label: "Retailer health", icon: "pulse" }] as const;
  return <main className="min-h-screen bg-slate-50 text-slate-800 lg:grid lg:grid-cols-[216px_minmax(0,1fr)]">
    <aside className="bg-[#102e30] text-white lg:sticky lg:top-0 lg:h-screen">
      <Link href="/" className="flex items-center gap-3 px-5 py-6 text-sm font-semibold tracking-tight lg:py-8"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-teal-200"><Icon name="bag" /></span>MyShoppingList</Link>
      <p className="hidden px-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-100/40 lg:block">Workspace</p>
      <nav aria-label="Administration sections" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:mt-3 lg:flex-col lg:pb-0">{links.map(link => <Link key={link.href} href={link.href} aria-current={link.href === "/admin" ? "page" : undefined} className={"flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-sm transition " + (link.href === "/admin" ? "bg-white/10 font-medium text-white" : "text-teal-100/65 hover:bg-white/5 hover:text-white")}><Icon name={link.icon} className="h-[18px] w-[18px]" />{link.label}</Link>)}</nav>
      <div className="absolute right-5 bottom-7 left-5 hidden items-center gap-2 border-t border-white/10 pt-5 text-xs text-teal-100/45 lg:flex"><Icon name="lock" className="h-3.5 w-3.5" />Administrator workspace</div>
    </aside>
    <div className="min-w-0 px-4 py-7 sm:px-7 lg:px-8 lg:py-10 xl:px-12">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-teal-700">Administration</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Accounts</h1><p className="mt-2 text-sm text-slate-500">Manage access and understand account activity.</p></div><Link href="/" className={button + " !border-transparent !bg-transparent !px-0 !text-slate-500"}>Back to shopping list<Icon name="arrow" className="h-4 w-4" /></Link></header>
        <section aria-label="Account management" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <form className="space-y-4 border-b border-slate-200 p-4 sm:p-5" onSubmit={e => { e.preventDefault(); void load({ ...filters, page: 1 }); }}>
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-slate-900">All accounts {!busy && !error && <span className="ml-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-500">{total.toLocaleString()}</span>}</h2><button type="button" disabled={busy} onClick={() => { setFilters({ ...defaultAdminQuery }); void load({ ...defaultAdminQuery }); }} className="min-h-9 text-xs font-medium text-slate-500 hover:text-teal-800 disabled:opacity-40">Reset filters</button></div>
            <div className="grid grid-cols-2 items-end gap-3 xl:grid-cols-[minmax(180px,1fr)_185px_175px_130px_auto]">
              <label className="col-span-2 xl:col-span-1"><span className="mb-1.5 block text-xs font-medium text-slate-500">Search accounts</span><span className="relative block"><span className="pointer-events-none absolute top-3 left-3 z-10 text-slate-500"><Icon name="search" className="h-5 w-5" /></span><input aria-label="Search accounts" value={filters.search} disabled={busy} onChange={e => setFilters({ ...filters, search: e.target.value })} placeholder="Name, email or ID" className={field + " !pl-10"} /></span></label>
              <label className="text-xs font-medium text-slate-500">Account state<select aria-label="Account state" disabled={busy} value={filters.state} onChange={e => setFilters({ ...filters, state: e.target.value })} className={field + " mt-1.5"}><option value="">All states</option><option value="trial">Trial</option><option value="free">Free</option><option value="paid">Paid / complimentary</option><option value="suspended">Suspended</option></select></label>
              <label className="text-xs font-medium text-slate-500">Sort by<select aria-label="Sort by" disabled={busy} value={filters.sort} onChange={e => setFilters({ ...filters, sort: e.target.value })} className={field + " mt-1.5"}><option value="created">Registration date</option><option value="email">Email</option><option value="contact">Last contact</option><option value="lists">List count</option><option value="saved">Saved-item count</option></select></label>
              <label className="text-xs font-medium text-slate-500">Order<select aria-label="Order" disabled={busy} value={filters.direction} onChange={e => setFilters({ ...filters, direction: e.target.value })} className={field + " mt-1.5"}><option value="desc">Descending</option><option value="asc">Ascending</option></select></label>
              <button type="submit" disabled={busy} className={primary}>Apply filters</button>
            </div>
          </form>
          {error && <div role="alert" className="m-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800"><p>{error}</p><button onClick={() => void load()} className={button + " mt-3"}>Retry accounts</button></div>}
          {busy && <div role="status" className="space-y-4 px-5 py-10 text-sm text-slate-500"><p>Loading accounts…</p><div aria-hidden="true" className="h-2 w-48 animate-pulse rounded bg-slate-100" /></div>}
          {!busy && !error && !accounts.length && <div className="px-6 py-16 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-500"><Icon name="users" /></span><h3 className="mt-4 text-sm font-semibold text-slate-900">No matching accounts.</h3><p className="mt-2 text-sm text-slate-500">Try another name, email or account ID, or reset your filters.</p></div>}
          {!busy && !error && accounts.length > 0 && <>
            <div className="hidden md:block"><table className="w-full table-fixed text-left text-sm"><caption className="sr-only">Accounts matching your filters</caption><thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500"><tr><th scope="col" className="w-[36%] px-5 py-3 font-medium">Account</th><th scope="col" className="w-[23%] py-3 font-medium">Status</th><th scope="col" className="w-[19%] py-3 font-medium">Last contact</th><th scope="col" className="w-[8%] py-3 text-right font-medium">Lists</th><th scope="col" className="w-[8%] py-3 text-right font-medium">Saved</th><th scope="col" className="w-[6%] py-3"><span className="sr-only">Details</span></th></tr></thead><tbody className="divide-y divide-slate-100">{accounts.map(account => <tr key={account.id} className="group hover:bg-slate-50/70"><td className="px-5 py-4"><div className="flex min-w-0 items-center gap-3"><Avatar account={account} /><div className="min-w-0"><button aria-label={"View account " + account.id} onClick={() => openAccount(account.id)} className="block max-w-full truncate text-left font-semibold text-slate-800 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600">{account.displayName || "Unnamed account"}</button><p className="mt-1 truncate text-xs text-slate-500" title={account.email || undefined}>{account.email || "Trial account · #" + account.id}</p></div></div></td><td className="py-4"><Status account={account} /></td><td className="py-4 text-xs text-slate-500">{date(account.lastSessionContact)}</td><td className="py-4 text-right text-sm tabular-nums text-slate-600">{account.listCount.toLocaleString()}</td><td className="py-4 text-right text-sm tabular-nums text-slate-600">{account.savedItemCount.toLocaleString()}</td><td className="py-4 text-center"><span aria-hidden="true" className="text-slate-300">›</span></td></tr>)}</tbody></table></div>
            <div className="divide-y divide-slate-100 md:hidden">{accounts.map(account => <button key={account.id} aria-label={"View account " + account.id} onClick={() => openAccount(account.id)} className="block w-full p-4 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-teal-600"><span className="flex items-start gap-3"><Avatar account={account} /><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-slate-800">{account.displayName || "Unnamed account"}</span><span className="text-slate-300" aria-hidden="true">›</span></span><span className="mt-1 block truncate text-xs text-slate-500">{account.email || "Trial account · #" + account.id}</span><span className="mt-3 flex flex-wrap items-center gap-3"><Status account={account} /><span className="text-xs text-slate-500">{account.listCount} lists · {account.savedItemCount} saved</span></span><span className="mt-2 block text-xs text-slate-500">Last contact: {date(account.lastSessionContact)}</span></span></span></button>)}</div>
          </>}
          {!busy && !error && <nav aria-label="Account pagination" className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 px-4 py-4 text-xs text-slate-500 sm:px-5"><p role="status">{total === 0 ? "0 matching accounts" : "Showing " + ((query.page - 1) * query.pageSize + 1) + "–" + ((query.page - 1) * query.pageSize + accounts.length) + " of " + total + " accounts"}</p><div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2">Rows<select aria-label="Accounts per page" value={filters.pageSize} onChange={e => { const size = Number(e.target.value); setFilters({ ...filters, pageSize: size }); void load({ pageSize: size, page: 1 }); }} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700">{[10, 25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}</select></label><span>Page {query.page} of {totalPages}</span><button aria-label="Previous page" disabled={query.page <= 1} onClick={() => void load({ page: query.page - 1 })} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-lg text-slate-600 hover:bg-slate-50 disabled:opacity-30">‹</button><button aria-label="Next page" disabled={query.page >= totalPages} onClick={() => void load({ page: query.page + 1 })} className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-lg text-slate-600 hover:bg-slate-50 disabled:opacity-30">›</button></div></nav>}
        </section>
        <p className="flex items-center gap-2 text-xs text-slate-500"><Icon name="lock" className="h-3.5 w-3.5" />Account changes require a review reason and confirmation.</p>
      </div>
    </div>
    {active && <AccountPanel key={active.id + "-" + active.updatedDate} account={active} />}
  </main>;
}
