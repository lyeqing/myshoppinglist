import { api } from "./api-client";

export type VerificationItem = { id: number; updatedDate: string; product: { id: number; name: string }; isPurchased: boolean; isHidden: boolean };
export type WebsiteVerification = {
  id: string; status: string; message: string; url: string; createdAt: string; checkedAt: string | null;
  product: { name: string; brand: string | null; packQuantity: number | null; packSize: number | null; packUnit: string | null } | null;
  price: number | null; currency: string; priceScope: string; conditions: string | null; includedInComparison: boolean; replayed: boolean;
};
export type WebsiteVerificationRequest = { requestId: string; listId: number; itemId: number; expectedUpdatedDate: string; url?: string; candidateId?: string };
const recoveryPrefix = "myshoppinglist-price-check:";
export const recoveryKey = (account: number, list: number, candidate?: string) => `${recoveryPrefix}${account}:${list}:${candidate ?? "direct"}`;
export function rememberCheck(key: string, request: WebsiteVerificationRequest | null) {
  try { if (request) sessionStorage.setItem(key, JSON.stringify(request)); else sessionStorage.removeItem(key); } catch { /* In-memory retry remains available when browser storage is disabled. */ }
}
export function clearCheckRecovery() {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(recoveryPrefix)) sessionStorage.removeItem(key); } catch { /* No stored recovery information is available. */ }
}
export function recoverCheck(key: string, account: number, list: number, candidate?: string): WebsiteVerificationRequest | null {
  try {
    for (const stored of Object.keys(sessionStorage)) if (stored.startsWith(recoveryPrefix) && !stored.startsWith(`${recoveryPrefix}${account}:`)) sessionStorage.removeItem(stored);
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (value && /^[a-f0-9-]{36}$/i.test(value.requestId) && value.listId === list && Number.isSafeInteger(value.itemId) && value.itemId > 0
      && typeof value.expectedUpdatedDate === "string" && Number.isFinite(Date.parse(value.expectedUpdatedDate))
      && value.candidateId === candidate && (candidate || typeof value.url === "string" && value.url.length <= 2048)) return value;
  } catch { /* Ignore unusable recovery information; server receipts remain authoritative. */ }
  rememberCheck(key, null); return null;
}
export const checkWebsitePrice = (request: WebsiteVerificationRequest, account: number, signal: AbortSignal) =>
  api<WebsiteVerification>("/website-price-verifications", { method: "POST", headers: { "X-MyShoppingList-Account": String(account) }, body: JSON.stringify(request), signal });

export async function verificationItems(listId: number, account: number, signal: AbortSignal) {
  const items: VerificationItem[] = [];
  let before: number | null = null;
  do {
    const page: { items: VerificationItem[]; nextBeforeId: number | null } = await api(`/shopping-lists/${listId}/items?pageSize=50${before ? `&beforeId=${before}` : ""}`, {
      headers: { "X-MyShoppingList-Account": String(account) }, signal,
    });
    items.push(...page.items.filter(i => !i.isPurchased && !i.isHidden));
    before = page.nextBeforeId;
  } while (before && !signal.aborted);
  return items;
}
