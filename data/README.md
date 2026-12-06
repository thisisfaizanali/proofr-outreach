# Data

Everything the app reads lives in `src/data/`. Raw downloads and caches live in `data/private/` and are never committed (gitignored).

## Files

| File | What it is | Source |
| --- | --- | --- |
| `src/data/startups.json` | India-based YC startups with their founders (two tiers, see below) | hiring sheet + yc-oss JSON + public YC company pages |
| `src/data/emails.json` | Email guesses per founder | `scripts/find_emails.py` |
| `src/data/lexicon.json` | Hand-built institutions, companies and skills with aliases, shared by the founder bio extraction and (later) CV parsing | written by hand |
| `data/email-validation.json` | Aggregate accuracy of the email patterns on a private test set (no names, emails or domains) | `scripts/find_emails.py --validate` |
| `data/private/` | Raw sheets, cached pages, DNS answers | gitignored |

## Selection rule

Two tiers, tagged on each startup in `selection`:

**Tier 1, `hiring-list`.** A row on the public YC hiring sheet (state as of 3 Nov 2026) whose role location matches India (`IN`, India, Bengaluru, Bangalore, Mumbai, Delhi, Gurugram, Gurgaon, Noida, Pune, Hyderabad, Chennai), whose name matches a company in the open yc-oss dataset (MIT licensed, https://yc-oss.github.io/api/companies/all.json) case-insensitively, and where either any location in the company's `all_locations` contains "India" or the role location names an Indian city. This drops rows whose only India link is a multi-country "Remote (... IN ...)" or a bare "IN", and a name that matches two yc-oss companies with neither located in India. These startups have a `hiring` object from the sheet.

**Tier 2, `yc-india-hiring`.** A top-up from yc-oss only, up to 50 startups in total: status Active, `isHiring` true, not a nonprofit, the first location of `all_locations` contains "India", batch year 2022 or later, and not already in tier 1. Sorted by batch year (newest first), then team size (largest first), then name. These have no sheet row, so `hiring` is `null`. The pool holds fewer than the 50-startup target, so all matches are taken.

Founders come from each company's public YC page (`/companies/<slug>`, allowed by robots.txt). Education and past companies are extracted from the founder bio only, by whole-word, case-insensitive alias matching against the lexicon. Education counts any mention. A past company counts only when an employment cue (ex, former, previously, worked, at, from, joined, led, built, founding, engineer, pm, manager, intern, "@" and similar) is within the 4 words before it and the window has no "backed" or "funded", so "backed by X" does not match. This favours precision: a company far from its cue in a long list is missed. Anything not in a source is `null` or an empty array.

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

Python 3.12, standard library only. `--validate` needs `data/private/known-emails.csv` (placed there by hand from a private sheet, never committed).
