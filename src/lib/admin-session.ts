import "server-only";
import { cookies } from "next/headers";
import { serverApiOrigin } from "./server-api-origin";
import { serverApiIngress } from "./server-api-ingress";
export async function hasAdministratorSession(): Promise<boolean> {
  const session = (await cookies()).get("myshoppinglist_session")?.value;
  if (!session || !/^[a-f0-9]{64}$/.test(session)) return false;
  try {
    const upstream = serverApiOrigin();
    const headers = new Headers({ Cookie: `myshoppinglist_session=${session}` });
    serverApiIngress(headers);
    const response = await fetch(new URL("/api/admin/session", upstream), { headers,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
    return response.ok;
  } catch { return false; }
}
