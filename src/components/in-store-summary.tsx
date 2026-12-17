import type { InStoreDetail } from "@/lib/api-types";
import { money } from "./shopping-list-cost-summary";

export default function InStoreSummary({ detail, shopId }: { detail: InStoreDetail; shopId: number | null }) {
  const basket = detail.baskets.find(b => b.shopId === shopId);
  const count = shopId == null ? detail.splitPricedCount : basket?.pricedCount ?? 0;
  const total = shopId == null ? detail.splitSubtotal : basket?.subtotal;
  const missing = detail.remainingCount - count;
  const pending = detail.pendingGroupChoiceCount ?? 0;
  return <section aria-label="Shopping summary" aria-live="polite"
    className="sticky bottom-0 z-10 -mx-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-sm lg:top-5 lg:bottom-auto lg:mx-0 lg:rounded-2xl lg:border lg:p-5">
    <div className="flex flex-wrap items-center justify-between gap-1 lg:grid">
      <h2 className="text-sm font-medium text-slate-600">
        {!detail.remainingCount ? pending ? "Waiting for store choices" : "No items remaining"
          : !count ? "No prices available" : missing || pending ? "Estimated subtotal" : "Estimated total"}
      </h2>
      {!!count && total != null && <strong className="text-xl tabular-nums text-primary-800 lg:text-3xl">{money(total)}</strong>}
    </div>
    {!!detail.remainingCount && <p className="text-xs text-slate-600 lg:mt-2 lg:text-sm">
      {basket ? basket.shopName : "All stores"} · {count} of {detail.remainingCount} priced{missing > 0 && ` · ${missing} missing`}
      {!!pending && ` · ${pending} pending`}
    </p>}
  </section>;
}
