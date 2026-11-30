# Lumen — Social Post Claim Checks

## Why

On social networks the domain is always the platform (`instagram.com`, `x.com`, `tiktok.com`), so the
source-domain score says nothing about a post. Claim checks evaluate **what the post says** instead of
where it is hosted.

## How it works (`claim-check-v1`)

1. **Explicit request only.** The user selects a post's text and chooses **Verificar com Lumen** from the
   right-click menu, uses **Verificar um texto** in the popup, or pastes it in the dashboard card
   **Verificar um post**. The feed is never read automatically and the extension does not read the page DOM:
   Chrome passes only the selected text to the context-menu handler.
2. **On-device minimization and review.** The extension replaces `@profiles`, e-mails, phone numbers and
   CPF-like numbers with placeholders (`claim-text.js`), then opens a review window where the user sees and
   can edit exactly what will be sent. Only the page hostname is kept locally to label the window; it is not
   sent.
3. **`POST /analyze/claim`** (authenticated, rate limited by `RATE_LIMIT_CLAIM_*`) re-applies the same
   minimization and computes:
   - **Published fact-checks.** The central claim is extracted (OpenRouter, optional) and searched in the
     Google Fact Check Tools API, which indexes ClaimReview markup from fact-checkers such as Lupa,
     Aos Fatos, Comprova and Estadão Verifica. Results are filtered by term overlap and normalized to
     `false`, `misleading`, `true` or `other`. Without an AI provider a deterministic keyword query is used.
   - **Text warning signals.** Explainable pt-BR patterns: urgent sharing requests, censorship narratives,
     absolute/miracle claims, anonymous authority ("um médico amigo"), alarmist language, shouting, and no
     cited source.
   - **Cited sources.** Hostnames written in the text are classified with the existing A/B/C/D source list.
     Links are never fetched.
4. **Result.** A headline built from published fact-checks when they exist, plus signals and cited sources.
   Lumen never declares a post true or false on its own; without a match it says the absence of a
   fact-check neither confirms nor refutes the content.

## Privacy boundaries

| Data | Leaves the browser? | Sent to providers? | Persisted? |
| --- | --- | --- | --- |
| Selected post text (minimized) | Yes, after the user confirms | OpenRouter receives the text without links | No |
| Fact-check search query (3–10 keywords) | — | Google Fact Check Tools API | No |
| Author, account, comments, page URL | No | No | No |
| Page hostname (label only) | No | No | No |
| User identity | Bearer token to the Lumen API only | No | No new data |

Claim checks do not create `Analysis` rows and do not affect the `rolling-weight-v1` source score, so no
schema migration is needed and **Delete history** has nothing extra to remove.

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `GOOGLE_FACT_CHECK_API_KEY` | Enables fact-check search. Without it the result reports the search as unavailable and still shows signals and cited sources. | unset |
| `FACT_CHECK_BASE_URL` | Fact Check Tools API base | `https://factchecktools.googleapis.com/v1alpha1` |
| `FACT_CHECK_TIMEOUT_MS` | Deadline for the search request | `8000` |
| `RATE_LIMIT_CLAIM_MAX` / `RATE_LIMIT_CLAIM_WINDOW_SECONDS` | Per user and IP limit | `10` per `60` s |

Create the key in Google Cloud with the **Fact Check Tools API** enabled and restrict it to that API.

## Known limitations

- Only text is analyzed. Text inside images, video and audio (the most common Instagram format) needs OCR or
  transcription, which is deferred.
- Fact-check coverage depends on agencies publishing ClaimReview markup; recent or niche rumors often have
  no match yet.
- Warning signals are heuristics in Portuguese and can produce false positives on satire or quotes.
- Relevance uses term overlap; a match about a similar but different event is possible, so the UI always
  links to the full fact-check.
- Minimization is pattern-based and may miss unusual identifiers; the review step lets the user remove them.

## Deferred work

- Local OCR for screenshots and image cards.
- Direct ClaimReview feeds from Brazilian agencies as a second search source.
- Optional, opt-in aggregate counts of claim checks for the dashboard.
