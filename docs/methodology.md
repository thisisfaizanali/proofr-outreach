# Proofr Outreach: Methodology

A cold-emailing tool for reaching founders of Indian startups, built from the Proofr brief with Mapped (mpped.com) as the reference.

- Tool: https://proofr-outreach-gold.vercel.app
- Code: https://github.com/thisisfaizanali/proofr-outreach

## Approach

**The problem as I understood it.** A job seeker wants to reach the founders of startups they would actually like to work at, with an email that is personal and true. Mapped does this for investment banking: it takes your background, finds people, ranks them by what you share, and writes the email. The brief asks for the same loop for Indian startups, on a database I source myself, with no paid APIs.

**What I built.** A full-stack web app (React front end, a small API with Postgres behind it) with three steps:

1. **Your profile.** Upload a CV (PDF or text) or paste it. The app extracts education, companies and skills with a shared lexicon, then you edit the result and add interests, the roles you want, cities and one line about yourself. Companies are read only from lines under an Experience or Internships heading, and never from product names such as "Google Cloud" or "Google Summer of Code". A fresher with no Experience section gets no employer at all, because a false "you both worked at Google" is the worst thing this tool could send.
2. **Matches.** 78 founders at 38 India-based YC startups, ranked by overlap with you. The page opens with what you share: one toggle per fact of yours that reaches founders ("Bengaluru 52", "IIT Delhi 2", "Razorpay 1"). Pulling a thread filters the list to the founders who share it. Every match shows its reasons as a sentence and chips, and a profile panel shows the founder's background, the company, the open role and the guessed email.
3. **Outreach.** One click drafts a short email built only from the match reasons and your own profile. You edit it, then send it through Gmail or your mail app. In this demo the To address is always your own email. The tracker is a mail rack: a summary line ("3 letters out, 1 reply, 1 follow-up due", plus the reply rate), then letters grouped by stage with follow-ups due first. Each record keeps a status (Draft, Sent, Replied, Follow-up, Closed), notes, history and a follow-up flag 5 days after sending.

Optional: "Polish with on-device AI" rewrites the draft with an open-source model running in your browser, and a guard rejects the rewrite if it adds any claim that was not already true.

Your work is saved to a private cloud workspace without any sign-up. The first save creates it, and a private link opens it on another device. The browser keeps a local copy, so the app still works offline.

The design treats every email as what it is, a letter. Founders' logos are postage stamps, match strength is a postmark, and red threads connect you to the founder through each shared fact. I mocked the design up before building it, so the look was approved before any code was written.

**From a minimal brief to a product.** I used Mapped first and wrote down the core loop: profile, find, rank, explain, write, send, track. Then I decided what to build by asking what makes the loop trustworthy, not what makes it impressive:

- The ranking has to explain itself, so every point of score is a sentence that is true ("You both studied at IIT Delhi.").
- The email may only use those sentences. That single rule is what keeps the emails personal and honest.
- The whole thing has to run for free. The dataset ships as JSON with the site, the AI runs on the user's own device, and the backend uses free tiers (Vercel Functions and Neon Postgres).

I built it in thirteen small milestones: data, background, matching, email and tracker, AI polish, docs and CI, email discovery, two design passes, the backend, a fix for false employers read from CVs, and two rounds of product and UI polish (thread filters, the mail rack). Each one was a reviewed pull request with tests and CI.

## Data sourcing

**Pool: 38 startups and 78 founders, all YC-backed, all with a real link to India.**

- **Seed list.** I started from a public list of about 1,000 YC startups with public hiring leads (checked 3 Nov 2026). 41 rows had an India role location.
- **Tier 1, from the hiring list (27 startups).** I matched each row to the open yc-oss dataset (MIT licensed mirror of the YC directory) and kept a company only if it has an Indian location or the open role is in a named Indian city. I dropped 14 whose only India link was a multi-country "Remote (... IN ...)" listing, because a founder in San Francisco hiring "remote, 25 countries" is not an Indian startup.
- **Tier 2, top-up (11 startups).** From yc-oss: active, marked hiring, headquartered in India, batch 2022 or later. That is every company that qualified. I did not pad the list.
- **Founders.** Each founder's name, title, short bio and LinkedIn link come from the company's public YC page. YC's robots.txt allows these pages. I fetched them one at a time, 2 seconds apart, with a named user agent, and cached every page so nothing is fetched twice. I did not scrape LinkedIn, because that is against its terms.
- **Facts from bios.** Education and past employers are extracted from the bio with a hand-built lexicon (85 institutions, 112 companies, 102 skills). A past employer counts only with an employment cue such as "ex-", "previously", "worked at" or "joined" in the 4 words before it. Without that rule, "backed by Coinbase" became "worked at Coinbase", which would have put a false claim in an email. The rule removed 3 false employers and missed 4 real ones. I chose precision.
- **No fabrication.** Every field comes from the sheet, yc-oss or the YC page. If a source does not say it, the field is empty.

**Why these are startups I would want to work at.** They are funded by a top accelerator, they are actively hiring, they are in India or hiring in Indian cities, and they are early enough (mostly 2022 to 2026 batches, small teams) that one person's work is visible. I am a full-stack developer, and the companies I lean towards are applied AI ones: 16 of the 38 are tagged AI, alongside fintech (10) and B2B software (10). Full-stack roles exist at almost all of them, so the list stays broad rather than narrowed to one sector.

The pipeline is two standard-library Python scripts (`scripts/build_dataset.py`, `scripts/find_emails.py`). They rerun in seconds from cache and produce byte-identical output.

## Email-finding method

The idea: don't stop at "it isn't public". Each stage either finds a real, published address or narrows the guess, and every founder ends up with a confidence level the app shows: **Verified**, **Published**, **Pattern learned**, **Catch-all** or **Guess**, plus one sentence of evidence.

**1. Guess.** For each founder I generate the common address patterns at the company domain, in this order: `first@`, `first.last@`, `firstlast@`, `flast@`, `f.last@`, `first_last@`, `last@`. Names are normalized (accents removed, middle names skipped).

**2. Check the domain.** A DNS MX lookup over DNS-over-HTTPS (Cloudflare, free) confirms the domain accepts mail and tells me the provider. All 78 founder domains have MX records: 76 Google Workspace, 2 Microsoft 365.

**3. Measure the guesser.** I tested it on a private list of 87 real, known work addresses (people I have contacted before, mostly at larger companies). The raw list never leaves my machine. Only these totals are in the repo:

| Measure | Result |
|---|---|
| Right address is guess #1 | 10% |
| Right address in the top 3 | 83% |
| Right address anywhere in the list | 86% |
| Most common pattern | `first.last` (58 of 75 hits) |

At large companies `first.last` dominates. At small startups, founders typically use `first@`, so I keep `first@` as the default top guess and the app always shows the top 3. I state this as an assumption, not a measurement, because the test set is not startups. Stage 5 replaces the assumption with evidence wherever a startup publishes an address.

**4. Find what startups publish themselves.** I crawled each startup's own website: home, about, team, contact, careers, press and privacy pages, plus up to 3 linked pages. The crawl respects robots.txt, waits 2 seconds between requests, caches every page and reads at most 12 pages per site. It extracts addresses from mailto links, plain text, Cloudflare's email obfuscation and "name [at] domain [dot] com" forms, and keeps only addresses at the startup's own domain.

| Result | Count |
|---|---|
| Sites crawled | 38 (no paths blocked by robots.txt) |
| Pages that returned HTML | 159 |
| Addresses found at startup domains | 62 (40 shared inboxes, 22 personal) |
| Startups with at least one published address | 25 of 38 |
| `founders@` inboxes found | 4 (Enerjazz, Lab0, RamAIn, Tsenta) |
| Founders whose own address is published | 5 |

**5. Learn each startup's pattern.** If any real person's address appears on a startup's site, it reveals that company's format. For example, a published `name@` address means the other founders there are `first@` too. Those founders move from "Guess" to "Pattern learned", with their guesses reordered. Shared inboxes (`founders@`, `hello@`) are shown as fallbacks. For privacy, staff addresses that are not founders are used only to learn the pattern; the repo stores just their count.

**6. Verify the mailbox without sending.** I built an SMTP verifier, the same technique ZeroBounce and NeverBounce use. It connects to the domain's mail server, tests a random address first to spot catch-all domains, then asks whether each guessed address exists, and hangs up before any message is sent. It never issues DATA. It runs one connection per domain, 5 seconds apart, with no retries, and every response is cached. It is fully unit tested against a fake server. In this submission I did not run it against founders' real mail servers, because the brief asks not to contact founders and the check comes from a home IP. One command turns it on, and Verified status flows straight into the app.

**7. Check live, at request time.** The API re-runs the MX check for a founder on demand (the "Recheck domain" button), so stale data is easy to spot.

**Cost per 1,000 founders** (2026 list prices; confirm on vendor pages before buying):

| Method | Cost per 1,000 founders | Notes |
|---|---|---|
| My method: patterns, site crawl, pattern learning, MX check | $0 | Published and learned addresses are real evidence; the rest stay "Guess" |
| My method plus my own SMTP verifier | about $5 a month | A small VPS with port 25 open; IP reputation is the real cost |
| Patterns + NeverBounce (about $8 per 1,000 checks) | about $15 to $24 | About 2 to 3 checks per founder, stop at first valid |
| Patterns + ZeroBounce (about $6.50 to $13 per 1,000 checks) | about $13 to $39 | Depends on volume tier |
| Hunter Email Finder (Starter $49 for 2,000 credits, Growth $149 for 10,000) | about $15 to $25 | Finder and verifier in one tool |

Finding the founders themselves costs $0 (public YC pages). My recommendation at scale: the free stages first (crawl, pattern learning, MX), then a verification API only for founders still at "Guess". That lands at roughly **$10 to $25 per 1,000 founders**, and less as more startups publish addresses.

## Matching and personalisation

**Matching.** Every founder is scored against the user's profile. Each overlap adds fixed points and produces one true sentence:

| Overlap | Points | Sentence the email may use |
|---|---|---|
| Same institution | 30 each | "You both studied at IIT Delhi." |
| Same past employer | 25 each | "You both worked at Razorpay." |
| Open role fits a role type you chose | 10 | "Merlin AI is hiring a Product Engineer." |
| Sector you are interested in | 8 each, up to 3 | "You're interested in AI, and Merlin AI works in AI." |
| City | 6 | "Merlin AI hires in Bengaluru, where you want to work." |
| Listed on the YC hiring list | 5 | "... had an open Product Engineer role on YC as of 3 Nov 2026." |
| Skills the company's work involves | 4 each, up to 4 | "Kalpa Labs' work involves Machine Learning, which is on your CV." |

Personal overlaps (school, employer) weigh most because they are what makes a stranger reply. The weights are fixed and visible, so ranking is explainable and testable. Labels: Strong (40+), Good (20+), Some (8+), Low.

**Keeping every email true.**

- The draft is a template that only uses those sentences, the user's own profile fields, the startup name and the founder's first name. A unit test scans every draft for any school or company name and fails if it is not in the user's profile or the used facts. It runs on the top 10 real drafts too.
- The composer shows a "Facts used" box next to the draft, so the user sees exactly what each sentence rests on.
- The optional AI rewrite is checked by a guard. It rejects the rewrite if it adds a school or company that is not in the facts, names a different startup, adds a number, drops the founder's name, or is too long or too short. A rejected rewrite never replaces the draft, and the user must click "Use this version" for an accepted one.

**Keeping it personal.** The email leads with the strongest shared fact, mentions the founder's actual open role when it fits, and includes the user's own one-line pitch. Example (sample profile):

> Hi Kumar,
>
> I'm Aarav Mehta, and like you, I worked at Swiggy.
>
> I've been following Merlin AI's work in AI. I saw you're hiring a Product Engineer, which is the kind of role I'm looking for.
>
> I built a UPI payments reconciliation tool used by 3 campus stores.
>
> Would you be open to a quick 15-minute chat this week?

## Tools and AI used

- **Coding:** Claude Code. I ran it as two sessions: a planning session that designed each milestone, wrote precise specs and reviewed the actual diffs, and an execution session that implemented, tested and opened pull requests. Every pull request was reviewed against the real code before merging, and several were sent back (for example the "backed by Coinbase" employer bug and grammar in the reason sentences).
- **In-product AI:** Qwen2.5 1.5B Instruct (Apache 2.0) through WebLLM (Apache 2.0), running on WebGPU in the user's browser. No API key, no server, no per-email cost, and the CV never leaves the device.
- **Design:** I mocked the visual direction up in plain HTML with real data first, got it approved, and only then had it built into the app.
- **Free data and tools:** YC company pages, the yc-oss dataset (MIT), the startups' own websites, Cloudflare DNS-over-HTTPS, pdf.js (CV parsing in the browser), Vercel (hosting and functions), Neon (Postgres), GitHub Actions (CI).

## Tech stack and architecture

- **Frontend:** React 19, TypeScript, Vite and Tailwind CSS v4, with a custom design system: the airmail sheets, perforated stamps, postmark rings and thread graphics are all CSS and SVG, with motion through CSS and the Web Animations API, and reduced motion respected. No UI kit.
- **Backend:** one Vercel Function running a Hono API. Postgres on Neon stores workspaces (profile plus outreach records) behind an interface with two real implementations, Postgres in production and in-memory for tests and local development. Every request body is validated with zod, bodies are capped at 100 KB, and workspace tokens are stored only as SHA-256 hashes.
- **Sync:** offline-first. The browser saves locally first, then syncs to the workspace in the background (debounced, with retries), and merges by last update per record. A private link opens the workspace on another device, with a confirmation before a link replaces local data.
- **Data pipeline:** Python 3.12, standard library only, run offline: dataset build, site crawl, pattern learning and the SMTP verifier. Output is committed JSON (`startups.json`, `emails.json`, `domains.json`, `lexicon.json`).
- **AI:** WebLLM in a Web Worker, loaded only when the user clicks "Polish". It downloads about 1 GB once, then the browser caches it. pdf.js is also lazy-loaded, so the first page load is light.
- **Quality:** 73 automated tests (extraction, matching, drafting guard, AI guard, tracker, sync merge, every API route including auth, validation and limits) plus Python tests for the pipeline. CI runs all of them on every pull request.

```
Offline (Python)                         Browser (React)                                    Server (Vercel + Neon)
YC hiring sheet ─┐                       CV ─► extract (lexicon) ─► profile ──────────────► /api/workspace (Postgres)
yc-oss dataset ──┼─► build_dataset ─►    startups.json ─► match (fixed weights) ─► reasons      ▲  sync (offline-first)
YC company pages ┘                       emails.json ─► profile panel ─► Recheck domain ──────► /api/founders/:id/email (live MX)
Startup sites ───► find_emails ─────►    reasons ─► template draft ─► [WebLLM polish ─► guard] ─► letter
Cloudflare DNS ──┘ (crawl, learn, MX,    send link (to the user's own email) ─► tracker ──────────► /api/workspace/records
                    optional SMTP)
```

**Why.** The dataset is small (under 100 founders), so it ships as JSON with the site and ranking runs instantly in the browser. The server holds only what has to persist: the user's own workspace. The same matching code could run on the server unchanged. The same lexicon drives CV extraction and bio extraction, so "IIT Bombay" on a CV and "IITB" in a bio match. On-device AI is the only way to have an LLM with no keys and no cost, and it is optional, so the app works on any browser. Vercel and Neon both have free tiers and scale with usage.

## Costs

**To run today: $0 a month.**

- Hosting and API: Vercel free tier (static site plus one function).
- Database: Neon free tier (Postgres, scales to zero when idle).
- AI: $0. It runs on the user's GPU, and the model files are served from Hugging Face's CDN, not my bandwidth.
- Data: $0. Public pages and a free DNS API, refreshed by rerunning scripts.
- Email discovery: $0 (crawl, pattern learning, MX checks).

**At scale (for example 10,000 users and 50,000 founders):**

| Item | Cost |
|---|---|
| Email verification | About $10 to $25 per 1,000 founders still at "Guess", once per founder plus a refresh every few months. Under $1,250 for 50,000 founders. |
| Hosting and API | Vercel's paid tier (about $20 a month) once free limits are passed. Ranking stays in the browser, so server load is just sync. |
| Database | Neon's paid tier (tens of dollars a month). Workspaces are small JSON rows. |
| Sending | Users send from their own Gmail or Outlook, so no sending infrastructure is needed. |
| Server-side AI fallback (for devices without WebGPU) | A small open model on a shared GPU, or a cheap hosted open model: a fraction of a cent per email. |

## Limitations and trade-offs

- **38 startups, not hundreds.** I chose a real, sourced sample over a padded one. Growing it means adding more seed lists. The pipeline already handles that.
- **Most founder emails are still guesses.** 7 of 78 have real evidence (5 published, 2 pattern learned). The SMTP verifier is built and tested, but I did not run it against founders' mail servers during the assignment.
- **Pattern order is an assumption for startups.** My test set is large companies (10% at guess #1, 83% in the top 3). I would need a startup ground-truth set to tune it.
- **Extraction is lexicon-based.** It is fast, free and explainable, but it only finds schools, companies and skills in the lexicon, and it reads mentions, not meaning. The user edits the result, and the employer rule favours precision (it misses some real employers).
- **CV extraction depends on section headings.** A CV whose experience heading is unusual ("What I've done") yields no companies, and the user adds them by hand. I chose an empty field over a wrong one.
- **The AI guard checks named entities, numbers and startup names, not every claim.** A vague invented claim ("I led a team") would pass the guard. That is why the template is the default and the AI is opt-in, with an explicit accept button.
- **On-device AI needs WebGPU** (recent desktop Chrome or Edge) and a 1 GB first download. Without it, the button is disabled and the template still works.
- **The workspace link is the only credential.** There are no accounts. Anyone with the link can open that workspace, and the app says so. There is no API rate limiting yet, and no delete tombstones, so a record deleted offline on one device can come back from another.
- **No reply detection.** The user updates the status by hand.
- **Test mode is hard-coded.** Every send goes to the user's own address, by design for this assignment.
- **Some founders' YC bios are thin.** Those founders rank on company-level overlap only.

What I cut and why: sign-up and accounts (a private workspace link covers it for now), automatic sending, inbox sync and LinkedIn data. Each one adds cost, risk or terms-of-service problems, and none was needed to prove the loop works end to end.

## Beyond the product

**What I would add next, in order:**

1. **Warm paths before cold emails.** Rank not just by overlap with the founder but by who could introduce you: alumni who now work at the startup, or investors you share. A warm intro converts far better than the best cold email.
2. **Reply-aware tracking.** Read-only Gmail and Outlook access (with consent) to detect replies and bounces, auto-move the status, and suggest a follow-up written from the same facts.
3. **Outcome data as the moat.** Log which facts, subject lines and email lengths get replies (anonymised). Use that to learn the ranking weights instead of hand-setting them, and tell users "emails that lead with a shared school get 2x replies".
4. **A verified founder graph.** Verify emails once and share the result across users (cost per founder falls as users grow), refresh on a schedule, and let founders opt out or claim their profile.
5. **Founder-side product.** Let startups post roles and see a ranked, explained shortlist of candidates who already reached out. That is Proofr's B2B hiring business, fed by the B2C tool.

**How I would engineer it to scale.**

- Keep the client-first design: ranking and drafting are cheap and private on the device.
- Move the dataset into the existing Postgres with a nightly ingestion job (Python, same scripts), versioned so every fact keeps its source and date.
- Add real accounts (email magic links) on top of workspaces, plus rate limiting and delete tombstones in sync.
- Add a server-side AI fallback with the same guard, for phones and browsers without WebGPU.
- Put email verification behind a queue with per-founder caching.
- Keep every generated sentence traceable to a stored fact, which is also what makes the product auditable when it emails real people.

**Direction, if I owned it.** The product should win on trust, not volume. Cold-email tools drift toward spam, and founders learn to ignore them. I would cap sends per day, require a true shared fact in every email, show users their reply rate, and measure success by replies and intros, not emails sent. For Proofr this tool is a distribution engine: every job seeker who uses it builds a verified profile, and every reply is a hiring signal Proofr can bring to startups.
