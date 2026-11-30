const assert = require("node:assert/strict");
const test = require("node:test");
const {
  createPending,
  isLongEnough,
  minimize,
  platformFromUrl,
  readPending,
  safeHttpsUrl,
} = require("../claim-text.js");

test("selected post text is minimized on-device before it is stored or sent", () => {
  const value = minimize("@perfil.ficticio: me liga (11) 91234-5678, pessoa@example.invalid, CPF 123.456.789-09");
  assert.doesNotMatch(value, /perfil\.ficticio|91234|example\.invalid|123\.456/);
  assert.match(value, /\[perfil\].*\[telefone\].*\[e-mail\].*\[documento\]/s);
  assert.equal(minimize("Em 2024 foram 1500 casos"), "Em 2024 foram 1500 casos");
  assert.equal(minimize("a".repeat(2500)).length, 2000);
});

test("short selections are rejected before contacting the backend", () => {
  assert.equal(isLongEnough("curto"), false);
  assert.equal(isLongEnough("Este texto tem mais de vinte caracteres"), true);
});

test("only the page hostname is kept with a pending selection", () => {
  const pending = createPending("Texto do post selecionado pelo usuário", "https://www.instagram.com/p/private-id/?igsh=abc", 1000);
  assert.deepEqual(pending, { text: "Texto do post selecionado pelo usuário", platform: "instagram.com", createdAt: 1000 });
  assert.equal(platformFromUrl("chrome://settings"), "");
});

test("pending selections expire", () => {
  const pending = createPending("Texto do post selecionado pelo usuário", "https://x.com/a", 0);
  assert.ok(readPending(pending, 60_000));
  assert.equal(readPending(pending, 11 * 60_000), null);
  assert.equal(readPending(null, 0), null);
});

test("only HTTPS fact-check links are rendered as clickable", () => {
  assert.equal(safeHttpsUrl("https://checagem.example/a"), "https://checagem.example/a");
  assert.equal(safeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpsUrl("http://checagem.example/a"), null);
});
