import type { Metadata } from "next";
import { administratorSessionStatus } from "@/lib/admin-session";
export const metadata: Metadata = { title: "Administration · MyShoppingList", robots: { index: false, follow: false }, referrer: "no-referrer" };
import AdminAccess from "@/components/admin-access";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const status = await administratorSessionStatus();
  if (status !== "authorized") return <AdminAccess status={status} />;
  return children;
}
