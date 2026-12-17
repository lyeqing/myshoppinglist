import PriceObservationContextPanel from "./price-observation-context";
import ProductBadges from "./product-badges";

import Link from "next/link";
import { priceAge } from "@/lib/price-age";
import type { InStoreItem, InStorePrice, InStoreRetailer } from "@/lib/api-types";
import { money } from "./shopping-list-cost-summary";
import PackAlternatives from "./pack-alternatives";
import BrandAlternatives from "./brand-alternatives";
import PackDiscoveryControls from "./pack-discovery-controls";
import BrandDiscoveryControls from "./brand-discovery-controls";

export function lineTotal(price: InStorePrice, quantity: number) {
  quantity = price.substitution?.quantity ?? quantity;
  return price.quantityPrice?.quantity === quantity
    ? price.quantityPrice.total
    : price.price! * quantity;
}

export default function InStoreItemRow({ row, selected, disabled, now, accountId, listId, purchase, reload }: {
  row: InStoreItem;
  selected?: InStoreRetailer;
  disabled: boolean;
  now: number | null;
  accountId?: number;
  listId: number;
  purchase: (row: InStoreItem) => Promise<void>;
  reload: () => Promise<void>;
}) {
  const prices = row.prices
    .filter((p) => p.price !== null)
    .sort(
      (a, b) =>
        lineTotal(a, row.item.quantity) -
        lineTotal(b, row.item.quantity),
    );
  const best = prices[0];
  const second = prices[1];
  const current = row.prices.find(
    (p) => p.shopId === selected?.id,
  );
  const alternative = prices.find(
    (p) => p.shopId !== selected?.id,
  );
  const { item } = row;
  const { product } = item;
  const shown = selected ? current : best;
  const pack = product.packSize != null
    ? `${product.packQuantity && product.packQuantity > 1 ? product.packQuantity + " × " : ""}${product.packSize}${product.packUnit ?? ""}`
    : product.packQuantity && product.packQuantity > 1 ? `${product.packQuantity} pack` : null;
  const ai = shown?.observation?.sourceType === "AiResearch";
  const unavailable = shown?.status === "Out of stock" || (!selected && row.prices.length > 0 && row.prices.every(p => p.status === "Out of stock"));
  const stale = shown?.status === "Stale price" || (!selected && !best && row.prices.some(p => p.status === "Stale price"));
  return <article className={`group/line min-w-0 bg-white p-3 sm:p-4 ${item.isPurchased ? "text-slate-500" : ""}`}>
    <div className="flex items-start gap-2">
      <label className="-ml-2 flex size-11 shrink-0 cursor-pointer items-center justify-center">
        <input type="checkbox" className="size-6 accent-primary-700" checked={item.isPurchased}
          disabled={disabled} aria-label={`Purchased ${product.name}`} onChange={() => void purchase(row)} />
      </label>
      <div className="min-w-0 flex-1 pt-1">
        <h4 className={`wrap-anywhere font-semibold ${item.isPurchased ? "line-through" : ""}`}>{product.name}</h4>
        <p className="mt-1 wrap-anywhere text-sm text-slate-600">
          {[pack && !product.name.toLowerCase().includes(pack.toLowerCase()) ? pack : null, shown?.shopName, `Qty ${item.quantity}`].filter(Boolean).join(" · ")}
        </p>
        {item.notes && <p className="mt-1 line-clamp-2 whitespace-pre-wrap wrap-anywhere group-has-[details[open]]/line:line-clamp-none text-sm text-slate-600">{item.notes}</p>}
        {shown?.substitution && <p className="text-sm font-semibold text-primary-700">Buying {shown.substitution.product.name} instead · {shown.substitution.quantity} packages</p>}
      </div>
      <div className="max-w-[40%] pt-1 text-right text-sm">
        {shown?.price != null ? <>
          <strong className="block wrap-anywhere text-lg tabular-nums">{money(lineTotal(shown, item.quantity))}</strong>
          {ai && <span className="text-xs text-slate-600">AI estimate</span>}
          {!!shown.quantityPrice?.appliedBundles && <span className="block text-xs text-primary-700">Deal applied</span>}
        </> : <>
          <span className="block text-slate-600">{unavailable ? "Out of stock" : stale ? "Price outdated" : selected && best ? "No store price" : "Price needed"}</span>
          {!item.isPurchased && row.canRepairPrice && <Link className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline" href={`/research?listId=${listId}&repairItem=${item.id}`}>Find price</Link>}
          {!item.isPurchased && !row.canRepairPrice && stale && <Link className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline" href={`/research?listId=${listId}&refreshItem=${item.id}`}>Refresh price</Link>}
          {selected && best && <p className="text-xs">{best.shopName} · {money(lineTotal(best, item.quantity))}</p>}
        </>}
      </div>
    </div>
    <details className="ml-11 text-sm">
      <summary className="min-h-11 cursor-pointer py-3 text-xs font-medium text-primary-700">Details &amp; options</summary>
      {[product.brand, product.variant].filter(Boolean).join(" · ")}
      <ProductBadges accountId={accountId} productId={product.id} name={product.name} />
      {selected ? (
        <div className="mt-4">
          <p className="text-sm font-medium">{selected.name}</p>
          {current?.price != null ? (
            <>
              <p className="text-2xl font-semibold">
                {money(lineTotal(current, row.item.quantity))}{" "}
                <span className="text-xs font-normal">
                  {current.substitution ? `for ${current.substitution.quantity} alternative packages` : "for your quantity"} · {money(current.price)}{" "}
                  single-item price
                </span>
              </p>
              {alternative && !row.prices.some(p => p.substitution) && (
                <p className="mt-2 text-sm">
                  {lineTotal(alternative, row.item.quantity) <
                  lineTotal(current, row.item.quantity)
                    ? `Best price at ${alternative.shopName}: ${money(lineTotal(alternative, row.item.quantity))} for your quantity. Save ${money(lineTotal(current, row.item.quantity) - lineTotal(alternative, row.item.quantity))} on your quantity.`
                    : lineTotal(
                          alternative,
                          row.item.quantity,
                        ) ===
                        lineTotal(current, row.item.quantity)
                      ? `Same price at ${alternative.shopName}.`
                      : `${alternative.shopName}: ${money(lineTotal(alternative, row.item.quantity))} for your quantity. Save ${money(lineTotal(alternative, row.item.quantity) - lineTotal(current, row.item.quantity))} at ${selected.name}.`}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-lg font-semibold">
                {(row.brandAlternatives ?? []).some(a => a.offer.shopId === selected.id && a.offer.status === "Fresh") && !current?.substitution
                  ? `Alternative available at ${selected.name} — choose below`
                  : !current
                  ? `Price unavailable at ${selected.name}`
                  : current.status === "Out of stock"
                    ? `Out of stock at ${selected.name}`
                    : `Price unavailable at ${selected.name}`}
              </p>
              {!current && (
                <p className="mt-1 text-xs">
                  No saved exact match at this retailer.
                </p>
              )}
              {alternative && !row.prices.some(p => p.substitution) && (
                <p className="mt-2 text-sm">
                  Available price at {alternative.shopName}:{" "}
                  {money(alternative.price!)} each ·{" "}
                  {money(
                    lineTotal(alternative, row.item.quantity),
                  )}{" "}
                  for your quantity
                </p>
              )}
            </>
          )}
        </div>
      ) : best ? (
        <div className="mt-4">
          <p className="text-sm">
            {second &&
            lineTotal(second, row.item.quantity) ===
              lineTotal(best, row.item.quantity)
              ? `Equal best: ${prices
                  .filter(
                    (p) =>
                      lineTotal(p, row.item.quantity) ===
                      lineTotal(best, row.item.quantity),
                  )
                  .map((p) => p.shopName)
                  .join(" & ")}`
              : `${row.prices.some(p => p.substitution) ? "Lowest selected option" : "Best price"}: ${best.shopName}`}
          </p>
          <p className="text-2xl font-semibold">
            {money(lineTotal(best, row.item.quantity))}{" "}
            <span className="text-xs font-normal">
              {best.substitution ? `for ${best.substitution.quantity} alternative packages` : "for your quantity"} · {money(best.price!)}{" "}
              single-item price
            </span>
          </p>
          {second && !row.prices.some(p => p.substitution) && (
            <p className="mt-2 text-sm">
              Second price: {second.shopName}{" "}
              {money(lineTotal(second, row.item.quantity))} ·
              Save{" "}
              {money(
                lineTotal(second, row.item.quantity) -
                  lineTotal(best, row.item.quantity),
              )}{" "}
              on your quantity
            </p>
          )}
        </div>
      ) : (
        <p className="mt-4 text-sm">
          No fresh comparable price available.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-current/10 pt-3 text-xs">
        {row.prices.map((p) => (
          <p key={p.shopId}>
            {p.shopName}{p.substitution ? ` — ${p.substitution.product.name} (${p.substitution.quantity} packages)` : ""}:{" "}
            {p.price === null
              ? p.status
              : `${money(p.price)} single-item price`}
            {p.multibuy && (
              <span className="mt-1 block font-semibold">
                Buy {p.multibuy.quantity} for{" "}
                {money(p.multibuy.total)}.
                {p.quantityPrice?.quantity ===
                  (p.substitution?.quantity ?? row.item.quantity) &&
                p.quantityPrice.appliedBundles > 0
                  ? ` Deal applied ${p.quantityPrice.appliedBundles} time(s): ${money(p.quantityPrice.total)} total; save ${money(p.quantityPrice.savings)} (normally ${money(p.quantityPrice.ordinaryTotal)}).${p.quantityPrice.remainingQuantity ? ` ${p.quantityPrice.remainingQuantity} remaining at the single-item price.` : ""}`
                  : " Single-item price used; quantity does not qualify."}
              </span>
            )}
            {p.previousPrice != null && (
              <span className="block">
                Previous observed price:{" "}
                {money(p.previousPrice)} · {p.status}
              </span>
            )}
            <span className="block opacity-70">
              {p.observation?.sourceType === "AiResearch" ? `AI report timestamp: ${p.checkedDate ? new Date(p.checkedDate).toLocaleString("en-AU") : "Unknown"}` : priceAge(
                p.checkedDate,
                p.status === "Fresh" && p.price !== null,
                now,
              )}
            </span>
            <PriceObservationContextPanel
              observation={p.observation}
              hasPrice={
                p.price !== null ||
                p.previousPrice != null ||
                p.checkedDate !== null
              }
              shopName={p.shopName}
            />
          </p>
        ))}
      </div>
      {!row.item.isPurchased && !row.item.isHidden && (
        <>
          <PackDiscoveryControls
            accountId={accountId}
            listId={listId}
            itemId={row.item.id}
            disabled={disabled}
            onDiscovered={reload}
          />
          <BrandDiscoveryControls
            accountId={accountId}
            listId={listId}
            itemId={row.item.id}
            disabled={disabled}
            onDiscovered={reload}
          />
        </>
      )}
      <PackAlternatives alternatives={row.packAlternatives} />
      <BrandAlternatives alternatives={row.brandAlternatives} choices={row.substitutions} item={row.item} accountId={accountId} selectedShopId={selected?.id} disabled={disabled} onChanged={reload} />
    </details>
  </article>;
}
