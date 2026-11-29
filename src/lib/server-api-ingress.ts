import "server-only";
import { isIP } from "node:net";
import { timingSafeEqual } from "node:crypto";

export function serverApiIngress(outgoing: Headers, incoming?: Headers): string | undefined {
  const secret = process.env.MYSHOPPINGLIST_INGRESS_SECRET;
  if (!secret) {
    if (process.env.MYSHOPPINGLIST_INTERNAL_API_URL === "http://127.0.0.1:5001")
      throw new Error("Production internal ingress is not configured.");
    return undefined;
  }
  const origin = new URL(process.env.MYSHOPPINGLIST_API_URL ?? "");
  if (!/^[a-f0-9]{64}$/.test(secret) || origin.protocol !== "https:" || origin.pathname !== "/"
      || origin.username || origin.password || origin.search || origin.hash || origin.port)
    throw new Error("Invalid production ingress configuration.");
  let address = "127.0.0.1"; // Server-rendered checks have no anonymous login rate partition.
  if (incoming) {
    const supplied = incoming.get("X-MyShoppingList-Ingress") ?? "";
    if (Buffer.byteLength(supplied) !== Buffer.byteLength(secret)
        || !timingSafeEqual(Buffer.from(supplied), Buffer.from(secret)))
      throw new Error("Untrusted website ingress.");
    address = incoming.get("X-Forwarded-For") ?? "";
    if (!isIP(address)) throw new Error("Invalid client address.");
  }
  outgoing.set("X-MyShoppingList-Ingress", secret);
  outgoing.set("X-Forwarded-Proto", "https");
  outgoing.set("X-Forwarded-Host", origin.host);
  outgoing.set("X-Forwarded-For", address);
  return origin.origin;
}
