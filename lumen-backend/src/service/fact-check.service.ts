import { AppError } from "../security/app-error";
import { termOverlap } from "../domain/claim-signals";

export type FactCheckRating = "false" | "misleading" | "true" | "other";

export type FactCheckMatch = {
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
};

export type FactCheckSearch =
  | { status: "matched"; matches: FactCheckMatch[] }
  | { status: "none"; matches: [] }
  | { status: "unavailable"; matches: [] };

const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_MATCHES = 3;
const MIN_RELEVANCE = 0.25;

function timeoutMs(): number {
  const configured = Number(process.env.FACT_CHECK_TIMEOUT_MS);
  return Number.isSafeInteger(configured) && configured > 0 ? configured : 8_000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() ? value.replace(/\s+/g, " ").trim().slice(0, max) : null;
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function safeDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/** Maps the free-text rating each fact-checker publishes into a small, explainable set. */
export function normalizeRating(textualRating: string): FactCheckRating {
  const folded = textualRating.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/(enganos|distorcid|exagerad|impreci|fora de contexto|sem contexto|descontextualizad|parcialmente|meia verdade|insustentavel|misleading|missing context|out of context|partly|half|mixed|nao e bem assim|subestimad|contradit)/.test(folded)) {
    return "misleading";
  }
  if (/(falso|falsa|fake|false|boato|mentira|incorreto|pants on fire|montagem|golpe|satira|nao procede|inverdade|nao e verdade)/.test(folded)) {
    return "false";
  }
  if (/(verdadeir|correto|true|procede|confirmad|fato\b|^verdade)/.test(folded)) return "true";
  return "other";
}

async function readLimitedJson(response: Response): Promise<unknown> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_RESPONSE_BYTES) throw new AppError(502, "FACT_CHECK_INVALID_RESPONSE", "Busca de checagens indisponível");
  const reader = response.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new AppError(502, "FACT_CHECK_INVALID_RESPONSE", "Busca de checagens indisponível");
    }
    chunks.push(value);
  }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
}

export function parseFactCheckResponse(data: unknown, submittedText: string): FactCheckMatch[] {
  if (!isRecord(data) || !Array.isArray(data.claims)) return [];
  const matches: FactCheckMatch[] = [];
  const seenUrls = new Set<string>();

  for (const claim of data.claims.slice(0, 20)) {
    if (!isRecord(claim) || !Array.isArray(claim.claimReview)) continue;
    const reviewedClaim = text(claim.text, 400);
    if (!reviewedClaim) continue;
    const relevance = termOverlap(submittedText, reviewedClaim);
    if (relevance < MIN_RELEVANCE) continue;

    for (const review of claim.claimReview.slice(0, 5)) {
      if (!isRecord(review)) continue;
      const url = httpsUrl(review.url);
      const textualRating = text(review.textualRating, 120);
      const publisher = isRecord(review.publisher) ? text(review.publisher.name, 120) ?? text(review.publisher.site, 120) : null;
      if (!url || !textualRating || !publisher || seenUrls.has(url)) continue;
      seenUrls.add(url);
      matches.push({
        publisher,
        publisherSite: isRecord(review.publisher) ? text(review.publisher.site, 120) : null,
        url,
        title: text(review.title, 240),
        reviewedClaim,
        claimant: text(claim.claimant, 120),
        textualRating,
        rating: normalizeRating(textualRating),
        reviewDate: safeDate(review.reviewDate) ?? safeDate(claim.claimDate),
        relevance,
      });
    }
  }

  return matches
    .sort((left, right) => right.relevance - left.relevance || (right.reviewDate ?? "").localeCompare(left.reviewDate ?? ""))
    .slice(0, MAX_MATCHES);
}

/**
 * Searches published ClaimReview fact-checks (Google Fact Check Tools API, which indexes Brazilian
 * agencies such as Lupa, Aos Fatos, Comprova and Estadão Verifica). Only the short search query leaves
 * the server; the full post text, the user, and the page URL are never sent.
 */
export async function searchFactChecks(query: string, submittedText: string): Promise<FactCheckSearch> {
  const apiKey = process.env.GOOGLE_FACT_CHECK_API_KEY;
  const trimmedQuery = query.trim().slice(0, 160);
  if (!apiKey || !trimmedQuery) return { status: "unavailable", matches: [] };

  const baseUrl = process.env.FACT_CHECK_BASE_URL ?? "https://factchecktools.googleapis.com/v1alpha1";
  const params = new URLSearchParams({ query: trimmedQuery, languageCode: "pt", pageSize: "10", key: apiKey });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs());
  try {
    const response = await fetch(`${baseUrl}/claims:search?${params}`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return { status: "unavailable", matches: [] };
    const matches = parseFactCheckResponse(await readLimitedJson(response), submittedText);
    return matches.length > 0 ? { status: "matched", matches } : { status: "none", matches: [] };
  } catch {
    return { status: "unavailable", matches: [] };
  } finally {
    clearTimeout(timer);
  }
}
