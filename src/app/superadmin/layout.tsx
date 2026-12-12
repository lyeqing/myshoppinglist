import type { Metadata } from "next";
import Link from "next/link";
import { administratorSessionStatus } from "@/lib/admin-session";
export const metadata: Metadata = { title: "Operations · MyShoppingList", robots: { index: false, follow: false }, referrer: "no-referrer" };
import AdminAccess from "@/components/admin-access";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const status = await administratorSessionStatus();
  if (status !== "authorized") return <AdminAccess status={status} />;
  return <div className="min-h-screen bg-slate-50"><nav aria-label="Administration" className="flex flex-wrap gap-5 border-b bg-white px-6 py-4"><Link href="/superadmin">Overview</Link><Link href="/superadmin/marketing">Marketing</Link><Link href="/superadmin/billing">Test billing</Link><Link href="/superadmin/feedback">Feedback</Link><Link href="/admin">Accounts</Link><Link href="/admin/health">Retailer health</Link><Link href="/">My lists</Link></nav>{children}</div>;
}
