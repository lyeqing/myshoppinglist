import type { Metadata } from "next";
import ResearchWorkspace from "@/components/research-workspace";

export const metadata: Metadata = {
  title: "Research products",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({ searchParams }: {
  searchParams: Promise<{ listId?: string | string[] }>;
}) {
  const { listId } = await searchParams;
  const target = Array.isArray(listId) ? "invalid" : listId;
  return <ResearchWorkspace key={target === undefined ? "current" : `list:${target}`} requestedListId={target} />;
}
