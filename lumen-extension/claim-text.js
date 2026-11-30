// Keep the minimization rules aligned with lumen-backend/src/domain/claim-signals.ts.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.LumenClaimText = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const maxLength = 2000;
  const minLength = 20;
  const pendingKey = "pendingClaimCheck";
  const pendingMaxAgeMs = 10 * 60 * 1000;

  function minimize(value) {
    if (typeof value !== "string") return "";
    return value
      .normalize("NFC")
      .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[e-mail]")
      .replace(/(^|[^\w@])@[a-z0-9_.]{2,30}/gi, "$1[perfil]")
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[documento]")
      .replace(/(?:\+?55[\s-]?)?\(?\b\d{2}\)?[\s-]?9?\s?\d{4}[-\s]?\d{4}\b/g, "[telefone]")
      .replace(/[^\P{Cc}\n\t]/gu, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\s*\n\s*/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, maxLength);
  }

  function isLongEnough(value) {
    return typeof value === "string" && value.trim().length >= minLength;
  }

  /** Only the page hostname is kept, so the result can say where the text was selected. */
  function platformFromUrl(value) {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
      return parsed.hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  function createPending(text, pageUrl, now) {
    return { text: minimize(text), platform: platformFromUrl(pageUrl), createdAt: now };
  }

  function readPending(pending, now) {
    if (!pending || typeof pending.text !== "string" || typeof pending.createdAt !== "number") return null;
    if (now - pending.createdAt > pendingMaxAgeMs) return null;
    return { text: minimize(pending.text), platform: typeof pending.platform === "string" ? pending.platform : "" };
  }

  /** Result links come from the API; only plain HTTPS links are rendered as clickable. */
  function safeHttpsUrl(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  return Object.freeze({
    maxLength, minLength, pendingKey, minimize, isLongEnough, platformFromUrl, createPending, readPending, safeHttpsUrl,
  });
});
