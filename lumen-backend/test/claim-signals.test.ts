import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attentionLevel,
  detectWarningSignals,
  extractClaimLinks,
  heuristicSearchQuery,
  minimizeClaimText,
  termOverlap,
} from "../src/domain/claim-signals";
import { normalizeRating, parseFactCheckResponse } from "../src/service/fact-check.service";

test("minimization removes mentions, e-mails, phone numbers, and document numbers", () => {
  const minimized = minimizeClaimText(
    "@perfil.ficticio disse: liga (11) 91234-5678 ou escreve para pessoa@example.invalid, CPF 123.456.789-09",
  );
  assert.doesNotMatch(minimized, /perfil\.ficticio|91234|example\.invalid|123\.456/);
  assert.match(minimized, /\[perfil\]/);
  assert.match(minimized, /\[telefone\]/);
  assert.match(minimized, /\[e-mail\]/);
  assert.match(minimized, /\[documento\]/);
});

test("minimization keeps ordinary numbers and years readable", () => {
  assert.equal(minimizeClaimText("Em 2024 foram 1500 casos"), "Em 2024 foram 1500 casos");
});

test("cited links become classified hostnames and are never fetched", () => {
  const links = extractClaimLinks("Veja https://www.infowars.com/post/1?x=y e bbc.com/news e também instagram.com/p/abc");
  assert.deepEqual(links.map((link) => link.hostname), ["infowars.com", "bbc.com", "instagram.com"]);
  assert.equal(links[0].category, "D");
  assert.equal(links[1].category, "A");
  assert.equal(links[2].socialPlatform, true);
});

test("private hosts in pasted text are ignored", () => {
  assert.deepEqual(extractClaimLinks("http://127.0.0.1/admin http://localhost/test"), []);
});

test("misinformation patterns produce explainable warning signals", () => {
  const text = "URGENTE!!! A mídia esconde: um médico amigo confirmou que chá de boldo é cura definitiva. "
    + "Compartilhe com todos os seus grupos antes que apaguem!";
  const ids = detectWarningSignals(text, []).map((signal) => signal.id);
  for (const expected of ["urgent-sharing", "suppression-narrative", "absolute-claim", "anonymous-authority", "shouting", "no-source"]) {
    assert.ok(ids.includes(expected as never), `missing ${expected}`);
  }
  assert.equal(attentionLevel(detectWarningSignals(text, []), []), "high");
});

test("a sourced neutral text does not trigger signals", () => {
  const text = "Segundo o IBGE, a taxa de desemprego ficou em 7,8% no trimestre, de acordo com a pesquisa publicada nesta sexta.";
  assert.deepEqual(detectWarningSignals(text, []), []);
  assert.equal(attentionLevel([], []), "low");
});

test("risky cited sources raise the attention level", () => {
  const links = extractClaimLinks("fonte: naturalnews.com/artigo");
  assert.equal(attentionLevel([], links), "medium");
});

test("fact-check ratings map to a small explainable set", () => {
  assert.equal(normalizeRating("Falso"), "false");
  assert.equal(normalizeRating("Não é verdade"), "false");
  assert.equal(normalizeRating("Enganoso"), "misleading");
  assert.equal(normalizeRating("Parcialmente falso"), "misleading");
  assert.equal(normalizeRating("Verdadeiro"), "true");
  assert.equal(normalizeRating("Em análise"), "other");
});

test("fact-check parsing keeps only relevant HTTPS reviews", () => {
  const submitted = "Vacina da gripe causa alteração no DNA, diz post";
  const matches = parseFactCheckResponse({
    claims: [
      {
        text: "Vacina da gripe altera o DNA de quem toma",
        claimReview: [
          { publisher: { name: "Agência Fictícia", site: "checagem.example" }, url: "https://checagem.example/vacina", textualRating: "Falso", reviewDate: "2026-01-10T00:00:00Z" },
          { publisher: { name: "Sem HTTPS" }, url: "http://checagem.example/inseguro", textualRating: "Falso" },
        ],
      },
      { text: "Preço da gasolina sobe em novembro", claimReview: [{ publisher: { name: "Outra" }, url: "https://outra.example/x", textualRating: "Verdadeiro" }] },
    ],
  }, submitted);

  assert.equal(matches.length, 1);
  assert.equal(matches[0].publisher, "Agência Fictícia");
  assert.equal(matches[0].rating, "false");
  assert.ok(matches[0].relevance >= 0.25);
});

test("term overlap and heuristic query ignore stopwords and placeholders", () => {
  assert.equal(termOverlap("a vacina altera dna", "vacina altera o DNA"), 1);
  assert.equal(heuristicSearchQuery("[perfil] Vacina da gripe altera o DNA de quem toma."), "vacina gripe altera dna quem toma");
});
