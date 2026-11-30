const form = document.getElementById("claimForm");
const textArea = document.getElementById("claimText");
const charCount = document.getElementById("charCount");
const submitBtn = document.getElementById("submitClaim");
const platformEl = document.getElementById("platform");
const statusEl = document.getElementById("status");
const accountNotice = document.getElementById("accountNotice");
const connectBtn = document.getElementById("connectAccount");
const resultEl = document.getElementById("result");

const RATING_LABELS = { false: "Falso", misleading: "Enganoso / sem contexto", true: "Verdadeiro", other: "Outra classificação" };
const CATEGORY_LABELS = {
  A: "Fonte de referência",
  B: "Neutra ou não reconhecida",
  C: "Sensacionalista",
  D: "Associada a risco",
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function updateCount() {
  charCount.textContent = `${textArea.value.length}/${LumenClaimText.maxLength}`;
}

function formatDate(value) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleDateString("pt-BR") : "";
}

function renderFactChecks(result) {
  const list = document.getElementById("factChecks");
  const summary = document.getElementById("claimSummary");
  list.replaceChildren();

  summary.textContent = result.claim?.text
    ? `Afirmação identificada: “${result.claim.text}”`
    : `Busca feita com: “${result.claim?.searchQuery || "—"}”`;

  if (result.factChecks.status === "unavailable") {
    list.append(element("li", "", "A busca em agências de checagem não está disponível agora."));
    return;
  }
  if (result.factChecks.matches.length === 0) {
    list.append(element("li", "", "Nenhuma checagem publicada parecida foi encontrada. Isso não confirma nem desmente o post."));
    return;
  }

  for (const match of result.factChecks.matches) {
    const item = element("li");
    item.append(element("span", `pill ${match.rating}`, `${RATING_LABELS[match.rating] || "Classificação"}: ${match.textualRating}`));
    item.append(element("strong", "", match.title || match.reviewedClaim));
    const meta = [match.publisher, formatDate(match.reviewDate)].filter(Boolean).join(" · ");
    item.append(element("span", "muted", meta));
    const href = LumenClaimText.safeHttpsUrl(match.url);
    if (href) {
      const link = element("a", "", "Ler a checagem completa");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(link);
    }
    list.append(item);
  }
}

function renderSignals(result) {
  const list = document.getElementById("signals");
  list.replaceChildren();
  if (result.signals.length === 0) {
    list.append(element("li", "", "Nenhum sinal de alerta textual detectado. Ainda assim, confira a origem."));
    return;
  }
  for (const signal of result.signals) {
    const item = element("li");
    item.append(element("strong", "", signal.label));
    item.append(element("span", "muted", signal.description));
    list.append(item);
  }
}

function renderLinks(result) {
  const card = document.getElementById("linksCard");
  const list = document.getElementById("links");
  list.replaceChildren();
  const links = Array.isArray(result.links) ? result.links : [];
  card.hidden = links.length === 0;
  for (const link of links) {
    const item = element("li");
    item.append(element("strong", "", link.hostname));
    const label = link.socialPlatform
      ? "Rede social ou encurtador: a origem real não é visível"
      : link.knownSource
        ? `${link.category} · ${CATEGORY_LABELS[link.category] || ""}`
        : "Fonte não reconhecida pela lista do Lumen";
    item.append(element("span", link.knownSource && !link.socialPlatform ? `pill cat-${link.category}` : "muted", label));
    list.append(item);
  }
}

function renderResult(result) {
  const verdict = document.getElementById("verdict");
  verdict.className = `card verdict ${result.verdict.kind}`;
  document.getElementById("verdictHeadline").textContent = result.verdict.headline;
  document.getElementById("verdictDetail").textContent = result.verdict.detail;
  renderFactChecks(result);
  renderSignals(result);
  renderLinks(result);
  document.getElementById("notice").textContent = result.methodology?.notice || "";
  resultEl.hidden = false;
  resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = LumenClaimText.minimize(textArea.value);
  textArea.value = text;
  updateCount();
  if (!LumenClaimText.isLongEnough(text)) {
    setStatus("Selecione ou cole um trecho maior do post (mínimo de 20 caracteres).", true);
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Verificando…";
  accountNotice.hidden = true;
  resultEl.hidden = true;
  setStatus("Buscando checagens publicadas e sinais de alerta…");

  const response = await chrome.runtime.sendMessage({ type: "CHECK_CLAIM", text }).catch(() => null);
  submitBtn.disabled = false;
  submitBtn.textContent = "Verificar novamente";

  if (!response?.ok) {
    accountNotice.hidden = !response?.needsAccount;
    setStatus(response?.error || "Não foi possível verificar agora.", true);
    return;
  }
  setStatus("");
  renderResult(response.result);
});

textArea.addEventListener("input", updateCount);

connectBtn.addEventListener("click", async () => {
  connectBtn.disabled = true;
  const result = await chrome.runtime.sendMessage({ type: "START_ACCOUNT_CONNECTION" }).catch(() => ({ ok: false }));
  connectBtn.disabled = false;
  setStatus(result?.ok ? "Conclua a conexão na aba do Lumen e depois clique em Verificar." : "Não foi possível iniciar a conexão.", !result?.ok);
});

(async () => {
  const response = await chrome.runtime.sendMessage({ type: "GET_PENDING_CLAIM" }).catch(() => null);
  const pending = response?.pending;
  if (pending?.text) textArea.value = pending.text;
  if (pending?.platform) {
    platformEl.textContent = `Selecionado em ${pending.platform}`;
    platformEl.hidden = false;
  }
  updateCount();
  textArea.focus();
})();
