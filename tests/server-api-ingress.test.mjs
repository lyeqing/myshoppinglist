import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const source = await readFile(new URL("../src/lib/server-api-ingress.ts", import.meta.url), "utf8");
assert.match(source, /import "server-only"/);
const script = ts.transpileModule(source.replace('import "server-only";', ""), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { serverApiIngress } = await import(`data:text/javascript;base64,${Buffer.from(script).toString("base64")}`);

test("production ingress authenticates Nginx, forwards one IP and fixes the API origin", () => {
  const before = { ...process.env };
  try {
    process.env.MYSHOPPINGLIST_INGRESS_SECRET = "a".repeat(64);
    process.env.MYSHOPPINGLIST_API_URL = "https://api.myshoppinglist.win";
    const incoming = new Headers({ "X-MyShoppingList-Ingress": "a".repeat(64), "X-Forwarded-For": "203.0.113.42", "X-Forwarded-Host": "evil.test" });
    const outgoing = new Headers();
    assert.equal(serverApiIngress(outgoing, incoming), "https://api.myshoppinglist.win");
    assert.equal(outgoing.get("X-Forwarded-Host"), "api.myshoppinglist.win");
    assert.equal(outgoing.get("X-Forwarded-For"), "203.0.113.42");
    assert.equal(outgoing.get("X-Forwarded-Proto"), "https");
    for (const ip of ["203.0.113.42, 127.0.0.1", "invalid", ""]) {
      incoming.set("X-Forwarded-For", ip);
      assert.throws(() => serverApiIngress(new Headers(), incoming));
    }
    incoming.set("X-Forwarded-For", "::1");
    incoming.delete("X-MyShoppingList-Ingress");
    assert.throws(() => serverApiIngress(new Headers(), incoming));
    incoming.set("X-MyShoppingList-Ingress", "b".repeat(64));
    assert.throws(() => serverApiIngress(new Headers(), incoming));
    assert.equal(serverApiIngress(new Headers()), "https://api.myshoppinglist.win");
    process.env.MYSHOPPINGLIST_API_URL = "http://api.myshoppinglist.win";
    assert.throws(() => serverApiIngress(new Headers()));
  } finally { process.env = before; }
});

test("production loopback endpoint fails closed when ingress secret is missing", () => {
  const before = { ...process.env };
  try {
    delete process.env.MYSHOPPINGLIST_INGRESS_SECRET;
    process.env.MYSHOPPINGLIST_INTERNAL_API_URL = "http://127.0.0.1:5001";
    assert.throws(() => serverApiIngress(new Headers()));
    process.env.MYSHOPPINGLIST_INTERNAL_API_URL = "http://127.0.0.1:5392";
    assert.equal(serverApiIngress(new Headers()), undefined);
  } finally { process.env = before; }
});
