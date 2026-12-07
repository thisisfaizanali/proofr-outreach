# Proofr Outreach

Find Indian startup founders who share your background and send them a short, true cold email.

Live: https://proofr-outreach-gold.vercel.app

- Methodology: [docs/methodology.md](docs/methodology.md)
- Data pipeline: [data/README.md](data/README.md)

## What it does

- **Your profile.** Upload or paste your CV, or use the sample profile. Education, companies and skills are extracted (companies only from your Experience section), and you edit them and add interests, roles and cities.
- **Matches.** 78 founders at 38 India-based YC startups, ranked by what you share. Thread toggles built from your own facts filter the list, each match lists its reasons, and a profile drawer shows the founder, the company and the open role.
- **Email discovery.** Each founder's address comes with a confidence level and one sentence of evidence. The pipeline crawls each startup's own site for published addresses, learns the company's pattern from them, and checks the domain's MX record. An SMTP verifier is built and tested but was not run in this demo.
- **Outreach.** One click drafts a short email from the match reasons. Edit it, send it to yourself in test mode, and track it in a mail rack grouped by stage, with a reply rate and follow-ups due first.
- **Cloud workspace.** Your profile and outreach sync to a workspace through a Hono API on Vercel Functions backed by Neon Postgres, so you can open them on another device. Without the API it keeps working in the browser.
- **Optional on-device AI polish.** Rewrites the draft with a small model running in your browser. Nothing leaves your device.

## How it keeps emails true

- Every point of score is a reason sentence that is true ("You both studied at IIT Delhi."). The email may only use those sentences.
- The draft is a facts-only template. A test scans every draft and fails if it names a school or company that is not in your profile or the used facts.
- The AI rewrite goes through a guard that rejects new schools, companies, numbers or startup names. A rewrite only replaces the draft when you click "Use this version".

## Test mode

Every email is addressed to your own email. Founder addresses are shown for reference only, with their confidence level, and no email is sent to anyone else.

## Quick start

Requirements: Node 20+ and npm. Python 3.12 is needed only for the data scripts.

```
npm ci
npm run dev
```

Open the URL it prints and click "Use sample profile".

Checks:

```
npm test
npm run lint
npm run build
py -3.12 scripts/test_scripts.py
```

On macOS or Linux, use `python3` instead of `py -3.12`.

## Data pipeline

```
py -3.12 scripts/build_dataset.py
py -3.12 scripts/find_emails.py
```

Details are in [data/README.md](data/README.md). Raw inputs and caches live in `data/private/` and are gitignored.

## Backend

A small Hono API saves your profile and outreach to a cloud workspace, so you can open them on another device. The app still works without it: everything is kept in the browser first, and the header shows "Saved in this browser" when the API is not reachable.

On Vercel, `api/index.ts` is one function that serves every `/api/*` route (`vercel.json` rewrites them to it). It uses Postgres when `DATABASE_URL` is set, which the Vercel Neon integration provides, and an in-memory store otherwise.

| Route | What it does |
| --- | --- |
| `GET /api/health` | Status, store kind and dataset counts |
| `POST /api/workspaces` | Creates a workspace and returns its token once (201) |
| `GET /api/workspace` | Profile, records and the profile's save time |
| `PUT /api/workspace/profile` | Saves the profile (204) |
| `PUT /api/workspace/records/:founderId` | Saves one founder's outreach record (204) |
| `DELETE /api/workspace/records/:founderId` | Deletes one record (204) |
| `GET /api/founders/:founderId/email` | Email guess plus a live MX check through DNS over HTTPS |

Every `/api/workspace` route needs `Authorization: Bearer <token>`. Bodies are checked with zod (unknown keys dropped, lengths capped) and limited to 100 KB.

Store: two tables. `workspaces` holds the sha256 of the token and the profile as jsonb. `records` holds one jsonb row per founder, keyed by workspace and founder, and is deleted with its workspace. Queries are parameterized. The tables are created on the first request after a cold start.

Sync: changes are pushed 800 ms after you stop typing. On load the app merges the cloud copy with this browser's copy, keeping the newer profile and the newer record per founder. Failed pushes retry three times with backoff, then the app falls back to local saving.

Local dev, two terminals:

```
npm run dev:api
npm run dev
```

The API listens on port 8787 with the in-memory store, and Vite proxies `/api` to it.

Share link: "Open on another device" gives a link with the token in it. Anyone with the link can open the workspace, so keep it private. Opening a link in a browser that already has data asks before replacing it.

Known gaps:

- No rate limiting.
- The token is the only credential, and it cannot be rotated yet.
- Deletes are not tracked, so a record deleted on one device can come back from another device that still has it.

## Project structure

```
src/
  components/   Profile, Matches, Outreach steps, composer, profile drawer
  lib/          extraction, matching, drafting, AI guard, tracker, storage, cloud sync (with tests)
  data/         startups.json, emails.json, lexicon.json, sample CV
server/         Hono API, memory and Postgres stores (with tests)
api/            Vercel function entry
scripts/        Python data pipeline and its tests
data/           data readme and aggregate email-validation results
docs/           methodology
```

## On-device AI

Needs WebGPU (recent desktop Chrome or Edge). The first use downloads about 1 GB once, and the browser caches it. The model is Qwen2.5 1.5B Instruct, run through WebLLM. Both are Apache 2.0.

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, WebLLM and pdf.js in the browser. A Hono API with zod on Vercel Functions, backed by Neon Postgres. Python 3.12 standard library for the data scripts (crawl, pattern learning, MX check, SMTP verifier). Vitest (73 tests) and oxlint, with Python tests for the pipeline. No API keys anywhere.

## Limitations

- 38 startups, a sourced sample rather than a padded list.
- Most emails are still guesses: 7 of 78 have real evidence (5 published, 2 pattern learned), and the SMTP verifier was not run.
- Extraction is lexicon-based, so it only finds schools, companies and skills in the lexicon.
- The AI guard checks named entities and numbers, not every claim, which is why the template is the default.

More in [docs/methodology.md](docs/methodology.md).
