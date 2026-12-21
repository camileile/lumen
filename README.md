<div align="center">

<img src="lumen-web/public/mascot.png" width="120" alt="Lumen mascot, a small green pixel-art creature" />

# Lumen

**Think twice before you trust a link.**

A browser extension and dashboard that show signals about the sources you read online,<br />so you browse with more context and less autopilot.

[**Try it live**](https://lumen-ecru.vercel.app) · [**Download the extension**](https://lumen-ecru.vercel.app/lumen-extension.zip) · [How it works](#how-it-works) · [Run it locally](docs/DEVELOPMENT.md)

English · [Português](README.pt-BR.md)

</div>

<br />

<img src="docs/readme/landing.jpg" width="100%" alt="Lumen landing page: 'Mais contexto. Menos piloto automático.' with the green mascot and A/B/C/D labels" />

## How to read a category

Classification keeps two pieces of information. The letter groups the source and `knownSource` records whether it matched an entry.

| Example host | Category | Known source |
| --- | --- | --- |
| www.bbc.com | A | yes |
| ibge.gov.br | B | yes |
| example.org | B | no |

The last row shows why a letter alone can be misleading. Explore [hostname matching](lumen-backend/src/domain/source-classifier.ts) and [history aggregation](lumen-backend/src/domain/analytics.ts).

## Why I built it

Misinformation usually arrives as a link in a group chat or a post in your feed, and almost nobody stops to look at the source. The tools that exist tend to answer "true" or "false" without explaining why, which leads either to distrust or to blind trust.

Lumen takes a different route: it **doesn't give verdicts**. It shows a score, an A/B/C/D label and a short explanation about the *source*, right where you are reading, and lets you decide.

## What it does

<table>
  <tr>
    <td width="68%" valign="top">
      <img src="docs/readme/dashboard.jpg" width="100%" alt="Lumen dashboard with the current estimate, a trend line, the A/B/C/D distribution and recently observed sources" />
    </td>
    <td width="32%" valign="top">
      <img src="docs/readme/extension.jpg" width="100%" alt="Lumen extension popup showing score 92, label A, the domain and privacy controls" />
    </td>
  </tr>
  <tr>
    <td valign="top"><b>Dashboard</b>: your recent estimate, trend, weekly average and A/B/C/D distribution, built only from observations that really exist.</td>
    <td valign="top"><b>Extension</b>: the signal for the page you are on, without switching tabs.</td>
  </tr>
</table>

- **Signals, not verdicts.** Every source gets a 0–100 score and a label: A (reference), B (neutral or unknown), C (editorial caution) or D (higher risk). The interface always says it is an automated estimate, not fact-checking.
- **Private by default.** Automatic observation starts **off**. When it is on, only the source's origin is sent (`https://site.com/`, never the full URL), and you can delete your history or revoke a connected browser at any time.
- **Optional AI.** Classification comes from local source lists. If configured, Lumen can also ask a model through OpenRouter, and falls back to the local rules when it is unavailable.

## How it works

```mermaid
flowchart LR
    A["Chrome extension<br/>(Manifest V3)"] -- "source origin only" --> B["API<br/>Express + Prisma"]
    C["Web app<br/>Next.js"] --> B
    B --> D[("SQLite")]
    B -. optional .-> E["OpenRouter<br/>(AI)"]
```

| Part | Stack | What it does |
| --- | --- | --- |
| `lumen-extension` | JavaScript, Chrome Manifest V3 | Applies the local domain rules instantly and syncs with your account when connected |
| `lumen-backend` | Node.js, Express, TypeScript, Prisma, SQLite, Zod | Accounts, analysis, history and device sessions, with JWT auth and rate limiting |
| `lumen-web` | Next.js, React, TypeScript | Landing page, sign up and login, and the dashboard |

The three apps are independent on purpose: each one installs, runs and fails on its own.

## Decisions I'm proud of

- **Honest data.** Charts only show days that have observations. Nothing is interpolated or invented to make the dashboard look fuller.
- **Short-lived tokens for the extension.** The extension uses 15-minute access tokens and rotating 30-day device tokens, and every connected browser can be revoked individually from the dashboard.
- **URL minimization.** Paths, queries and fragments are removed before anything leaves the browser, so Lumen never stores what you were reading, only where it came from.
- **Built in phases.** The project is being modernized step by step (security, data, privacy, UX), each phase in its own branch and pull request, with CI running lint, type checks, tests and dependency audits.

## Limitations

- The analysis is based mainly on the domain and on static source lists. Lumen does not read the full article and does not verify whether a claim is true.
- SQLite is fine for a prototype. A production database depends on real usage.
- The extension is not on the Chrome Web Store yet. For now, it is installed from the ZIP.

## Run it locally

You need Node.js 22 and npm 10. Copy `lumen-backend/.env.example` to `.env` and `lumen-web/.env.example` to `.env.local`, then, in two terminals:

```bash
cd lumen-backend
npm ci && npm run prisma:migrate:deploy && npm run dev   # API on http://localhost:3000
```

```bash
cd lumen-web
npm ci && npm run dev                                    # web on http://localhost:3001
```

Then load `lumen-extension` as an unpacked extension in `chrome://extensions`. Environment variables, tests and packaging are in the **[development guide](docs/DEVELOPMENT.md)**.

<br />

<div align="center">
  <sub>Made by <a href="https://github.com/camileile">Camile Lima</a> in Garanhuns, Brazil.</sub>
</div>
