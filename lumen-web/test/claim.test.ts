import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { checkClaim, safeHttpsUrl } from "../src/app/lib/claim";

const nativeFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = nativeFetch;
  delete process.env.NEXT_PUBLIC_API_URL;
});

test("checkClaim sends only the post text with the bearer token", async () => {
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.invalid";
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify({ verdict: { kind: "no-fact-check" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  await checkClaim("synthetic-token", "  Texto de um post fictício para verificar  ");

  assert.equal(requestUrl, "https://api.example.invalid/analyze/claim");
  assert.equal(requestInit?.method, "POST");
  assert.deepEqual(JSON.parse(String(requestInit?.body)), { text: "Texto de um post fictício para verificar" });
  assert.equal((requestInit?.headers as Record<string, string>).Authorization, "Bearer synthetic-token");
});

test("only HTTPS fact-check links are rendered as clickable", () => {
  assert.equal(safeHttpsUrl("https://checagem.example/a"), "https://checagem.example/a");
  assert.equal(safeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpsUrl("http://checagem.example/a"), null);
});
