import Link from "next/link";
import type { InStoreDetail, PlanningItem } from "@/lib/api-types";
import ShoppingListProductGroups from "./shopping-list-product-group";

export default function PendingChoices({ detail, disabled, choose }: {
  detail: InStoreDetail;
  disabled: boolean;
  choose: (row: PlanningItem, shopId: number) => Promise<void>;
}) {
  const count = detail.pendingGroupChoiceCount;
  if (!count) return null;
  const manage = <Link href={`/?listId=${detail.id}`} className="inline-block py-3 font-semibold underline">Choose your store options</Link>;
  if (!detail.pendingOptions?.length) return <p className="mb-3 text-sm">
    {count} product {count === 1 ? "group needs" : "groups need"} a store choice before shopping. {manage}
  </p>;
  return <details className="mb-3 rounded-xl border border-amber-200 bg-amber-50 text-sm">
    <summary className="min-h-11 cursor-pointer px-4 py-3 font-semibold text-amber-950">
      {count} {count === 1 ? "item needs" : "items need"} a store choice
    </summary>
    <div className="px-2 pb-2">
      <ShoppingListProductGroups rows={detail.pendingOptions} disabled={disabled} choose={choose}
        renderItem={row => <p className="wrap-anywhere">{row.item.notes}</p>} />
      {manage}
    </div>
  </details>;
}
