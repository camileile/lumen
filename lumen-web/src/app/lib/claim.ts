import { apiJson } from "./api";

export const CLAIM_MIN_LENGTH = 20;
export const CLAIM_MAX_LENGTH = 2000;

export type FactCheckRating = "false" | "misleading" | "true" | "other";
export type ClaimVerdictKind =
  | "fact-checked-false"
  | "fact-checked-misleading"
  | "fact-checked-true"
  | "fact-checked-other"
  | "no-fact-check"
  | "fact-check-unavailable";

export type ClaimCheckResult = {
  claim: { text: string | null; searchQuery: string; extractedBy: "ai" | "heuristic" };
  processedText: string;
  factChecks: {
    status: "matched" | "none" | "unavailable";
    matches: Array<{
      publisher: string;
      publisherSite: string | null;
      url: string;
      title: string | null;
      reviewedClaim: string;
      claimant: string | null;
      textualRating: string;
      rating: FactCheckRating;
      reviewDate: string | null;
      relevance: number;
    }>;
  };
  links: Array<{ hostname: string; category: "A" | "B" | "C" | "D"; knownSource: boolean; socialPlatform: boolean }>;
  signals: Array<{ id: string; label: string; description: string }>;
  attention: "low" | "medium" | "high";
  verdict: { kind: ClaimVerdictKind; headline: string; detail: string };
  methodology: { version: string; persisted: boolean; basis: string; notice: string };
};

export const RATING_LABEL: Record<FactCheckRating, string> = {
  false: "Falso",
  misleading: "Enganoso / sem contexto",
  true: "Verdadeiro",
  other: "Outra classificação",
};

export const ATTENTION_LABEL: Record<ClaimCheckResult["attention"], string> = {
  low: "Poucos sinais de alerta",
  medium: "Alguns sinais de alerta",
  high: "Muitos sinais de alerta",
};

/** Returns a clickable URL only for plain HTTPS links. */
export function safeHttpsUrl(value: string): string | null {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function checkClaim(token: string, text: string): Promise<ClaimCheckResult> {
  return apiJson<ClaimCheckResult>("/analyze/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ text: text.trim() }),
  });
}
