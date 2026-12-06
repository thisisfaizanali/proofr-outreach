# Data

Everything the app reads lives in `src/data/`. Raw downloads and caches live in `data/private/` and are never committed (gitignored).

## Files

| File | What it is | Source |
| --- | --- | --- |
| `src/data/startups.json` | India-based YC startups with their founders | hiring sheet + yc-oss JSON + public YC company pages |
| `src/data/emails.json` | Email guesses per founder | `scripts/find_emails.py` |
| `src/data/lexicon.json` | Hand-built institutions, companies and skills with aliases, shared by the founder bio extraction and (later) CV parsing | written by hand |
| `data/email-validation.json` | Aggregate accuracy of the email patterns on a private test set (no names, emails or domains) | `scripts/find_emails.py --validate` |
| `data/private/` | Raw sheets, cached pages, DNS answers | gitignored |

## Selection rule

A startup is included when all of these hold:

1. It is on the public YC hiring sheet (state as of 3 Nov 2026) with a role location that matches India (`IN`, India, Bengaluru, Bangalore, Mumbai, Delhi, Gurugram, Gurgaon, Noida, Pune, Hyderabad, Chennai).
2. Its name matches a company in the open yc-oss dataset (MIT licensed, https://yc-oss.github.io/api/companies/all.json), case-insensitively.
3. The first location in that company's `all_locations` contains "India". This drops foreign companies that merely allow remote India hires.

Founders come from each company's public YC page (`/companies/<slug>`, allowed by robots.txt). Education and past companies are extracted from the founder bio only, by whole-word, case-insensitive alias matching against the lexicon. A match means the bio mentions the name, not that the founder studied or worked there (for example "backed by X" also matches). Anything not in a source is `null` or an empty array.

## Fetch etiquette

One request at a time, at least 2 seconds apart, User-Agent `proofr-outreach-dataset/0.1`. Every response is cached in `data/private/cache/` and a cached page is never fetched again.

## Emails are guesses

`emails.json` holds **unverified pattern guesses**. The only check is that the company domain has MX records (DNS-over-HTTPS lookup). No mail server is contacted and no email is sent. Patterns, in order: `first`, `first.last`, `firstlast`, `flast`, `f.last`, `first_last`, `last`.

`email-validation.json` reports how often each rank of that list hits on a private list of known addresses. That list is mostly large companies, so treat the numbers as an upper bound for startups.

## Rerun

```
py -3.12 scripts/build_dataset.py
py -3.12 scripts/find_emails.py
py -3.12 scripts/find_emails.py --validate
py -3.12 scripts/test_scripts.py
```

Python 3.12, standard library only. `--validate` needs `data/private/known-emails.csv` (downloaded on first use from a private sheet).
