"use client";

import type { ReactNode } from "react";
import type { PlanningItem } from "@/lib/api-types";
import { money } from "./shopping-list-cost-summary";

const retailerName = (code: string) => ({ coles: "Coles", woolworths: "Woolworths", aldi: "ALDI" })[code] ?? code;

export default function ShoppingListProductGroups({ rows, renderItem }: {
  rows: PlanningItem[];
  renderItem: (row: PlanningItem) => ReactNode;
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
            <p className="mt-2 text-sm text-slate-600">Choices from the same AI request. Brands and pack sizes may differ. Each saved item keeps its own quantity and notes.</p>
          </header>
          <div className="divide-y divide-slate-200">
            {group.rows.map(row => {
              const report = row.researchReports?.find(report => report.researchJobId === row.researchGroup?.id);
              const verified = row.prices.filter(price => price.includedInTotal && price.price !== null
                && (!report || price.productUrl === report.sourceUrl))
                .sort((a, b) => a.price! - b.price!)[0];
              const stores = [...new Set(row.prices.map(price => price.shopName))].join(" / ");
              return <details key={row.item.id} className="group min-w-0">
                <summary className="flex min-h-16 cursor-pointer list-none items-start gap-3 p-4 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary-600 sm:p-5 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden="true" className="mt-1 shrink-0 transition-transform group-open:rotate-90">▸</span>
                  <span className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_auto]">
                    <span className="min-w-0">
                      <span className="block font-semibold">{report ? retailerName(report.retailer) : stores || "Saved item"} · {report?.locationName ? `Reported location: ${report.locationName}` : "Location unknown"}</span>
                      <span className="mt-1 block wrap-anywhere text-sm text-slate-600">{report?.productName || row.item.product.name}{report?.packLabel ? ` · ${report.packLabel}` : ""}</span>
                      <span className="mt-1 block text-xs text-slate-500">Quantity {row.item.quantity}{row.item.notes ? " · Has a saved note" : ""}</span>
                    </span>
                    <span className="sm:text-right">
                      <span className="block font-bold tabular-nums">{verified ? money(verified.price!) : report?.reportedPrice != null ? money(report.reportedPrice) : "Price unknown"}</span>
                      <span className="mt-1 block text-xs text-slate-600">{verified ? "Saved observed price · per package" : "Unverified AI report · excluded from totals"}</span>
                    </span>
                  </span>
                </summary>
                <div className="border-t border-slate-100 p-3 sm:p-4">{renderItem(row)}</div>
              </details>;
            })}
          </div>
        </section>)}
  </div>;
}
