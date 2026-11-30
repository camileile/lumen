# Lumen

## What is Lumen

Lumen is a digital awareness prototype that helps users reflect on the sources they visit online. The current product classifies submitted URLs primarily from domain-based rules and can optionally ask OpenRouter for a classification.

Because the domain says nothing about a social-network post, Lumen also offers **claim checks**: the user selects or pastes a post's text, reviews it, and Lumen searches published fact-checks (Google Fact Check Tools API, which indexes Brazilian agencies), flags explainable warning signals in the text, and classifies cited sources. Claim checks are on-demand only, minimize personal identifiers on-device, and are never persisted. See `docs/SOCIAL_CLAIM_CHECKS.md`.

Lumen does not decide on its own whether an article or post is true or false. Its score, A/B/C/D labels and warning signals are automated indicators; factual verdicts shown in claim checks come from the cited fact-checking agencies.

## Architecture

- `lumen-web`: Next.js and React web application for account access, URL analysis, and the dashboard.
- `lumen-backend`: Express API with TypeScript, Prisma, SQLite, JWT authentication, and optional OpenRouter integration.
- `lumen-extension`: Chrome/Chromium Manifest V3 extension. It applies the local domain rules immediately and can call the backend when connected.

The three applications remain independent. There is no root workspace or shared dependency installation.

## Requirements

- Node.js 22.23.2 LTS (see `.nvmrc`)
- npm 10.9.8
- Chrome or another Chromium browser to load the extension

The repository enforces the Node 22 and npm 10 major versions during installation. With `nvm`, run `nvm use` from the repository root.

## Installation

Clone the repository, then install each Node application independently:

```bash
cd lumen-backend
npm ci

cd ../lumen-web
npm ci
```

There is intentionally no dependency installation at the repository root. The extension has no package installation step.

Copy each example environment file to its local counterpart before running the applications:

```text
lumen-backend/.env.example -> lumen-backend/.env
lumen-web/.env.example     -> lumen-web/.env.local
```

Never commit the resulting local environment files.

## Environment Variables

Backend (`lumen-backend/.env`):

| Variable | Purpose | Safe local example |
| --- | --- | --- |
| `PORT` | API port | `3000` |
| `CORS_ORIGIN` | Allowed web origin | `http://localhost:3001` |
| `REQUEST_BODY_LIMIT` | Maximum JSON body size | `16kb` |
| `TRUST_PROXY_HOPS` | Trusted reverse-proxy hops; unset for direct local use | unset |
| `DATABASE_URL` | Prisma SQLite connection | `file:./prisma/dev.db` |
| `JWT_SECRET` | JWT signing secret (at least 32 bytes) | Generate a private random value |
| `JWT_ISSUER` / `JWT_AUDIENCE` | Access-token contract | `lumen-api` / `lumen-web-extension` |
| `RATE_LIMIT_*` | Register/login/analyze maxima and windows | See `.env.example` |
| `ANALYZE_DUPLICATE_WINDOW_SECONDS` | Same-user duplicate suppression | `30` |
| `HISTORY_METRICS_MAX_OBSERVATIONS` | Maximum valid observations used for dashboard history metrics (20–5000) | `1000` |
| `OPENROUTER_API_KEY` | Optional OpenRouter credential | Obtain your own key |
| `OPENROUTER_BASE_URL` | OpenRouter API base | `https://openrouter.ai/api/v1` |
| `OPENROUTER_SITE_URL` | Application URL sent to OpenRouter | `http://localhost:3001` |
| `OPENROUTER_APP_NAME` | Application name sent to OpenRouter | `Lumen` |
| `OPENROUTER_TIMEOUT_MS` | Deadline for the whole provider request, including the response body | `20000` (default) |
| `GOOGLE_FACT_CHECK_API_KEY` | Optional key for published fact-check search in claim checks | Obtain your own key |
| `FACT_CHECK_BASE_URL` | Fact Check Tools API base | `https://factchecktools.googleapis.com/v1alpha1` |
| `FACT_CHECK_TIMEOUT_MS` | Deadline for the fact-check search | `8000` (default) |
| `RATE_LIMIT_CLAIM_MAX` / `RATE_LIMIT_CLAIM_WINDOW_SECONDS` | Claim checks per user and IP | `10` / `60` |

Frontend (`lumen-web/.env.local`):

| Variable | Purpose | Safe local example |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Browser-visible backend URL | `http://localhost:3000` |
| `NEXT_PUBLIC_SITE_URL` | Optional deployed site origin for canonical/Open Graph URLs | unset locally |

The committed example files contain placeholders only. Use deployment secret management for real credentials.

## Running Locally

Start the backend on `http://localhost:3000`:

```bash
cd lumen-backend
npm run dev
```

For a new database, apply the committed Prisma migrations before starting the API:

```bash
cd lumen-backend
npm run prisma:migrate:deploy
```

An existing pre-migration Lumen database must not run the baseline blindly. Back it up, run `npm run db:preflight`, and follow the reviewed baseline procedure in `docs/DATA_FOUNDATION_STATUS.md`.

Start the frontend on `http://localhost:3001` in a second terminal:

```bash
cd lumen-web
npm run dev
```

To run the extension locally:

1. Keep the backend available on port 3000.
2. Open `chrome://extensions` in Chrome/Chromium.
3. Enable Developer mode and choose **Load unpacked**.
4. Select the `lumen-extension` directory.

The extension's current development manifest allows the local backend at `http://localhost:3000`.

To rebuild the downloadable development ZIP deterministically from the reviewed runtime-file list:

```bash
node lumen-extension/scripts/package-extension.mjs \
  --channel development \
  --output lumen-web/public/lumen-extension.zip
```

A production package must receive the real deployed HTTPS origins explicitly; the repository does not guess them or commit a production token/configuration:

```bash
node lumen-extension/scripts/package-extension.mjs \
  --channel production \
  --api-url https://api.example.invalid \
  --dashboard-origin https://app.example.invalid \
  --output lumen-extension/dist/lumen-extension-production.zip
```

Replace the `.invalid` examples with the approved deployment origins. Production mode rejects HTTP, paths, credentials, queries, and fragments. The generated ZIP is a CI artifact for review; publishing it to the Chrome Web Store is a separate manual action.

Automatic observation starts disabled. If enabled in the popup, it observes only locally recognized source domains. Other pages require the explicit **Analyze this page** action. Only the source origin is sent to the backend; see `docs/PRIVACY_AND_OBSERVATION_SCOPE.md`.

## Validation

Run these commands in both `lumen-backend` and `lumen-web`:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Backend tests can also be split by intent:

```bash
cd lumen-backend
npm run test:unit
npm run test:integration
npm run test:coverage
```

Run the dependency audit policy with:

```bash
cd lumen-backend
npm run audit:ci

cd ../lumen-web
npm audit --audit-level=high
```

Validate the extension from the repository root:

```bash
node --check lumen-extension/background.js
node --check lumen-extension/content.js
node --check lumen-extension/popup.js
node -e "JSON.parse(require('node:fs').readFileSync('lumen-extension/manifest.json', 'utf8'))"
node --test lumen-extension/test/*.test.js
```

The extension uses 15-minute access tokens in `chrome.storage.session` and rotating 30-day device refresh tokens in restricted `chrome.storage.local`. Connected installations can be reviewed and individually revoked in the dashboard. Apply the additive device-session migration before enabling this flow in a deployed backend; see `docs/PRODUCTION_EXTENSION_AND_DEVICE_SESSIONS.md`.

Pull Requests targeting `main`, pushes to `main`, and a weekly schedule run these validations automatically through `.github/workflows/ci.yml`. See `docs/TESTING_AND_CI_STATUS.md` for the test strategy and `docs/CI_AND_BRANCH_PROTECTION.md` for recommended repository settings.

## Current Limitations

- Source analysis is based mainly on the URL's domain and static source lists.
- Claim checks analyze text only; images, video and audio are not analyzed yet, and fact-check coverage depends on agencies publishing ClaimReview data.
- SQLite remains appropriate for local/prototype use; a production database decision depends on measured concurrency and deployment requirements.
- The project is being modernized incrementally; see `docs/PROJECT_AUDIT.md` and `docs/FOUNDATION_STATUS.md` for scope and remaining work.
