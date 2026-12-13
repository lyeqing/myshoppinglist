import Link from "next/link";
import PublicPage from "@/components/public-page";
import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata(
  "Terms of Service · MyShoppingList",
  "Terms for using MyShoppingList, including accounts, connected AI apps, price research and your consumer rights.",
  "/terms",
);

export default function Page() {
  return <PublicPage title="Terms of Service" intro="These terms explain how you may use MyShoppingList and what to expect from the service.">
    <p className="text-sm text-slate-600">Last updated: <time dateTime="2026-12-13">13 December 2026</time></p>
    <section>
      <h2 className="text-2xl font-semibold">Who operates MyShoppingList</h2>
      <p className="mt-3">MyShoppingList is currently operated by Louis Liu as an individual. For questions about these terms or the service, email <a href="mailto:support@myshoppinglist.win" className="underline break-all">support@myshoppinglist.win</a>. These terms apply to the website and its connected shopping-list services.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Your account and shopping data</h2>
      <p className="mt-3">Keep your sign-in methods secure and use only accounts and data you are authorised to access. Contact support if you suspect unauthorised access. You retain your rights in the lists, notes and other content you provide. You permit us to store and process that content to operate the features you use, as described in our <Link href="/privacy" className="underline">Privacy Policy</Link>. Lists are private to your account, subject to the access you authorise and necessary service administration.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Connected AI apps and your choices</h2>
      <p className="mt-3">Connecting an AI app is optional. Review the permissions you grant: read access allows the app to retrieve permitted account data, while write access can allow it to save research or change your lists. Check the account, target list, products and quantities before authorising changes. You can review and revoke connections in Settings. Revoking a connection stops future authorised access through that grant; it does not recall data already received by the app or undo saved changes.</p>
      <p className="mt-3">AI providers operate their own services under their own terms and privacy policies. Their access, research features and charges depend on your provider and plan. MyShoppingList does not control their responses or guarantee that an AI request will complete correctly.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Prices, products and retailer sources</h2>
      <p className="mt-3">MyShoppingList helps organise shopping and compare available information; it does not sell the groceries shown. Retailer names and source links identify where information was found and do not imply retailer endorsement or affiliation.</p>
      <p className="mt-3">Prices, stock, offers and package sizes can change and may differ by store, location or online channel. A source link or recent report is not a guarantee of the price you will pay. Saved AI prices are included in shopping calculations, with one chosen store option per product group. Missing prices remain unknown, and an incomplete basket cannot establish the cheapest complete shop. Different brands and sizes may be alternatives rather than identical products. Check the retailer’s current price, availability, ingredients and suitability before buying.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Acceptable use</h2>
      <p className="mt-3">Use the service lawfully. Do not access another person’s account without permission, bypass access controls, interfere with the service, upload malicious material or submit content you have no right to use. Do not use the service for bulk catalogue scraping or to bypass retailer restrictions. Submit research and product information honestly, keeping sources and uncertainty clear.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Availability, features and charges</h2>
      <p className="mt-3">Features and account limits are described on the <Link href="/pricing" className="underline">Plans page</Link>. Maintenance, faults and third-party restrictions may interrupt access or research. We will take reasonable care in operating the service and addressing reported faults. No purchase is made merely by connecting an AI app or receiving a paid-status label. Any future paid offer will disclose its price, billing and cancellation terms before you choose to purchase it.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Stopping use and account restrictions</h2>
      <p className="mt-3">You may stop using the service and revoke AI access at any time. Contact support to request an account export or deletion; ownership and applicable retention requirements are checked before completion. We may restrict access where reasonably necessary to address security threats, unlawful activity or a material breach of these terms. Where practical and lawful, we will explain the reason and give you an opportunity to resolve the issue. Contact support if you believe a restriction is mistaken.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Your consumer rights</h2>
      <p className="mt-3">Nothing in these terms excludes, restricts or modifies rights or remedies that cannot lawfully be excluded, including applicable rights under the Australian Consumer Law. The price and availability limitations above do not remove those rights. If something goes wrong, contact support so we can investigate and provide any remedy required by law.</p>
    </section>
    <section>
      <h2 className="text-2xl font-semibold">Changes and contact</h2>
      <p className="mt-3">We will keep the date on this page current when these terms change. For material changes affecting existing accounts, we will provide reasonable notice through the service or an available account contact method before the change takes effect, except where an urgent legal or security requirement prevents advance notice. Changes will not retrospectively remove accrued rights. For questions, complaints or help, use <Link href="/support" className="underline">Support</Link> or email <a href="mailto:support@myshoppinglist.win" className="underline break-all">support@myshoppinglist.win</a>.</p>
    </section>
  </PublicPage>;
}
