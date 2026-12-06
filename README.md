# Proofr Outreach

Find Indian startup founders who share your background and send them a short, true cold email.

Live: LIVE_URL

- Methodology: [docs/methodology.md](docs/methodology.md)
- Data pipeline: [data/README.md](data/README.md)

## What it does

- **Background.** Upload or paste your CV, or use the sample profile. Education, companies and skills are extracted, and you edit them and add interests, roles and cities.
- **People.** 78 founders at 38 India-based YC startups, ranked by what you share. Each match lists its reasons, and a profile drawer shows the founder, the company and the open role.
- **Outreach.** One click drafts a short email from the match reasons. Edit it, send it to yourself in test mode, and track each one with a status, notes and a follow-up flag.
- **Optional on-device AI polish.** Rewrites the draft with a small model running in your browser. Nothing leaves your device.

## How it keeps emails true

- Every point of score is a reason sentence that is true ("You both studied at IIT Delhi."). The email may only use those sentences.
- The draft is a facts-only template. A test scans every draft and fails if it names a school or company that is not in your profile or the used facts.
- The AI rewrite goes through a guard that rejects new schools, companies, numbers or startup names. A rewrite only replaces the draft when you click "Use this version".

## Test mode

Every email is addressed to your own email. Founder addresses are unverified pattern guesses, shown for reference only, and no email is sent to anyone else.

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

## Project structure

```
src/
  components/   Background, People, Outreach steps, composer, profile drawer
  lib/          extraction, matching, drafting, AI guard, tracker, storage (with tests)
  data/         startups.json, emails.json, lexicon.json, sample CV
scripts/        Python data pipeline and its tests
data/           data readme and aggregate email-validation results
docs/           methodology
```

## On-device AI

Needs WebGPU (recent desktop Chrome or Edge). The first use downloads about 1 GB once, and the browser caches it. The model is Qwen2.5 1.5B Instruct, run through WebLLM. Both are Apache 2.0.

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, Vitest, oxlint, WebLLM and pdf.js in the browser, Python 3.12 standard library for the data scripts. No API keys anywhere.

## Limitations

- 38 startups, a sourced sample rather than a padded list.
- Emails are unverified guesses: only the domain's MX record is checked.
- Extraction is lexicon-based, so it only finds schools, companies and skills in the lexicon.
- The AI guard checks named entities and numbers, not every claim, which is why the template is the default.

More in [docs/methodology.md](docs/methodology.md).
