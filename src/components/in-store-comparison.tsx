import type { InStoreDetail } from "@/lib/api-types";
import { money } from "./shopping-list-cost-summary";

export default function InStoreComparison({ detail }: { detail: InStoreDetail }) {
  return <section aria-label="Basket estimates" className="mb-4 text-sm">
    <p className="mb-3 text-slate-600">Ready items only, including quantities. Missing prices are unknown. Store prices can change.</p>
    {detail.baskets.map(b => <div key={b.shopId} className="border-t border-slate-200 py-3">
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>Only {b.shopName}</span>
        <span>{b.pricedCount ? money(b.subtotal) : "No prices available"}</span>
      </div>
      <p className="text-slate-600">{b.pricedCount < detail.remainingCount ? "Incomplete basket" : "Estimate"} — {b.pricedCount} of {detail.remainingCount} items priced</p>
      {!!b.needsChoiceCount && <p>Alternatives to review · {b.needsChoiceCount}</p>}
      {!!b.substitutionCount && <p>Selected alternatives · {b.substitutionCount}</p>}
    </div>)}
    {detail.comparableCount > 0 && <div className="border-t border-slate-200 py-3">
      <p>Across stores, the {detail.comparableCount} items priced at every store come to {money(detail.comparableSplitSubtotal)} at the lowest listed prices.</p>
      {detail.baskets.map(b => <p key={b.shopId}>{b.shopName} only · {money(b.comparableSubtotal)} for those items</p>)}
    </div>}
  </section>;
}
