"use client";

import { useState, type FormEvent } from "react";
import { getToken } from "@/app/lib/auth";
import {
  ATTENTION_LABEL,
  CLAIM_MAX_LENGTH,
  CLAIM_MIN_LENGTH,
  checkClaim,
  RATING_LABEL,
  safeHttpsUrl,
  type ClaimCheckResult,
} from "@/app/lib/claim";
import styles from "../dashboard.module.css";

function formatDate(value: string | null) {
  if (!value) return "";
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleDateString("pt-BR") : "";
}

export function ClaimCheckCard() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ClaimCheckResult | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim().length < CLAIM_MIN_LENGTH) {
      setError(`Cole um trecho maior do post (mínimo de ${CLAIM_MIN_LENGTH} caracteres).`);
      return;
    }
    const token = getToken();
    if (!token) {
      setError("Sessão expirada. Entre novamente para verificar posts.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setResult(await checkClaim(token, text));
    } catch (caught) {
      setResult(null);
      setError(caught instanceof Error ? caught.message : "Não foi possível verificar agora.");
    } finally {
      setLoading(false);
    }
  }

  return <section className={`${styles.card} ${styles.claimCard}`} aria-labelledby="claim-check-title">
    <div className={styles.claimIntro}>
      <p className={styles.cardEyebrow}>Redes sociais</p>
      <h3 id="claim-check-title">Verificar um post</h3>
      <p className={styles.helpText}>
        Cole o texto de um post do Instagram, X, TikTok ou WhatsApp. O Lumen procura checagens já publicadas por
        agências e aponta sinais de alerta. Perfis, telefones e e-mails são removidos e nada é salvo no histórico.
      </p>
    </div>

    <form className={styles.claimForm} onSubmit={(event) => void onSubmit(event)}>
      <label htmlFor="claim-text" className={styles.srOnly}>Texto do post</label>
      <textarea id="claim-text" className={styles.claimTextarea} rows={5} maxLength={CLAIM_MAX_LENGTH}
        value={text} onChange={(event) => setText(event.target.value)}
        placeholder="Ex.: URGENTE! Compartilhe antes que apaguem…" />
      <div className={styles.claimFormFooter}>
        <span className={styles.claimCount}>{text.length}/{CLAIM_MAX_LENGTH}</span>
        <button className={styles.claimSubmit} type="submit" disabled={loading}>
          {loading ? "Verificando…" : "Verificar post"}
        </button>
      </div>
      {error && <p className={styles.claimError} role="alert">{error}</p>}
    </form>

    <div className={styles.claimResult} aria-live="polite">
      {result && <>
        <article className={`${styles.claimVerdict} ${styles[`verdict_${result.verdict.kind.replaceAll("-", "_")}`] ?? ""}`}>
          <strong>{result.verdict.headline}</strong>
          <p>{result.verdict.detail}</p>
          <span className={styles.claimAttention}>{ATTENTION_LABEL[result.attention]}</span>
        </article>

        <div className={styles.claimColumns}>
          <div>
            <h4>Checagens publicadas</h4>
            <p className={styles.claimMeta}>
              {result.claim.text ? <>Afirmação identificada: “{result.claim.text}”</> : <>Busca: “{result.claim.searchQuery}”</>}
            </p>
            <ul className={styles.claimList}>
              {result.factChecks.status === "unavailable" && <li>A busca em agências de checagem não está disponível agora.</li>}
              {result.factChecks.status === "none" && <li>Nenhuma checagem parecida encontrada. Isso não confirma nem desmente o post.</li>}
              {result.factChecks.matches.map((match) => {
                const href = safeHttpsUrl(match.url);
                return <li key={match.url}>
                  <span className={`${styles.claimPill} ${styles[`rating_${match.rating}`] ?? ""}`}>
                    {RATING_LABEL[match.rating]}: {match.textualRating}
                  </span>
                  <strong>{match.title || match.reviewedClaim}</strong>
                  <span className={styles.claimMeta}>{[match.publisher, formatDate(match.reviewDate)].filter(Boolean).join(" · ")}</span>
                  {href && <a href={href} target="_blank" rel="noopener noreferrer">Ler a checagem completa</a>}
                </li>;
              })}
            </ul>
          </div>

          <div>
            <h4>Sinais de alerta</h4>
            <ul className={styles.claimList}>
              {result.signals.length === 0 && <li>Nenhum sinal textual detectado. Ainda assim, confira a origem.</li>}
              {result.signals.map((signal) => <li key={signal.id}>
                <strong>{signal.label}</strong>
                <span className={styles.claimMeta}>{signal.description}</span>
              </li>)}
            </ul>
            {result.links.length > 0 && <>
              <h4>Fontes citadas</h4>
              <ul className={styles.claimList}>
                {result.links.map((link) => <li key={link.hostname}>
                  <strong>{link.hostname}</strong>
                  <span className={styles.claimMeta}>
                    {link.socialPlatform ? "Rede social ou encurtador: a origem real não é visível"
                      : link.knownSource ? `Categoria ${link.category} na lista do Lumen` : "Fonte não reconhecida pela lista do Lumen"}
                  </span>
                </li>)}
              </ul>
            </>}
          </div>
        </div>

        <p className={styles.claimMeta}>{result.methodology.notice}</p>
      </>}
    </div>
  </section>;
}
