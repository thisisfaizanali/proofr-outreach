# Proofr Outreach: Methodology

A cold-emailing tool for reaching founders of Indian startups, built from the Proofr brief with Mapped (mpped.com) as the reference.

- Tool: LIVE_URL
- Code: https://github.com/thisisfaizanali/proofr-outreach

## Approach

**The problem as I understood it.** A job seeker wants to reach the founders of startups they would actually like to work at, with an email that is personal and true. Mapped does this for investment banking: it takes your background, finds people, ranks them by what you share, and writes the email. The brief asks for the same loop for Indian startups, on a database I source myself, with no paid APIs.

**What I built.** A browser app with three steps:

1. **Background.** Upload a CV (PDF or text) or paste it. The app extracts education, companies and skills with a shared lexicon, then you edit the result and add interests, the roles you want, cities and one line about yourself.
2. **People.** 78 founders at 38 India-based YC startups, ranked by overlap with you. Every match shows its reasons as chips ("IIT Delhi", "Ex-Razorpay", "Fintech", "Bengaluru", "Hiring"). A profile panel shows the founder's background, the company, the open role and the guessed email.
3. **Outreach.** One click drafts a short email built only from the match reasons and your own profile. You edit it, then send it through Gmail or your mail app. In this demo the To address is always your own email. A tracker keeps every record with a status (Draft, Sent, Replied, Follow-up, Closed), notes, history and a "follow-up due" flag 5 days after sending.

Optional: "Polish with on-device AI" rewrites the draft with an open-source model running in your browser, and a guard rejects the rewrite if it adds any claim that was not already true.

**From a minimal brief to a product.** I used Mapped first and wrote down the core loop: profile, find, rank, explain, write, send, track. Then I decided what to build by asking what makes the loop trustworthy, not what makes it impressive:

- The ranking has to explain itself, so every point of score is a sentence that is true ("You both studied at IIT Delhi.").
- The email may only use those sentences. That single rule is what keeps the emails personal and honest.
- The whole thing has to run for free, so it is a static site with the data shipped as JSON and the AI on the user's own device.

I built it in six small milestones (data, background, matching, email and tracker, AI polish, polish and docs), each one a reviewed pull request with tests.

## Data sourcing

**Pool: 38 startups and 78 founders, all YC-backed, all with a real link to India.**

- **Seed list.** I started from a public list of about 1,000 YC startups with public hiring leads (checked 3 Nov 2026). 41 rows had an India role location.
- **Tier 1, from the hiring list (27 startups).** I matched each row to the open yc-oss dataset (MIT licensed mirror of the YC directory) and kept a company only if it has an Indian location or the open role is in a named Indian city. I dropped 14 whose only India link was a multi-country "Remote (... IN ...)" listing, because a founder in San Francisco hiring "remote, 25 countries" is not an Indian startup.
- **Tier 2, top-up (11 startups).** From yc-oss: active, marked hiring, headquartered in India, batch 2022 or later. That is every company that qualified. I did not pad the list.
- **Founders.** Each founder's name, title, short bio and LinkedIn link come from the company's public YC page. YC's robots.txt allows these pages. I fetched them one at a time, 2 seconds apart, with a named user agent, and cached every page so nothing is fetched twice. I did not scrape LinkedIn, because that is against its terms.
- **Facts from bios.** Education and past employers are extracted from the bio with a hand-built lexicon (85 institutions, 112 companies, 102 skills). A past employer counts only with an employment cue such as "ex-", "previously", "worked at" or "joined" in the 4 words before it. Without that rule, "backed by Coinbase" became "worked at Coinbase", which would have put a false claim in an email. The rule removed 3 false employers and missed 4 real ones. I chose precision.
- **No fabrication.** Every field comes from the sheet, yc-oss or the YC page. If a source does not say it, the field is empty.

**Why these are startups I would want to work at.** They are funded by a top accelerator, they are actively hiring, they are in India or hiring in Indian cities, and they are early enough (mostly 2022 to 2026 batches, small teams) that one person's work is visible. The mix leans to B2B software (15), fintech (11) and industrial or robotics (5), which matches the roles I am looking for.

The pipeline is two standard-library Python scripts (`scripts/build_dataset.py`, `scripts/find_emails.py`). They rerun in seconds from cache and produce byte-identical output.

## Email-finding method

**1. Guess.** For each founder I generate the common address patterns at the company domain, in this order: `first@`, `first.last@`, `firstlast@`, `flast@`, `f.last@`, `first_last@`, `last@`. Names are normalized (accents removed, middle names skipped).

**2. Check the domain.** A DNS MX lookup over DNS-over-HTTPS (Cloudflare, free) confirms the domain accepts mail and tells me the provider. All 78 founder domains have MX records: 76 Google Workspace, 2 Microsoft 365.

**3. Measure the guesser.** I tested it on a private list of 87 real, known work addresses (people I have contacted before, mostly at larger companies). The raw list never leaves my machine. Only these totals are in the repo:

| Measure | Result |
|---|---|
| Right address is guess #1 | 10% |
| Right address in the top 3 | 83% |
| Right address anywhere in the list | 86% |
| Most common pattern | `first.last` (58 of 75 hits) |

At large companies `first.last` dominates. At small startups, founders typically use `first@`, so I keep `first@` as the top guess and the app always shows the top 3. I state this as an assumption, not a measurement: the test set is not startups.

**4. Verify before sending (not done in the demo).** I deliberately did not probe mail servers (SMTP RCPT checks). That would touch real founders' mail servers, it is unreliable from home connections, and the brief says not to contact founders. At real scale I would verify each guess with a verification API, stopping at the first address that comes back valid, and only send to "valid". Catch-all and unknown results would go to manual review or a LinkedIn message instead.

**Cost per 1,000 founders** (2026 list prices; confirm on vendor pages before buying):

| Method | Cost per 1,000 founders | Notes |
|---|---|---|
| My method: patterns + MX check | $0 | Domain-level check only, so addresses stay "unverified" |
| Patterns + NeverBounce (about $8 per 1,000 checks) | about $15 to $24 | About 2 to 3 checks per founder, stop at first valid |
| Patterns + ZeroBounce (about $6.50 to $13 per 1,000 checks) | about $13 to $39 | Depends on volume tier |
| Hunter Email Finder (Starter $49 for 2,000 credits, Growth $149 for 10,000) | about $15 to $25 | Finder and verifier in one tool |

Finding the founders themselves costs $0 (public YC pages). My recommendation at scale: patterns first, then a verification API, which lands at roughly **$15 to $25 per 1,000 founders**.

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
- **Free data and tools:** YC company pages, the yc-oss dataset (MIT), Cloudflare DNS-over-HTTPS, pdf.js (CV parsing in the browser), Vercel free tier (hosting), GitHub.

## Tech stack and architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4. Tested with Vitest (50+ tests) and linted with oxlint.
- **Data pipeline:** Python 3.12, standard library only, run offline. Output is committed JSON (`src/data/startups.json`, `emails.json`, `lexicon.json`).
- **Storage:** the browser's localStorage (profile and outreach records). No accounts, no database.
- **AI:** WebLLM in a Web Worker, loaded only when the user clicks "Polish". It downloads about 1 GB once, then the browser caches it. pdf.js is also lazy-loaded, so the first page load is light.
- **Hosting:** static files on Vercel.

```
Offline (Python)                       Browser (static site)
YC hiring sheet ─┐                     CV (PDF/text) ─► extract (lexicon) ─► profile
yc-oss dataset ──┼─► build_dataset ─►  startups.json ─► match (fixed weights) ─► ranked founders + reasons
YC company pages ┘                     emails.json   ─► profile panel (top 3 guesses)
Cloudflare DNS ───► find_emails ─────► reasons ─► template draft ─► [optional WebLLM polish ─► guard] ─► editor
                                       send link (to the user's own email) ─► tracker (localStorage)
```

**Why.** A static site has no server to pay for, secure or keep alive, and it is trivial to host. Shipping a curated dataset as JSON beats a live database at this size (under 100 founders). The same lexicon drives CV extraction and bio extraction, so "IIT Bombay" on a CV and "IITB" in a bio match. On-device AI is the only way to have an LLM with no keys and no cost, and it is optional, so the app works on any browser.

## Costs

**To run today: $0 a month.**

- Hosting: Vercel free tier (static files).
- AI: $0. It runs on the user's GPU, and the model files are served from Hugging Face's CDN, not my bandwidth.
- Data: $0. Public pages and a free DNS API, refreshed by rerunning two scripts.
- Email verification: $0 in the demo (domain check only).

**At scale (for example 10,000 users and 50,000 founders):**

| Item | Cost |
|---|---|
| Email verification | About $15 to $25 per 1,000 founders, once per founder plus a refresh every few months. About $750 to $1,250 for 50,000 founders. |
| Hosting | Still about $0 to $20 a month while the app stays static. |
| Sending | Users send from their own Gmail or Outlook, so no sending infrastructure is needed. |
| Backend (when added for accounts and sync) | A small Postgres (Supabase or Neon free tiers, then about $25 a month). |
| Server-side AI fallback (for devices without WebGPU) | A small open model on a shared GPU, or a cheap hosted open model: a fraction of a cent per email. |

## Limitations and trade-offs

- **38 startups, not hundreds.** I chose a real, sourced sample over a padded one. Growing it means adding more seed lists. The pipeline already handles that.
- **Emails are unverified guesses.** Only the domain is checked. I chose not to probe mail servers during the assignment.
- **Pattern order is an assumption for startups.** My test set is large companies (10% at guess #1, 83% in the top 3). I would need a startup ground-truth set to tune it.
- **Extraction is lexicon-based.** It is fast, free and explainable, but it only finds schools, companies and skills in the lexicon, and it reads mentions, not meaning. The user edits the result, and the employer rule favours precision (it misses some real employers).
- **The AI guard checks named entities, numbers and startup names, not every claim.** A vague invented claim ("I led a team") would pass the guard. That is why the template is the default and the AI is opt-in, with an explicit accept button.
- **On-device AI needs WebGPU** (recent desktop Chrome or Edge) and a 1 GB first download. Without it, the button is disabled and the template still works.
- **Local storage only.** There are no accounts, and data stays in one browser. There is no reply detection: the user updates the status.
- **Test mode is hard-coded.** Every send goes to the user's own address, by design for this assignment.
- **Some founders' YC bios are thin.** Those founders rank on company-level overlap only.

What I cut and why: sign-up and accounts, a backend database, automatic sending, inbox sync and LinkedIn data. Each one adds cost, risk or terms-of-service problems, and none was needed to prove the loop works end to end.

## Beyond the product

**What I would add next, in order:**

1. **Warm paths before cold emails.** Rank not just by overlap with the founder but by who could introduce you: alumni who now work at the startup, or investors you share. A warm intro converts far better than the best cold email.
2. **Reply-aware tracking.** Read-only Gmail and Outlook access (with consent) to detect replies and bounces, auto-move the status, and suggest a follow-up written from the same facts.
3. **Outcome data as the moat.** Log which facts, subject lines and email lengths get replies (anonymised). Use that to learn the ranking weights instead of hand-setting them, and tell users "emails that lead with a shared school get 2x replies".
4. **A verified founder graph.** Verify emails once and share the result across users (cost per founder falls as users grow), refresh on a schedule, and let founders opt out or claim their profile.
5. **Founder-side product.** Let startups post roles and see a ranked, explained shortlist of candidates who already reached out. That is Proofr's B2B hiring business, fed by the B2C tool.

**How I would engineer it to scale.**

- Keep the client-first design: ranking and drafting are cheap and private on the device.
- Move the dataset to Postgres with a nightly ingestion job (Python, same scripts), versioned so every fact keeps its source and date.
- Add a server-side AI fallback with the same guard, for phones and browsers without WebGPU.
- Put email verification behind a queue with per-founder caching.
- Keep every generated sentence traceable to a stored fact, which is also what makes the product auditable when it emails real people.

**Direction, if I owned it.** The product should win on trust, not volume. Cold-email tools drift toward spam, and founders learn to ignore them. I would cap sends per day, require a true shared fact in every email, show users their reply rate, and measure success by replies and intros, not emails sent. For Proofr this tool is a distribution engine: every job seeker who uses it builds a verified profile, and every reply is a hiring signal Proofr can bring to startups.
