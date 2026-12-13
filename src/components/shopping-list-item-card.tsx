"use client";

import PriceObservationContextPanel from "./price-observation-context";
import ProductBadges from "./product-badges";

import { useState } from "react";
import PackAlternatives from "./pack-alternatives";
import BrandAlternatives from "./brand-alternatives";
import PackDiscoveryControls from "./pack-discovery-controls";
import BrandDiscoveryControls from "./brand-discovery-controls";
import type {
  ListItem,
  ListItemUpdate,
  PlanningItem,
  PlanningPrice,
} from "@/lib/api-types";
import {
  priceAge,
  usePriceNow,
} from "@/lib/price-age";
import { ApiError } from "@/lib/api-client";
import { money } from "./shopping-list-cost-summary";

function safeLink(value: string | null) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

function lineTotal(price: PlanningPrice, quantity: number) {
  quantity = price.substitution?.quantity ?? quantity;
  return price.includedInTotal && price.quantityPrice?.quantity === quantity
    ? price.quantityPrice.total
    : (price.price ?? 0) * quantity;
}

function PriceDetail({
  price,
  quantity,
  primary = false,
}: {
  price: PlanningPrice;
  quantity: number;
  primary?: boolean;
}) {
  quantity = price.substitution?.quantity ?? quantity;
  const now = usePriceNow(price.checkedDate);
  const link = safeLink(price.productUrl);
  return (
    <div className="text-sm text-slate-500">
      {price.substitution && <p className="mb-1 font-semibold text-primary-700">Chosen alternative: {price.substitution.product.name} · {price.substitution.quantity} packages</p>}
      <p>
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            {primary ? `View at ${price.shopName}` : price.shopName}
          </a>
        ) : (
          price.shopName
        )}
        {!primary && ": "}
        {!primary &&
          (price.price !== null ? (
            <>
              {money(lineTotal(price, quantity))} total · {money(price.price)}{" "}
              single-item price
            </>
          ) : (
            "No price available"
          ))}
        {!price.includedInTotal && (
          <span className="ml-2 text-amber-800">— {price.status}</span>
        )}
      </p>
      {price.multibuy ? (
        <aside
          aria-label={`${price.shopName} multibuy offer`}
          className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950"
        >
          <p className="text-base font-bold">
            Buy {price.multibuy.quantity} for {money(price.multibuy.total)}
          </p>
          <p className="mt-1 font-medium">
            {money(price.multibuy.unitPrice)} each when buying{" "}
            {price.multibuy.quantity}
          </p>
          <p className="mt-1 text-sm">
            Save {money(price.multibuy.savings)} compared with buying{" "}
            {price.multibuy.quantity} individually.
          </p>
          <p className="mt-2 text-xs">
            {price.specialDescription}. Eligible products only; see retailer for
            offer terms.
          </p>
          <p className="mt-1 text-xs font-medium">
            {price.quantityPrice?.quantity === quantity &&
            price.quantityPrice.appliedBundles > 0
              ? `Deal applied ${price.quantityPrice.appliedBundles} time(s). Save ${money(price.quantityPrice.savings)} on your quantity (normally ${money(price.quantityPrice.ordinaryTotal)}).${price.quantityPrice.remainingQuantity ? ` ${price.quantityPrice.remainingQuantity} remaining at the single-item price.` : ""}`
              : `Single-item price used. Buy ${price.multibuy.quantity} of this product to qualify.`}
          </p>
        </aside>
      ) : (
        price.specialDescription && (
          <p className="mt-1 text-xs">{price.specialDescription}</p>
        )
      )}
      <p className="mt-1 text-xs">
        {price.retailerProductName && <span className="mb-1 block">{price.retailerProductName}</span>}
        {price.observation?.sourceType === "AiResearch" ? `AI report timestamp: ${price.checkedDate ? new Date(price.checkedDate).toLocaleString("en-AU") : "Unknown"}` : priceAge(
          price.checkedDate,
          price.includedInTotal && price.price !== null,
          now,
        )}
      </p>
      <PriceObservationContextPanel
        observation={price.observation}
        hasPrice={price.price !== null || price.checkedDate !== null}
        shopName={price.shopName}
      />
    </div>
  );
}

export default function ShoppingListItemCard({
  row,
  accountId,
  onDiscovered,
  disabled,
  save,
  remove,
  reload,
}: {
  row: PlanningItem;
  accountId?: number;
  onDiscovered?: () => Promise<unknown>;
  disabled: boolean;
  save: (id: number, edit: ListItemUpdate) => Promise<ListItem>;
  remove: (id: number, expectedUpdatedDate: string) => Promise<void>;
  reload: (id: number) => Promise<ListItem | null>;
}) {
  const { item, prices } = row;
  const reports = row.researchReports ?? [];
  const [draft, setDraft] = useState<{ notes: string; version: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const locked = busy || disabled;
  const best = prices
    .filter((p) => p.includedInTotal && p.price !== null)
    .sort(
      (a, b) => lineTotal(a, item.quantity) - lineTotal(b, item.quantity),
    )[0];
  const ties = best
    ? prices.filter(
        (p) =>
          p.includedInTotal &&
          p.price !== null &&
          lineTotal(p, item.quantity) === lineTotal(best, item.quantity),
      )
    : [];
  const title = item.product.name.replace(/\s*\|\s*/g, " · ");
  const pack =
    item.product.packSize && item.product.packUnit
      ? `${item.product.packQuantity && item.product.packQuantity > 1 ? item.product.packQuantity + " × " : ""}${item.product.packSize}${item.product.packUnit}`
      : null;

  async function act(action: () => Promise<void>) {
    if (locked) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setConflict(e instanceof ApiError && e.status === 409);
      setError(
        e instanceof Error ? e.message : "Unable to save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function quantity(value: number) {
    await act(async () => {
      const saved = await save(item.id, {
        quantity: value,
        notes: item.notes,
        isPurchased: item.isPurchased,
        isHidden: item.isHidden,
        expectedUpdatedDate: item.updatedDate,
      });
      // Our own quantity edit should not conflict with a note draft based on this version.
      setDraft((previous) =>
        previous?.version === item.updatedDate
          ? { ...previous, version: saved.updatedDate }
          : previous,
      );
      setNotice("Quantity saved.");
    });
  }
  async function saveNote() {
    if (!draft) return;
    await act(async () => {
      await save(item.id, {
        quantity: item.quantity,
        notes: draft.notes || null,
        isPurchased: item.isPurchased,
        isHidden: item.isHidden,
        expectedUpdatedDate: draft.version,
      });
      setDraft(null);
      setConflict(false);
      setNotice("Note saved.");
    });
  }
  async function refresh() {
    await act(async () => {
      const latest = await reload(item.id);
      if (!latest) throw new Error("This item is no longer available.");
      setDraft((previous) =>
        previous
          ? { notes: latest.notes ?? "", version: latest.updatedDate }
          : null,
      );
      setConflict(false);
      setNotice("Latest saved version loaded.");
    });
  }
  const button =
    "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50";
  return (
    <article
      id={`list-item-${item.id}`}
      aria-label={title}
      className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-start gap-4">
        {safeLink(item.product.imageUrl) && (
          // Retailer image URLs are stored externally; avoid requiring an image proxy.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={safeLink(item.product.imageUrl)}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-16 w-16 shrink-0 rounded-lg object-contain"
          />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="wrap-break-word font-semibold text-slate-900">
            {title}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {[item.product.brand, pack].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <ProductBadges accountId={accountId} productId={item.product.id} name={item.product.name} />
      <div className="mt-4">
        {best ? (
          <div className="rounded-xl bg-emerald-50 p-4">
            <p className="text-xl font-bold text-emerald-900">
              {money(lineTotal(best, item.quantity))}{" "}
              <span className="text-base font-semibold">
                at {ties.map((p) => p.shopName).join(" & ")}
              </span>
            </p>
            <p className="mt-1 text-sm text-emerald-800">
              {money(best.price!)} single-item price · Total for {best.substitution?.quantity ?? item.quantity}{" "}
              · {prices.some(p => p.substitution) ? "Includes your chosen alternative" : best.observation?.sourceType === "AiResearch" ? "AI-found price" : "Lowest observed price"}
            </p>
            <div className="mt-2">
              <PriceDetail price={best} quantity={item.quantity} primary />
            </div>
          </div>
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {reports.length ? "Price unknown. Available AI research is shown below." : "No current comparable price available."}
          </p>
        )}
        {reports.length > 0 && <section aria-label="AI-reported prices" className="mt-3 space-y-3">
          {reports.map(report => <div key={report.candidateId} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-semibold">{report.retailer.toUpperCase()} · {report.reportedPrice === null ? "Reported price unknown" : `${money(report.reportedPrice)} reported per package`}</p>
            {report.productName && <p className="mt-1">{report.productName}{report.packLabel ? ` · ${report.packLabel}` : ""}</p>}
            <p className="mt-1 text-amber-900">AI-found price{row.researchGroup?.isChosen && row.prices.some(price => price.shopId === item.preferredShopId && price.productUrl === report.sourceUrl) ? " · Chosen for your shopping total" : " · Available for store comparison"}</p>
            <p className="mt-1">AI report timestamp: {new Date(report.reportedAt).toLocaleString("en-AU")}</p>
            <p className="text-xs">This is the AI-reported evidence time, not an independent verification of the retailer’s current price.</p>
            <p className="mt-1">Store scope: {report.priceScope === "Unknown" ? "Unknown" : report.priceScope}{report.locationName ? ` · Reported location: ${report.locationName}` : " · Location unknown"}. Match: {report.match.replaceAll("_", " ")}.</p>
            {report.unitPrice !== null && <p>Reported unit cost: ${report.unitPrice.toFixed(4)} per {report.unitBasis}</p>}
            {safeLink(report.sourceUrl) && <a className="mt-2 inline-block text-primary-700 underline" href={safeLink(report.sourceUrl)} target="_blank" rel="noopener noreferrer">Review {report.retailer} source</a>}
            <details className="mt-2"><summary>Source evidence and limitations</summary><p className="mt-2 whitespace-pre-wrap break-words">{report.evidence}</p></details>
          </div>)}
        </section>}
        <div className="mt-3 space-y-3">
          {prices
            .filter((p) => p !== best && (p.price !== null || !reports.some(report => report.sourceUrl === p.productUrl)))
            .map((price) => (
              <PriceDetail
                key={price.shopId}
                price={price}
                quantity={item.quantity}
              />
            ))}
        </div>
      </div>
      {!item.isPurchased && !item.isHidden && onDiscovered && (
        <>
          <PackDiscoveryControls
            accountId={accountId}
            listId={item.shoppingListId}
            itemId={item.id}
            disabled={locked}
            onDiscovered={onDiscovered}
          />
          <BrandDiscoveryControls
            accountId={accountId}
            listId={item.shoppingListId}
            itemId={item.id}
            disabled={locked}
            onDiscovered={onDiscovered}
          />
        </>
      )}
      {row.personalComparison && (
        <section aria-label="Automatic retailer checks" className="mt-4 rounded-xl border border-primary-100 bg-primary-50 p-3 text-sm">
          <h3 className="font-semibold">Retailer checks</h3>
          <p className="mt-1 text-slate-600">{row.personalComparison.status === "Checking" ? "Retailer checks are in progress…" : row.personalComparison.status === "Completed" ? "Checks complete." : "These saved checks may be incomplete. Use AI research to investigate missing prices."}</p>
          {row.personalComparison.retailers.map(retailer => (
            <div key={retailer.code} className="mt-3">
              <p className="font-semibold">{retailer.name}</p>
              <p>{retailer.message || (retailer.status === "Pending" ? "Waiting to check" : "Checking…")}</p>
              {retailer.exactMatches.map(candidate => (
                <p key={candidate.url} className="mt-1">Exact match: {safeLink(candidate.url) ? <a href={safeLink(candidate.url)} target="_blank" rel="noreferrer" className="underline">{candidate.name}</a> : candidate.name} · {candidate.price === null ? "Price unavailable" : money(candidate.price)}</p>
              ))}
              {retailer.alternatives.length > 0 && <p className="mt-2 font-semibold">Alternatives · excluded from exact totals</p>}
              {retailer.alternatives.map(candidate => (
                <div key={candidate.url} className="mt-2">
                  <p>{safeLink(candidate.url) ? <a href={safeLink(candidate.url)} target="_blank" rel="noreferrer" className="underline">{candidate.name}</a> : candidate.name} · {candidate.relationship} · {candidate.price === null ? "Price unavailable" : money(candidate.price)}</p>
                  <p className="text-xs text-slate-600">{candidate.priceNotice} · Observed {new Date(candidate.observedAt).toLocaleString("en-AU")}. Store location unverified. Review suitability before choosing.</p>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
      <PackAlternatives alternatives={row.packAlternatives} />
      <BrandAlternatives alternatives={row.brandAlternatives} choices={row.substitutions} item={item} accountId={accountId} disabled={locked} onChanged={onDiscovered} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div
          className="flex items-center gap-3"
          role="group"
          aria-label="Quantity"
        >
          <span className="text-sm text-slate-600">Qty</span>
          <button
            className={button}
            aria-label="Decrease quantity"
            disabled={locked || conflict || item.quantity <= 1}
            onClick={() => void quantity(item.quantity - 1)}
          >
            −
          </button>
          <output
            aria-label="Item quantity"
            className="min-w-6 text-center font-semibold"
          >
            {item.quantity}
          </output>
          <button
            className={button}
            aria-label="Increase quantity"
            disabled={locked || conflict || item.quantity >= 2147483647}
            onClick={() => void quantity(item.quantity + 1)}
          >
            +
          </button>
        </div>
        <div className="flex items-center gap-4 text-sm">
          {!draft && (
            <button
              className="font-semibold text-primary-700 disabled:opacity-50"
              disabled={locked}
              onClick={() =>
                setDraft({ notes: item.notes ?? "", version: item.updatedDate })
              }
            >
              {item.notes ? "Edit note" : "Add note"}
            </button>
          )}
          <button
            className="font-semibold text-red-700 disabled:opacity-50"
            disabled={locked}
            onClick={() => setConfirmDelete(true)}
          >
            Delete
          </button>
        </div>
      </div>
      {item.notes && !draft && (
        <p className="mt-3 whitespace-pre-wrap wrap-break-word text-sm text-slate-600">
          {item.notes}
        </p>
      )}
      {draft && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void saveNote();
          }}
        >
          <label className="block text-sm">
            Notes
            <textarea
              aria-label="Notes"
              disabled={locked}
              maxLength={4000}
              rows={2}
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {draft.version !== item.updatedDate && (
            <p className="text-sm text-amber-800">
              This item has changed. Your draft is kept. Load the latest saved
              version before saving.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              className={button}
              disabled={
                locked || conflict || draft.version !== item.updatedDate
              }
            >
              Save note
            </button>
            <button
              type="button"
              className={button}
              disabled={locked}
              onClick={() => {
                setDraft(null);
                setConflict(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {(conflict || (draft && draft.version !== item.updatedDate)) && (
        <button
          className={`${button} mt-3`}
          disabled={locked}
          onClick={() => void refresh()}
        >
          Load latest saved version
        </button>
      )}
      {confirmDelete && (
        <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-900">
          <p>Remove this item from your shopping list?</p>
          <div className="mt-2 flex gap-3">
            <button
              className={button}
              disabled={locked}
              onClick={() => void act(() => remove(item.id, item.updatedDate))}
            >
              Delete item
            </button>
            <button
              className={button}
              disabled={locked}
              onClick={() => setConfirmDelete(false)}
            >
              Keep item
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-amber-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-slate-500">
          {notice}
        </p>
      )}
    </article>
  );
}
