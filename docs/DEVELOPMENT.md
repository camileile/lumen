# Lumen: development guide

Everything you need to run, test and package Lumen locally. For an overview of the project, see the [README](../README.md).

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

An existing pre-migration Lumen database must not run the baseline blindly. Back it up, run `npm run db:preflight`, and follow the reviewed baseline procedure in [`DATA_FOUNDATION_STATUS.md`](DATA_FOUNDATION_STATUS.md).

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

Automatic observation starts disabled. If enabled in the popup, it observes only locally recognized source domains. Other pages require the explicit **Analyze this page** action. Only the source origin is sent to the backend; see [`PRIVACY_AND_OBSERVATION_SCOPE.md`](PRIVACY_AND_OBSERVATION_SCOPE.md).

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

The extension uses 15-minute access tokens in `chrome.storage.session` and rotating 30-day device refresh tokens in restricted `chrome.storage.local`. Connected installations can be reviewed and individually revoked in the dashboard. Apply the additive device-session migration before enabling this flow in a deployed backend; see [`PRODUCTION_EXTENSION_AND_DEVICE_SESSIONS.md`](PRODUCTION_EXTENSION_AND_DEVICE_SESSIONS.md).

Pull Requests targeting `main`, pushes to `main`, and a weekly schedule run these validations automatically through `.github/workflows/ci.yml`. See [`TESTING_AND_CI_STATUS.md`](TESTING_AND_CI_STATUS.md) for the test strategy and [`CI_AND_BRANCH_PROTECTION.md`](CI_AND_BRANCH_PROTECTION.md) for recommended repository settings.

## Project documentation

- [Project audit](PROJECT_AUDIT.md) and [foundation status](FOUNDATION_STATUS.md): scope and remaining work of the modernization
- [Privacy and observation scope](PRIVACY_AND_OBSERVATION_SCOPE.md)
- [Production extension and device sessions](PRODUCTION_EXTENSION_AND_DEVICE_SESSIONS.md)
- [Data foundation](DATA_FOUNDATION_STATUS.md), [security hardening](SECURITY_HARDENING_STATUS.md) and [dependency security](DEPENDENCY_SECURITY_STATUS.md)
- [Testing and CI](TESTING_AND_CI_STATUS.md) and [CI and branch protection](CI_AND_BRANCH_PROTECTION.md)
