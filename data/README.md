# Data

Everything the app reads lives in `src/data/`. Raw downloads and caches live in `data/private/` and are never committed (gitignored).

## Files

| File | What it is | Source |
| --- | --- | --- |
| `src/data/startups.json` | India-based YC startups with their founders (two tiers, see below) | hiring sheet + yc-oss JSON + public YC company pages |
| `public/logos/` | Small startup logos, one per startup (`Startup.logo`) | `small_logo_thumb_url` from yc-oss, via `scripts/build_dataset.py` |
| `src/data/emails.json` | Best address, candidates, status and evidence per founder | `scripts/find_emails.py` |
| `src/data/domains.json` | Addresses published on each startup's own site (role and personal), learned pattern, catch-all and SMTP state | `scripts/find_emails.py` |
| `data/email-discovery.json` | Aggregates of the discovery run (counts only) | `scripts/find_emails.py` |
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

## Email discovery

No email is ever sent by any of this. Stages, in order of how much they prove:

1. **Crawl** (`find_emails.py --crawl`). For each startup domain, the homepage, up to 3 about/team/contact/career/press/founder links from it, and common paths (`/about`, `/team`, `/contact`, `/careers`, `/press`, `/privacy`, `/terms` and similar), at most 12 pages per domain. Addresses are read from mailto links, page text, Cloudflare-obfuscated emails and "name [at] domain [dot] com" forms, and kept only when they are at the startup's domain or a subdomain. Etiquette: robots.txt is respected (not fetchable means allowed), User-Agent `proofr-outreach-dataset/0.1`, at least 2 seconds between requests to a host, 20 second timeout, non-HTML skipped, every response cached in `data/private/cache/site/` and never refetched.
2. **Classify and learn** (every normal run, from the cache). An address with a role local part (`hello`, `info`, `founders`, `support`, ...) is a company address; anything else is personal. A personal address equal to a founder's candidate makes that founder `published`. A personal address that fits one pattern for any founder at the startup teaches that pattern to the domain, and the other founders there are reordered to try it first (`pattern-learned`).
3. **SMTP check** (`find_emails.py --smtp`, opt-in, never part of a normal run). Connects to the lowest-preference MX host on port 25 and asks `RCPT TO` for a random address first (accepted means catch-all, nothing else is tested), then each founder's candidates. Only EHLO, MAIL FROM (null sender), RCPT TO, RSET and QUIT are issued; `DATA` never is, so no message exists to deliver. At most 4 candidates per founder and 12 recipients per connection, 5 seconds between domains, results cached per domain in `data/private/cache/smtp.json` and never re-probed. A server that refuses the connection or answers with a policy message marks the domain `blocked` and is left alone.

Statuses on each founder, strongest first: `verified` (the mail server accepted a candidate on a non-catch-all domain), `published` (the address is on the startup's own site), `pattern-learned`, `catch-all` (the domain accepts anything, so nothing can be verified), `guess` (pattern order, domain has MX), `no-mx`, `no-domain`. `evidence` says in one sentence why, and `sources` lists the pages. Candidates carry an `smtp` mark (`accepted`, `rejected`, `unknown` or null) once the SMTP stage has run.

Patterns, in guess order: `first`, `first.last`, `firstlast`, `flast`, `f.last`, `first_last`, `last`.

`email-validation.json` reports how often each rank of that list hits on a private list of known addresses. That list is mostly large companies, so treat the numbers as an upper bound for startups.

## Rerun

```
py -3.12 scripts/build_dataset.py
py -3.12 scripts/find_emails.py --crawl
py -3.12 scripts/find_emails.py
py -3.12 scripts/find_emails.py --validate
py -3.12 scripts/test_scripts.py
```

Python 3.12, standard library only. `--validate` needs `data/private/known-emails.csv` (placed there by hand from a private sheet, never committed).
