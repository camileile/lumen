import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import {
  authorization,
  createTestApi,
  registerFixtureUser,
  type TestApi,
} from "./helpers/api-test-harness";

let api: TestApi;

before(async () => {
  api = await createTestApi("claim", { claimLimit: 3 });
});

beforeEach(async () => {
  api.restoreFetch();
  await api.resetDatabase();
});

after(async () => {
  await api.close();
});

const POST_TEXT = "URGENTE!!! @perfil.ficticio avisou: vacina da gripe altera o DNA de quem toma. "
  + "Compartilhe com todos os seus grupos antes que apaguem! Fonte: naturalnews.com/vacina";

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

function openRouterClaim(claim: string, searchQuery: string) {
  return json({ model: "test/provider", choices: [{ message: { content: JSON.stringify({ claim, searchQuery }) } }] });
}

const FACT_CHECK_RESPONSE = {
  claims: [{
    text: "Vacina da gripe altera o DNA",
    claimant: "Publicações em redes sociais",
    claimReview: [{
      publisher: { name: "Agência Fictícia", site: "checagem.example" },
      url: "https://checagem.example/vacina-dna",
      title: "Vacina da gripe não altera DNA",
      textualRating: "Falso",
      reviewDate: "2026-03-01T00:00:00Z",
    }],
  }],
};

async function checkClaim(token: string, body: unknown) {
  return api.request("/analyze/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authorization(token) },
    body: JSON.stringify(body),
  });
}

type ClaimBody = {
  claim: { text: string | null; searchQuery: string; extractedBy: string };
  processedText: string;
  factChecks: { status: string; matches: Array<{ publisher: string; rating: string; url: string }> };
  links: Array<{ hostname: string; category: string }>;
  signals: Array<{ id: string }>;
  attention: string;
  verdict: { kind: string; headline: string };
  methodology: { version: string; persisted: boolean };
};

test("requires authentication before contacting any provider", async () => {
  api.mockProviders({
    openRouter: async () => { throw new Error("must not be called"); },
    factCheck: async () => { throw new Error("must not be called"); },
  });
  const response = await api.request("/analyze/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: POST_TEXT }),
  });
  assert.equal(response.status, 401);
});

test("rejects empty, extra-field, and too-short submissions", async () => {
  const { token } = await registerFixtureUser(api);
  assert.equal((await checkClaim(token, {})).status, 400);
  assert.equal((await checkClaim(token, { text: POST_TEXT, author: "someone" })).status, 400);
  const short = await checkClaim(token, { text: "@alguem olha isso" });
  assert.equal(short.status, 400);
  assert.equal((short.body as { code: string }).code, "CLAIM_TOO_SHORT");
});

test("returns a published fact-check, signals, and cited sources without persisting anything", async () => {
  const { token } = await registerFixtureUser(api);
  let providerBody = "";
  let factCheckUrl = "";
  api.mockProviders({
    openRouter: async (_input, init) => {
      providerBody = String(init?.body ?? "");
      return openRouterClaim("A vacina da gripe altera o DNA de quem toma", "vacina gripe altera DNA");
    },
    factCheck: async (input) => {
      factCheckUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      return json(FACT_CHECK_RESPONSE);
    },
  });

  const response = await checkClaim(token, { text: POST_TEXT });
  const body = response.body as ClaimBody;

  assert.equal(response.status, 200);
  assert.equal(body.verdict.kind, "fact-checked-false");
  assert.match(body.verdict.headline, /Agência Fictícia/);
  assert.equal(body.factChecks.status, "matched");
  assert.equal(body.factChecks.matches[0].url, "https://checagem.example/vacina-dna");
  assert.equal(body.claim.extractedBy, "ai");
  assert.deepEqual(body.links.map((link) => [link.hostname, link.category]), [["naturalnews.com", "D"]]);
  assert.ok(body.signals.some((signal) => signal.id === "urgent-sharing"));
  assert.equal(body.attention, "high");
  assert.equal(body.methodology.persisted, false);

  // Personal identifiers and cited links never reach the providers.
  assert.doesNotMatch(body.processedText, /perfil\.ficticio/);
  assert.doesNotMatch(providerBody, /perfil\.ficticio|naturalnews/);
  assert.match(factCheckUrl, /query=vacina\+gripe\+altera\+DNA/);
  assert.doesNotMatch(factCheckUrl, /perfil|naturalnews|URGENTE/);

  assert.equal(await api.prisma.analysis.count(), 0);
});

test("falls back to a deterministic query when the AI provider is unavailable", async () => {
  const { token } = await registerFixtureUser(api);
  let factCheckUrl = "";
  api.mockProviders({
    factCheck: async (input) => {
      factCheckUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      return json({ claims: [] });
    },
  });

  const response = await checkClaim(token, { text: POST_TEXT });
  const body = response.body as ClaimBody;

  assert.equal(response.status, 200);
  assert.equal(body.claim.extractedBy, "heuristic");
  assert.equal(body.verdict.kind, "no-fact-check");
  assert.match(body.verdict.headline, /Nenhuma checagem/);
  assert.match(factCheckUrl, /vacina/);
});

test("reports an unavailable fact-check search instead of inventing a verdict", async () => {
  const { token } = await registerFixtureUser(api);
  api.mockProviders({});

  const response = await checkClaim(token, { text: POST_TEXT });
  const body = response.body as ClaimBody;

  assert.equal(response.status, 200);
  assert.equal(body.factChecks.status, "unavailable");
  assert.equal(body.verdict.kind, "fact-check-unavailable");
  assert.ok(body.signals.length > 0);
});

test("claim checks are rate limited separately", async () => {
  const { token } = await registerFixtureUser(api, "limit@example.invalid");
  api.mockProviders({ factCheck: async () => json({ claims: [] }) });
  const statuses: number[] = [];
  for (let index = 0; index < 4; index += 1) statuses.push((await checkClaim(token, { text: POST_TEXT })).status);
  assert.ok(statuses.includes(429));
});
