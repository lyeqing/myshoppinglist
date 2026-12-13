"use client";

import type { ReactNode } from "react";
import type { PlanningItem } from "@/lib/api-types";
import { money } from "./shopping-list-cost-summary";

const retailerName = (code: string) => ({ coles: "Coles", woolworths: "Woolworths", aldi: "ALDI" })[code] ?? code;

export default function ShoppingListProductGroups({ rows, renderItem, choose, disabled }: {
  rows: PlanningItem[];
  renderItem: (row: PlanningItem) => ReactNode;
  choose?: (row: PlanningItem, shopId: number) => Promise<void>;
  disabled?: boolean;
}) {
  const groups = new Map<string, { query: string | null; rows: PlanningItem[] }>();
  for (const row of rows) {
    const key = row.researchGroup ? `research:${row.researchGroup.id}` : `item:${row.item.id}`;
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { query: row.researchGroup?.query ?? null, rows: [row] });
  }
  return <div className="space-y-6">
    {[...groups].map(([key, group]) => group.query === null
      ? <div key={key}>{renderItem(group.rows[0])}</div>
      : <section key={key} aria-label={`Shopping request: ${group.query}`} className="min-w-0 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
          <header className="border-b border-slate-200 bg-slate-50 p-4 sm:p-5">
            <h3 className="whitespace-pre-wrap wrap-anywhere font-semibold text-slate-900">{group.query}</h3>
            <p className="mt-2 text-sm text-slate-600">Choose one store option to buy. Brands and pack sizes may differ. Other options stay available for comparison.</p>
            {!group.rows.some(row => row.researchGroup?.isChosen) && <p className="mt-2 text-sm font-semibold text-amber-800">Choose an option to include this group in your shopping total.</p>}
            {group.rows.find(row => row.researchGroup?.isChosen) && <p className="mt-2 text-xs text-slate-600">Store baskets compare {group.rows.find(row => row.researchGroup?.isChosen)!.item.quantity} packages of each store’s option. Saved option quantities and notes are kept.</p>}
          </header>
          <div className="divide-y divide-slate-200">
            {group.rows.map(row => {
              const chosenPrice = row.researchGroup?.isChosen ? row.prices.find(price => price.shopId === row.item.preferredShopId) : undefined;
              const report = chosenPrice ? row.researchReports?.find(report => report.sourceUrl === chosenPrice.productUrl)
                : row.researchReports?.find(report => report.researchJobId === row.researchGroup?.id) ?? row.researchReports?.[0];
              const verified = chosenPrice ?? row.prices.filter(price => price.includedInTotal && price.price !== null
                && (!report || price.productUrl === report.sourceUrl))
                .sort((a, b) => a.price! - b.price!)[0];
              const stores = [...new Set(row.prices.map(price => price.shopName))].join(" / ");
              return <details key={row.item.id} className="group min-w-0">
                <summary className="flex min-h-16 cursor-pointer list-none items-start gap-3 p-4 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary-600 sm:p-5 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="mt-1 shrink-0 transition-transform group-open:rotate-90">▸</span>
                  <span className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_auto]">
                    <span className="min-w-0">
                      <span className="block font-semibold">{chosenPrice?.shopName ?? (report ? retailerName(report.retailer) : stores || "Saved item")} · {report?.locationName ? `Reported location: ${report.locationName}` : "Location unknown"}</span>
                      <span className="mt-1 block wrap-anywhere text-sm text-slate-600">{report?.productName || row.item.product.name}{report?.packLabel ? ` · ${report.packLabel}` : ""}</span>
                      <span className="mt-1 block text-xs text-slate-500">Quantity {row.item.quantity}{row.item.notes ? " · Has a saved note" : ""}</span>
                    </span>
                    <span className="sm:text-right">
                      <span className="block font-bold tabular-nums">{verified?.price != null ? money(verified.price) : report?.reportedPrice != null ? money(report.reportedPrice) : "Price unknown"}</span>
                      <span className="mt-1 block text-xs text-slate-600">{verified?.observation?.sourceType === "AiResearch" || !verified && report ? "AI-found price · per package" : "Saved price · per package"}</span>
                      {row.researchGroup?.isChosen && <span className="mt-1 block text-sm font-semibold text-primary-700">Chosen to buy</span>}
                    </span>
                  </span>
                </summary>
                <div className="border-t border-slate-100 p-3 sm:p-4">
                  {choose && row.researchGroup?.revision && <div className="mb-3 flex flex-wrap gap-2">
                    {row.prices.map(price => <button key={price.shopId} type="button" disabled={disabled}
                      aria-pressed={!!row.researchGroup?.isChosen && (row.item.preferredShopId === price.shopId || row.prices.length === 1)}
                      onClick={() => void choose(row, price.shopId)}
                      className="min-h-11 rounded-lg border border-primary-700 px-4 py-2 text-sm font-semibold text-primary-700 disabled:opacity-50">
                      {row.researchGroup?.isChosen && (row.item.preferredShopId === price.shopId || row.prices.length === 1) ? `Chosen: ${price.shopName}` : `Buy this option at ${price.shopName}`}
                    </button>)}
                  </div>}
                  {renderItem(row)}
                </div>
              </details>;
            })}
          </div>
        </section>)}
  </div>;
}
