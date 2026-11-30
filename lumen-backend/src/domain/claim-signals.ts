import { classifyHostname, normalizeHostname } from "./source-classifier";
import type { Category } from "./score";
import { isForbiddenHostname } from "../security/ssrf-policy";

export const CLAIM_METHOD_VERSION = "claim-check-v1";
export const MIN_CLAIM_TEXT_LENGTH = 20;
export const MAX_CLAIM_TEXT_LENGTH = 2000;
export const MAX_CLAIM_LINKS = 5;

export type ClaimLink = {
  hostname: string;
  category: Category;
  knownSource: boolean;
  socialPlatform: boolean;
};

export type WarningSignalId =
  | "urgent-sharing"
  | "suppression-narrative"
  | "absolute-claim"
  | "anonymous-authority"
  | "emotional-language"
  | "shouting"
  | "no-source";

export type WarningSignal = {
  id: WarningSignalId;
  label: string;
  description: string;
};

export type AttentionLevel = "low" | "medium" | "high";

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"'()]+/gi;
const BARE_DOMAIN_PATTERN = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|info|br|pt|io|co|news|blog|site|online|xyz|me|tv)(?:\.[a-z]{2})?(?:\/[^\s<>"'()]*)?/gi;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const MENTION_PATTERN = /(^|[^\w@])@[a-z0-9_.]{2,30}/gi;
const CPF_PATTERN = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;
const PHONE_PATTERN = /(?:\+?55[\s-]?)?\(?\b\d{2}\)?[\s-]?9?\s?\d{4}[-\s]?\d{4}\b/g;

const SOCIAL_PLATFORMS = [
  "instagram.com", "facebook.com", "fb.com", "fb.watch", "x.com", "twitter.com", "t.co", "tiktok.com",
  "youtube.com", "youtu.be", "whatsapp.com", "wa.me", "chat.whatsapp.com", "t.me", "telegram.me",
  "kwai.com", "threads.net", "linktr.ee", "bit.ly",
];

function matchesHost(hostname: string, source: string): boolean {
  return hostname === source || hostname.endsWith(`.${source}`);
}

/**
 * Removes personal identifiers before the text leaves the request handler. The same rules run in the
 * extension before sending, and again here so other clients cannot bypass them.
 */
export function minimizeClaimText(input: string): string {
  return input
    .normalize("NFC")
    .replace(EMAIL_PATTERN, "[e-mail]")
    .replace(MENTION_PATTERN, "$1[perfil]")
    .replace(CPF_PATTERN, "[documento]")
    .replace(PHONE_PATTERN, "[telefone]")
    .replace(/[^\P{Cc}\n\t]/gu, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_CLAIM_TEXT_LENGTH);
}

function hostnameFromCandidate(candidate: string): string | null {
  const trimmed = candidate.replace(/[.,;:!?)\]}]+$/, "");
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const hostname = normalizeHostname(parsed.hostname);
    if (!hostname.includes(".") || isForbiddenHostname(hostname)) return null;
    return hostname;
  } catch {
    return null;
  }
}

/** Extracts only the hostnames cited in the text. Links are never fetched. */
export function extractClaimLinks(text: string): ClaimLink[] {
  const hostnames = new Set<string>();
  const candidates = [...(text.match(URL_PATTERN) ?? []), ...(text.replace(URL_PATTERN, " ").match(BARE_DOMAIN_PATTERN) ?? [])];
  for (const candidate of candidates) {
    const hostname = hostnameFromCandidate(candidate);
    if (hostname) hostnames.add(hostname);
    if (hostnames.size >= MAX_CLAIM_LINKS) break;
  }

  return [...hostnames].map((hostname) => {
    const classification = classifyHostname(hostname);
    return {
      hostname,
      category: classification.category,
      knownSource: classification.knownSource,
      socialPlatform: SOCIAL_PLATFORMS.some((platform) => matchesHost(hostname, platform)),
    };
  });
}

/** Text without links, used for signal detection and fact-check queries. */
export function stripLinks(text: string): string {
  return text.replace(URL_PATTERN, " ").replace(BARE_DOMAIN_PATTERN, " ").replace(/[ \t]+/g, " ").trim();
}

function foldAccents(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const SIGNAL_RULES: Array<{ id: WarningSignalId; label: string; description: string; test: (folded: string, raw: string) => boolean }> = [
  {
    id: "urgent-sharing",
    label: "Pede compartilhamento urgente",
    description: "Pedidos para espalhar rápido são comuns em correntes de desinformação.",
    test: (folded) =>
      /(compartilh|repass|espalh|divulg|encaminh|mand[ae] para todos)\w*/.test(folded) &&
      /(urgente|antes que|maximo|todos os (seus )?(grupos|contatos)|nao deixe|o quanto antes|agora mesmo|rapido)/.test(folded),
  },
  {
    id: "suppression-narrative",
    label: "Narrativa de censura ou segredo",
    description: "Alegar que \"estão escondendo\" algo dificulta a verificação e é um apelo frequente em boatos.",
    test: (folded) =>
      /(antes que (apaguem|tirem|deletem|derrubem|censurem)|(a )?(grande )?midia (nao (mostra|fala|divulga)|esconde)|nao querem que (voce|voces|a gente) saiba|ninguem (te )?(conta|fala)|estao escondendo|censurad|a verdade que)/.test(folded),
  },
  {
    id: "absolute-claim",
    label: "Afirmação absoluta ou milagrosa",
    description: "Promessas de cura, certezas de 100% ou \"provas definitivas\" costumam exigir evidência forte.",
    test: (folded) =>
      /(100 ?%|comprovad[oa] cientificamente|cura (definitiva|garantida|o |a |do |da |de )|milagr|prova definitiva|nunca falha|garantid[oa])/.test(folded),
  },
  {
    id: "anonymous-authority",
    label: "Autoridade anônima",
    description: "\"Um médico amigo\" ou \"recebi no grupo\" não permitem identificar quem afirma.",
    test: (folded) =>
      /(um (amigo|conhecido|primo|parente) (que e |meu )?(medico|enfermeir|policial|militar|advogad|cientista)|(medico|enfermeir|policial|militar) (amigo|conhecido)|recebi (isso |essa |esse )?(no|num|em um|de um) grupo|me (mandaram|enviaram|passaram)|fonte confiavel|alguem de dentro)/.test(folded),
  },
  {
    id: "emotional-language",
    label: "Linguagem alarmista",
    description: "Palavras de choque e indignação aumentam o compartilhamento antes da reflexão.",
    test: (folded, raw) => {
      const matches = folded.match(/\b(absurdo|revoltante|chocante|inacreditavel|vergonha|urgente|alerta|bomba|escandalo|terrivel|socorro|cuidado)\b/g) ?? [];
      return matches.length >= 2 || (matches.length >= 1 && /!{2,}/.test(raw));
    },
  },
  {
    id: "shouting",
    label: "Excesso de maiúsculas ou exclamações",
    description: "Texto em caixa alta e muitas exclamações é um padrão comum em conteúdo sensacionalista.",
    test: (_folded, raw) => {
      const letters = raw.match(/\p{L}/gu) ?? [];
      const upper = raw.match(/\p{Lu}/gu) ?? [];
      const exclamations = raw.match(/!/g) ?? [];
      return (letters.length >= 20 && upper.length / letters.length > 0.5) || exclamations.length >= 4 || /!{3,}/.test(raw);
    },
  },
];

const SOURCE_REFERENCE = /(segundo |de acordo com|conforme |fonte:|fontes:|estudo|pesquisa|publicad[oa] (em|no|na|pel)|dados d[oa]|relatorio|nota oficial|comunicado|diario oficial|reportagem)/;

export function detectWarningSignals(text: string, links: ClaimLink[]): WarningSignal[] {
  const withoutLinks = stripLinks(text);
  const folded = foldAccents(withoutLinks);
  const signals = SIGNAL_RULES
    .filter((rule) => rule.test(folded, withoutLinks))
    .map(({ id, label, description }) => ({ id, label, description }));

  const words = folded.split(/\s+/).filter(Boolean).length;
  const citesExternalSource = links.some((link) => !link.socialPlatform);
  if (words >= 15 && !citesExternalSource && !SOURCE_REFERENCE.test(folded)) {
    signals.push({
      id: "no-source",
      label: "Nenhuma fonte citada",
      description: "O texto não indica de onde vem a informação. Procure a origem antes de compartilhar.",
    });
  }
  return signals;
}

export function attentionLevel(signals: WarningSignal[], links: ClaimLink[]): AttentionLevel {
  const riskyLinks = links.filter((link) => link.category === "C" || link.category === "D").length;
  const weight = signals.length + riskyLinks * 2;
  if (weight >= 4) return "high";
  if (weight >= 2) return "medium";
  return "low";
}

const STOPWORDS = new Set([
  "a", "o", "as", "os", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
  "por", "para", "pra", "com", "sem", "que", "e", "ou", "se", "ao", "aos", "isso", "isto", "esse", "essa", "este",
  "esta", "ele", "ela", "eles", "elas", "voce", "voces", "eu", "nos", "seu", "sua", "seus", "suas", "mais", "muito",
  "ja", "nao", "sim", "foi", "sao", "ser", "ter", "tem", "vai", "vao", "como", "quando", "onde", "porque", "pois",
  "mas", "tambem", "so", "todo", "toda", "todos", "todas", "aqui", "ai", "la", "the", "of", "and", "to", "in", "is",
  "perfil", "telefone", "documento",
]);

export function significantTerms(text: string): string[] {
  const terms = foldAccents(stripLinks(text))
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((term) => term.length >= 3 && !STOPWORDS.has(term));
  return [...new Set(terms)];
}

/** Share of the fact-check claim's significant terms that also appear in the submitted claim. */
export function termOverlap(submitted: string, reviewed: string): number {
  const submittedTerms = new Set(significantTerms(submitted));
  const reviewedTerms = significantTerms(reviewed);
  if (submittedTerms.size === 0 || reviewedTerms.length === 0) return 0;
  const shared = reviewedTerms.filter((term) => submittedTerms.has(term)).length;
  return Math.round((shared / Math.min(reviewedTerms.length, submittedTerms.size)) * 100) / 100;
}

/** Deterministic search query used when the AI claim extraction is unavailable. */
export function heuristicSearchQuery(text: string): string {
  const firstSentence = stripLinks(text).split(/(?<=[.!?\n])\s+/).find((sentence) => significantTerms(sentence).length >= 3)
    ?? stripLinks(text);
  return significantTerms(firstSentence).slice(0, 10).join(" ");
}
