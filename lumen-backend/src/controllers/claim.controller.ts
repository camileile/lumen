import type { Response } from "express";
import type { AuthedRequest } from "../middleware/auth.middleware";
import { openrouterExtractClaim } from "../ai/openrouter";
import {
  attentionLevel,
  CLAIM_METHOD_VERSION,
  detectWarningSignals,
  extractClaimLinks,
  heuristicSearchQuery,
  minimizeClaimText,
  MIN_CLAIM_TEXT_LENGTH,
  stripLinks,
  type AttentionLevel,
  type ClaimLink,
  type WarningSignal,
} from "../domain/claim-signals";
import { searchFactChecks, type FactCheckSearch } from "../service/fact-check.service";
import { AppError } from "../security/app-error";

export type ClaimVerdictKind =
  | "fact-checked-false"
  | "fact-checked-misleading"
  | "fact-checked-true"
  | "fact-checked-other"
  | "no-fact-check"
  | "fact-check-unavailable";

const NOT_A_VERDICT =
  "O Lumen não decide se o conteúdo é verdadeiro: ele mostra checagens publicadas por agências e sinais para você avaliar.";

function buildVerdict(
  factChecks: FactCheckSearch,
  signals: WarningSignal[],
  attention: AttentionLevel,
  links: ClaimLink[],
): { kind: ClaimVerdictKind; headline: string; detail: string } {
  const riskyLinks = links.filter((link) => link.category === "D");
  const linkNote = riskyLinks.length > 0
    ? ` O post cita ${riskyLinks.map((link) => link.hostname).join(", ")}, fonte associada a risco na lista do Lumen.`
    : "";

  if (factChecks.status === "matched") {
    const top = factChecks.matches[0];
    const byRating = (rating: string) => factChecks.matches.find((match) => match.rating === rating);
    const decisive = byRating("false") ?? byRating("misleading") ?? top;
    const publisher = decisive.publisher;
    if (decisive.rating === "false") {
      return {
        kind: "fact-checked-false",
        headline: `Já checado: classificado como "${decisive.textualRating}" por ${publisher}`,
        detail: `Uma checagem publicada trata de uma afirmação parecida. Leia a checagem antes de compartilhar.${linkNote}`,
      };
    }
    if (decisive.rating === "misleading") {
      return {
        kind: "fact-checked-misleading",
        headline: `Já checado: classificado como "${decisive.textualRating}" por ${publisher}`,
        detail: `A afirmação pode ter parte de verdade, mas foi considerada enganosa ou sem contexto.${linkNote}`,
      };
    }
    if (decisive.rating === "true") {
      return {
        kind: "fact-checked-true",
        headline: `Checagem encontrada: "${decisive.textualRating}" segundo ${publisher}`,
        detail: `Confira se a checagem trata exatamente do mesmo fato e da mesma data do post.${linkNote}`,
      };
    }
    return {
      kind: "fact-checked-other",
      headline: `Checagem relacionada encontrada em ${publisher}`,
      detail: `A classificação publicada foi "${decisive.textualRating}". Leia a checagem para entender o contexto.${linkNote}`,
    };
  }

  const signalNote = signals.length === 0
    ? "Nenhum sinal de alerta textual foi detectado."
    : attention === "high"
      ? `O texto tem ${signals.length} sinais de alerta. Desconfie antes de compartilhar.`
      : `O texto tem ${signals.length} ${signals.length === 1 ? "sinal" : "sinais"} de alerta.`;

  if (factChecks.status === "unavailable") {
    return {
      kind: "fact-check-unavailable",
      headline: "Busca em agências de checagem indisponível agora",
      detail: `${signalNote}${linkNote} ${NOT_A_VERDICT}`,
    };
  }

  return {
    kind: "no-fact-check",
    headline: "Nenhuma checagem publicada encontrada",
    detail: `Isso não confirma nem desmente o conteúdo. ${signalNote}${linkNote}`,
  };
}

export async function claimCheckController(req: AuthedRequest, res: Response) {
  if (!req.userId) throw new AppError(401, "AUTHENTICATION_REQUIRED", "Não autenticado");
  const { text: rawText } = req.body as { text: string };

  const text = minimizeClaimText(rawText);
  if (stripLinks(text).length < MIN_CLAIM_TEXT_LENGTH) {
    throw new AppError(400, "CLAIM_TOO_SHORT", "Selecione um trecho maior do post para verificar");
  }

  const links = extractClaimLinks(text);
  const signals = detectWarningSignals(text, links);
  const attention = attentionLevel(signals, links);
  const textForProviders = stripLinks(text);

  let claim: string | null = null;
  let searchQuery = heuristicSearchQuery(textForProviders);
  let extractedBy: "ai" | "heuristic" = "heuristic";
  try {
    const extraction = await openrouterExtractClaim({ text: textForProviders });
    claim = extraction.claim;
    searchQuery = extraction.searchQuery;
    extractedBy = "ai";
  } catch {
    // The deterministic query keeps the fact-check search useful without the AI provider.
  }

  const factChecks = await searchFactChecks(searchQuery, `${textForProviders}\n${claim ?? ""}`);
  const verdict = buildVerdict(factChecks, signals, attention, links);

  // Claim checks are intentionally not persisted: the post text, query, and result stay out of the
  // database and do not affect the rolling-weight-v1 source score.
  return res.json({
    claim: { text: claim, searchQuery, extractedBy },
    processedText: text,
    factChecks,
    links,
    signals,
    attention,
    verdict,
    methodology: {
      version: CLAIM_METHOD_VERSION,
      persisted: false,
      basis: "published-fact-checks-and-text-signals",
      notice: NOT_A_VERDICT,
    },
  });
}
