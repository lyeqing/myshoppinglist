"use client";

import Link from "next/link";

type Props = {
  accountId?: number;
  listId: number;
  itemId?: number;
  disabled?: boolean;
  onDiscovered: () => Promise<unknown>;
};
export default function PackDiscoveryControls({ accountId, itemId }: Props) {
  if (!accountId || itemId) return null;
  return (
    <p className="mb-4 rounded-xl bg-primary-50 p-4 text-sm text-slate-700">
      Explore products, sizes or brands with{" "}
      <Link href="/research" className="font-semibold text-primary-700 underline">AI research</Link>.
      {" "}Review suggestions before adding a product. Saved AI prices count toward totals when you choose a store option for the group.
    </p>
  );
}
