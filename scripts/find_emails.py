"""Find founder email addresses: published on the startup's own site, learned per-domain patterns,
and name-pattern guesses, each with a confidence status. No email is ever sent.

Stdlib only. DNS lookups use Cloudflare DNS-over-HTTPS.

Run: py -3.12 scripts/find_emails.py              -> src/data/emails.json, src/data/domains.json,
                                                      data/email-discovery.json (reads the caches)
     py -3.12 scripts/find_emails.py --crawl      -> fetch public pages into data/private/cache/site/
     py -3.12 scripts/find_emails.py --smtp       -> OPT-IN: ask each domain's mail server whether it accepts the
                                                      candidates (RCPT only, never DATA), cached in cache/smtp.json
     py -3.12 scripts/find_emails.py --validate   -> data/email-validation.json (aggregates only)
"""
import csv
import hashlib
import html
import http.client
import json
import random
import re
import smtplib
import socket
import string
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import urllib.robotparser
from pathlib import Path
from urllib.parse import unquote, urldefrag, urljoin, urlencode, urlparse

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ROOT / "data" / "private"
MX_CACHE = PRIVATE / "cache" / "mx.json"
SMTP_CACHE = PRIVATE / "cache" / "smtp.json"
KNOWN = PRIVATE / "known-emails.csv"
SITE = PRIVATE / "cache" / "site"
USER_AGENT = "proofr-outreach-dataset/0.1"
MIN_DELAY = 2.0  # seconds between requests to the same host
TIMEOUT = 20
MAX_PAGES = 12
MAX_BYTES = 2_000_000
HTML_TYPES = ("text/html", "application/xhtml+xml")
CRAWL_PATHS = ["/about", "/about-us", "/team", "/company", "/contact", "/contact-us", "/careers",
               "/jobs", "/press", "/privacy", "/privacy-policy", "/terms"]
LINK_RX = re.compile(r"about|team|contact|career|press|founder", re.I)
ROLE_LOCALS = {
    "hello", "hi", "info", "contact", "support", "help", "careers", "jobs", "hiring", "hr", "team",
    "founders", "founder", "press", "media", "sales", "admin", "privacy", "legal", "security", "billing",
    "partnerships", "partners", "business", "care", "ops", "grievance", "compliance", "dpo", "noreply",
    "no-reply",
}
PROVIDER_LABEL = {"google": "Google Workspace", "microsoft": "Microsoft 365", "zoho": "Zoho Mail", "other": "a custom mail server"}
PATTERNS = ["first", "first.last", "firstlast", "flast", "f.last", "first_last", "last"]
FREE = re.compile(r"^(gmail|googlemail|yahoo|hotmail)\.|^outlook\.com$")
NOT_PERSON = re.compile(r"\b(recruit\w*|team|loops?|hiring|careers?|jobs|talent|hr|support|info)\b", re.I)


def split_name(name):
    """(first, last). last is None for single-token names."""
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    tokens = [t for t in (re.sub(r"[^a-z]", "", w) for w in ascii_name.split()) if t]
    if not tokens:
        return None, None
    return tokens[0], (tokens[-1] if len(tokens) > 1 else None)


def candidates(name, domain):
    first, last = split_name(name)
    if not first:
        return []
    forms = {
        "first": first,
        "first.last": last and f"{first}.{last}",
        "firstlast": last and f"{first}{last}",
        "flast": last and f"{first[0]}{last}",
        "f.last": last and f"{first[0]}.{last}",
        "first_last": last and f"{first}_{last}",
        "last": last,
    }
    return [{"email": f"{forms[p]}@{domain}", "pattern": p} for p in PATTERNS if forms[p]]


def classify_mx(hosts):
    joined = " ".join(h.lower() for h in hosts)
    if "google" in joined:  # also matches googlemail
        return "google"
    if "outlook" in joined:  # also matches protection.outlook
        return "microsoft"
    if "zoho" in joined:
        return "zoho"
    return "other" if hosts else None


def parse_mx(answer):
    """[(preference, host)] sorted by preference. A bare '.' (null MX) is dropped."""
    out = []
    for a in answer:
        if a.get("type") == 15:  # MX
            pref, _, host = a["data"].partition(" ")
            host = host.strip().rstrip(".").lower()
            if host:
                out.append((int(pref), host))
    return sorted(out)


def doh_mx(domain):
    url = "https://cloudflare-dns.com/dns-query?" + urlencode({"name": domain, "type": "MX"})
    req = urllib.request.Request(url, headers={"accept": "application/dns-json", "User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return parse_mx(json.load(resp).get("Answer") or [])


def mx_hosts(domain, cache):
    if domain not in cache:
        cache[domain] = [h for _, h in doh_mx(domain)]
        MX_CACHE.write_text(json.dumps(cache, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
    return cache[domain]


# ---------- crawl: public pages of each startup's own site, cached on disk ----------

_last_request = {}


def http_get(url, html_only=True):
    """One GET. Returns a plain record; the body is kept only for HTML (or anything if html_only is False)."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"})
    rec = {"url": url, "final": url, "status": 0, "type": None, "text": None, "error": None}
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            rec.update(final=resp.geturl(), status=resp.status, type=resp.headers.get_content_type())
            if rec["type"] in HTML_TYPES or not html_only:
                rec["text"] = resp.read(MAX_BYTES).decode(resp.headers.get_content_charset() or "utf-8", "replace")
    except urllib.error.HTTPError as e:
        rec["status"] = e.code
    except (OSError, http.client.HTTPException, ValueError, LookupError) as e:
        rec["error"] = f"{type(e).__name__}: {e}"[:200]
    return rec


def page_path(domain, url):
    return SITE / domain / (hashlib.sha1(url.encode()).hexdigest()[:16] + ".json")


def cached_get(domain, url, get, html_only=True):
    """Cached response for url. A cached page is never refetched; a live fetch waits MIN_DELAY per host."""
    path = page_path(domain, url)
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    wait = MIN_DELAY - (time.monotonic() - _last_request.get(domain, 0.0))
    if wait > 0:
        time.sleep(wait)
    rec = get(url, html_only)
    _last_request[domain] = time.monotonic()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rec, indent=1), encoding="utf-8", newline="\n")
    return rec


def same_site(url, domain):
    host = urlparse(url).hostname or ""
    return host == domain or host.endswith("." + domain)


def homepage_links(text, base, domain):
    """Up to 3 same-host links whose href mentions about/team/contact/career/press/founder."""
    out = []
    for href in re.findall(r"""href=["']([^"']+)["']""", html.unescape(text)):
        if href.startswith(("mailto:", "tel:", "javascript:", "#")):
            continue
        url = urldefrag(urljoin(base, href))[0]
        parsed = urlparse(url)
        if parsed.scheme in ("http", "https") and same_site(url, domain) and LINK_RX.search(parsed.path) \
                and not re.search(r"\.(png|jpe?g|gif|svg|webp|pdf|css|js|ico|zip)$", parsed.path, re.I) \
                and url.rstrip("/") not in out:
            out.append(url.rstrip("/"))
    return out[:3]


def crawl_domain(domain, get=http_get):
    """Fetch the homepage, up to 3 about/team/contact links from it, then the fixed paths, at most MAX_PAGES.
    Respects robots.txt. Writes <cache>/site/<domain>/_summary.json."""
    base = f"https://{domain}"
    robots = urllib.robotparser.RobotFileParser()
    rec = cached_get(domain, base + "/robots.txt", get, html_only=False)
    robots.parse(rec["text"].splitlines() if rec["status"] == 200 and rec["text"] else [])  # not fetchable = allowed
    pages, blocked, seen = [], [], set()

    def visit(url):
        key = url.rstrip("/")
        if key in seen or len(pages) >= MAX_PAGES:
            return None
        seen.add(key)
        if not robots.can_fetch(USER_AGENT, url):
            blocked.append(url)
            return None
        pages.append(url)
        return cached_get(domain, url, get)

    home = visit(base + "/")
    links = homepage_links(home["text"], home["final"], domain) if home and home["text"] else []
    for url in links + [base + p for p in CRAWL_PATHS]:
        visit(url)
    SITE.joinpath(domain).mkdir(parents=True, exist_ok=True)
    (SITE / domain / "_summary.json").write_text(
        json.dumps({"pages": pages, "blocked": blocked}, indent=1), encoding="utf-8", newline="\n")
    return pages, blocked


# ---------- extraction and classification (pure) ----------

EMAIL_RX = re.compile(r"(?<![A-Za-z0-9._%+-])[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}")
CF_RX = re.compile(r"""data-cfemail=["']([0-9a-fA-F]+)["']|/cdn-cgi/l/email-protection#([0-9a-fA-F]+)""")
DOT = r"\s*[\[\(]\s*dot\s*[\]\)]\s*"
AT_RX = re.compile(
    r"([A-Za-z0-9._%+-]+)\s*[\[\(]\s*at\s*[\]\)]\s*((?:[A-Za-z0-9-]+(?:" + DOT + r"|\.))+[A-Za-z]{2,})", re.I)


def cf_decode(hexstr):
    """Cloudflare email protection: first byte is the XOR key for the rest."""
    try:
        raw = bytes.fromhex(hexstr)
        return bytes(b ^ raw[0] for b in raw[1:]).decode("utf-8", "replace")
    except (ValueError, IndexError):
        return ""


def extract_emails(raw, domain):
    """Addresses at `domain` or a subdomain: plain text, mailto: links, Cloudflare-obfuscated, 'name [at] x [dot] com'."""
    text = html.unescape(raw)
    texts = [text]
    texts += [unquote(m) for m in re.findall(r"""mailto:([^"'<>?\s]+)""", text, re.I)]
    texts += [cf_decode(a or b) for a, b in CF_RX.findall(text)]
    texts += [f"{m.group(1)}@" + re.sub(DOT, ".", m.group(2), flags=re.I) for m in AT_RX.finditer(text)]
    found = {e.lower() for t in texts for e in EMAIL_RX.findall(t)}
    return sorted(e for e in found if same_site("//" + e.split("@")[1], domain))


def email_kind(email):
    return "role" if email.split("@")[0] in ROLE_LOCALS else "personal"


def pattern_of(local, name):
    """The first pattern whose candidate local part for `name` equals `local`, else None."""
    for c in candidates(name, "x.invalid"):
        if c["email"].split("@")[0] == local:
            return c["pattern"]
    return None


def learn(founders, found, domain):
    """founders: [{id, name}]; found: {email: source url}. Returns (published, learned):
    published {founderId: (email, source)}; learned (pattern, source) or None.
    An address that fits more than one founder is ambiguous and ignored."""
    published, votes = {}, {}
    for email, src in found.items():
        if email_kind(email) != "personal":
            continue
        local = email.split("@")[0]
        hits = [(f, pattern_of(local, f["name"])) for f in founders]
        hits = [(f, p) for f, p in hits if p]
        if len(hits) != 1:
            continue
        f, p = hits[0]
        votes.setdefault(p, []).append(src)
        if any(c["email"] == email for c in candidates(f["name"], domain)):
            published.setdefault(f["id"], (email, src))
    learned = None
    if votes:
        p = max(votes, key=lambda k: (len(votes[k]), -PATTERNS.index(k)))
        learned = (p, votes[p][0])
    return published, learned


def committed_emails(found, founder_emails):
    """What may be written to the committed domains.json: role addresses and founders' own addresses.
    Other people's personal addresses are only counted. Returns (emails, otherPersonalCount)."""
    keep = {e: src for e, src in found.items() if email_kind(e) == "role" or e in founder_emails}
    rows = sorted(({"email": e, "kind": email_kind(e), "source": src} for e, src in keep.items()),
                  key=lambda d: (d["kind"] != "role", d["email"]))
    return rows, len(found) - len(keep)


def make_guess(f, domain, hosts, published, learned, rec=None):
    """One EmailGuess. published: (email, src) | None; learned: (pattern, src) | None;
    rec: this domain's cached SMTP record | None."""
    base = {"founderId": f["id"], "domain": domain or "", "mx": bool(hosts), "mxProvider": classify_mx(hosts)}
    if not domain:
        return {**base, "candidates": [], "best": None, "status": "no-domain",
                "evidence": "No company website, so there is no domain to guess from.", "sources": []}
    cands = candidates(f["name"], domain)
    lead = published[0] if published else None
    if lead:
        cands.sort(key=lambda c: c["email"] != lead)
    elif learned:
        cands.sort(key=lambda c: c["pattern"] != learned[0])
    marks = {r["email"]: r["result"] for r in ((rec or {}).get("founders") or {}).get(f["id"], [])}
    cands = [{**c, "smtp": marks.get(c["email"])} for c in cands]
    accepted = next((c["email"] for c in cands if c["smtp"] == "accepted"), None) if rec and rec.get("catchAll") is False else None
    if accepted:
        cands.sort(key=lambda c: c["email"] != accepted)
        status, best, sources = "verified", accepted, [published[1]] if published else []
        evidence = "The mail server accepted this address. Checked over SMTP; no email was sent."
    elif published:
        status, best, sources = "published", published[0], [published[1]]
        evidence = f"Published on {published[1]}."
    elif learned and cands and cands[0]["pattern"] == learned[0]:
        status, best, sources = "pattern-learned", cands[0]["email"], [learned[1]]
        evidence = f"Learned the {learned[0]} pattern from an address published on {learned[1]}."
    elif rec and rec.get("catchAll") is True:
        status, best, sources = "catch-all", cands[0]["email"] if cands else None, []
        evidence = "The domain accepts mail for any address, so this guess cannot be verified."
    elif not hosts:
        status, best, sources = "no-mx", None, []
        evidence = "The domain has no mail server, so mail cannot be delivered."
    else:
        status, best, sources = "guess", (cands[0]["email"] if cands else None), []
        evidence = f"Pattern guess. The domain accepts mail ({PROVIDER_LABEL[classify_mx(hosts)]})."
        if marks and set(marks.values()) == {"rejected"}:
            evidence += " The mail server rejected every address it was asked about."
    return {**base, "candidates": cands, "best": best, "status": status, "evidence": evidence, "sources": sources}


def load_site(domain):
    """What the crawl cache holds for a domain, or None when it was never crawled."""
    summary = SITE / domain / "_summary.json"
    if not summary.exists():
        return None
    meta = json.loads(summary.read_text(encoding="utf-8"))
    found, ok = {}, 0
    for url in meta["pages"]:
        rec = json.loads(page_path(domain, url).read_text(encoding="utf-8"))
        if rec["text"] and same_site(rec["final"], domain):
            ok += 1
            for e in extract_emails(rec["text"], domain):
                found.setdefault(e, rec["final"])
    return {"found": found, "pages": len(meta["pages"]), "ok": ok, "blocked": len(meta["blocked"])}


def crawl_all():
    startups = json.loads((ROOT / "src" / "data" / "startups.json").read_text(encoding="utf-8"))
    for domain in sorted({s["domain"] for s in startups if s["domain"]}):
        pages, blocked = crawl_domain(domain)
        site = load_site(domain)
        print(f"{domain}: {site['ok']}/{len(pages)} pages ok, {len(blocked)} robots-blocked, {len(site['found'])} addresses")


# ---------- SMTP: ask the mail server if a mailbox exists. RCPT only, never DATA, nothing is sent ----------

SMTP_ACCEPT, SMTP_REJECT = (250, 251), (550, 551, 553)
SMTP_GAP = 5  # seconds between domains
MAX_RCPT, MAX_PER_FOUNDER = 12, 4


def load_smtp():
    return json.loads(SMTP_CACHE.read_text(encoding="utf-8")) if SMTP_CACHE.exists() else {}


def _msg(m):
    return (m.decode("utf-8", "replace") if isinstance(m, bytes) else str(m))[:200]


def probe_domain(domain, host, founders, smtp_cls=smtplib.SMTP):
    """One connection to `host`. founders: [{id, emails}] in candidate order. Returns the cache record:
    {status: ok|blocked, host, catchAll: bool|None, message, founders: {id: [{email, result}]}}.
    A random address is tried first; if it is accepted the domain is catch-all and nothing else is tested."""
    rec = {"status": "ok", "host": host, "catchAll": None, "message": None, "founders": {}}

    def blocked(msg):
        rec.update(status="blocked", message=_msg(msg))
        return rec

    try:
        s = smtp_cls(host=host, port=25, timeout=20, local_hostname=socket.getfqdn())
    except (OSError, smtplib.SMTPException) as e:
        return blocked(e)
    try:
        code, msg = s.ehlo()
        if code >= 400:
            code, msg = s.helo()
        if code >= 400:
            return blocked(msg)
        code, msg = s.mail("")  # null sender
        if code != 250:
            return blocked(msg)
        probe = "".join(random.choices(string.ascii_lowercase + string.digits, k=16))
        code, msg = s.rcpt(f"{probe}@{domain}")
        used = 1
        if code in SMTP_ACCEPT:
            rec["catchAll"] = True
            return rec
        if code in SMTP_REJECT:
            rec["catchAll"] = False
        elif code >= 500:  # policy or blocklist answer
            return blocked(msg)
        else:  # 4xx: cannot tell, test nothing
            return rec
        for i, f in enumerate(founders):
            if used >= MAX_RCPT:
                break
            if i:
                s.rset()
                code, msg = s.mail("")
                if code != 250:
                    break
            results = rec["founders"].setdefault(f["id"], [])
            for email in f["emails"][:MAX_PER_FOUNDER]:
                if used >= MAX_RCPT:
                    break
                code, _ = s.rcpt(email)
                used += 1
                r = "accepted" if code in SMTP_ACCEPT else "rejected" if code in SMTP_REJECT else "unknown"
                results.append({"email": email, "result": r})
                if r == "accepted":
                    break
    except (OSError, smtplib.SMTPException) as e:  # connection lost: keep what we learned
        rec["message"] = _msg(e)
    finally:
        try:
            s.quit()
        except (OSError, smtplib.SMTPException):
            pass
    return rec


def smtp_all(smtp_cls=smtplib.SMTP, lookup=doh_mx, sleep=time.sleep):
    guess_all()  # candidates in their current order, reordered by what the crawl found
    by_domain = {}
    for g in json.loads((ROOT / "src" / "data" / "emails.json").read_text(encoding="utf-8")):
        if g["mx"]:
            by_domain.setdefault(g["domain"], []).append(
                {"id": g["founderId"], "emails": [c["email"] for c in g["candidates"]]})
    cache, first = load_smtp(), True
    for domain, founders in by_domain.items():
        if domain in cache:  # never probe a domain twice
            continue
        mx = lookup(domain)
        if not mx:
            continue
        if not first:
            sleep(SMTP_GAP)
        first = False
        cache[domain] = probe_domain(domain, mx[0][1], founders, smtp_cls)
        SMTP_CACHE.write_text(json.dumps(cache, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
        print(f"{domain}: {cache[domain]['status']}, catch-all {cache[domain]['catchAll']}")
    guess_all()


# ---------- build the output files from the caches ----------

def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def guess_all():
    startups = json.loads((ROOT / "src" / "data" / "startups.json").read_text(encoding="utf-8"))
    cache = json.loads(MX_CACHE.read_text(encoding="utf-8")) if MX_CACHE.exists() else {}
    smtp = load_smtp()
    out, domains, agg = [], [], {"crawled": 0, "pages": 0, "ok": 0, "blocked": 0, "role": 0, "personal": 0}
    for s in startups:
        domain = s["domain"]
        hosts = mx_hosts(domain, cache) if domain else []
        site = load_site(domain) if domain else None
        found = site["found"] if site else {}
        published, learned = learn(s["founders"], found, domain) if domain else ({}, None)
        for f in s["founders"]:
            out.append(make_guess(f, domain, hosts, published.get(f["id"]), learned, smtp.get(domain)))
        if domain:
            kept, other = committed_emails(found, {e for e, _ in published.values()})
            domains.append({
                "startupId": s["id"], "domain": domain,
                "emails": kept,
                "otherPersonalCount": other,
                "learnedPattern": learned[0] if learned else None,
                "catchAll": smtp[domain]["catchAll"] if domain in smtp else None,
                "smtp": smtp[domain]["status"] if domain in smtp else "not-run",
            })
        if site:
            agg["crawled"] += 1
            agg["pages"] += site["pages"]
            agg["ok"] += site["ok"]
            agg["blocked"] += site["blocked"]
            for e in found:
                agg[email_kind(e)] += 1
    by_status = {}
    for g in out:
        by_status[g["status"]] = by_status.get(g["status"], 0) + 1
    write_json(ROOT / "src" / "data" / "emails.json", out)
    write_json(ROOT / "src" / "data" / "domains.json", domains)
    write_json(ROOT / "data" / "email-discovery.json", {
        "domainsCrawled": agg["crawled"],
        "pagesRequested": agg["pages"],
        "pagesWithHtml": agg["ok"],
        "robotsBlocked": agg["blocked"],
        "addressesFound": {"role": agg["role"], "personal": agg["personal"]},
        "foundersByStatus": dict(sorted(by_status.items())),
        "catchAllDomains": sum(1 for r in smtp.values() if r["catchAll"] is True),
        "smtp": {"stage": "not-run"} if not smtp else {
            "stage": "run", "domainsProbed": len(smtp),
            "ok": sum(1 for r in smtp.values() if r["status"] == "ok"),
            "blocked": sum(1 for r in smtp.values() if r["status"] == "blocked")},
    })
    print(f"{len(out)} founders, {sum(g['mx'] for g in out)} with MX, statuses {by_status}")


def validate():
    if not KNOWN.exists():
        sys.exit(f"missing {KNOWN}: place the private known-emails CSV there first")
    with KNOWN.open(encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))
    skipped = {"no_email": 0, "free_provider": 0, "not_a_person": 0}
    ranks, freq = [], {}
    for r in rows:
        email = (r.get("Email") or "").strip().lower()
        contact = (r.get("Contact") or "").strip()
        if "@" not in email or " " in email or "," in email:
            skipped["no_email"] += 1
        elif FREE.search(email.split("@")[1]):
            skipped["free_provider"] += 1
        elif not split_name(contact)[0] or NOT_PERSON.search(contact):
            skipped["not_a_person"] += 1
        else:
            cands = candidates(contact, email.split("@")[1])
            hit = next((i for i, c in enumerate(cands) if c["email"] == email), None)
            ranks.append(None if hit is None else hit + 1)
            if hit is not None:
                freq[cands[hit]["pattern"]] = freq.get(cands[hit]["pattern"], 0) + 1
    used = len(ranks)

    def stat(n):
        return {"count": n, "rate": round(n / used, 3) if used else 0}

    result = {
        "rows_total": len(rows),
        "rows_used": used,
        "rows_skipped_by_reason": skipped,
        "hit_at_1": stat(sum(1 for k in ranks if k == 1)),
        "hit_at_3": stat(sum(1 for k in ranks if k is not None and k <= 3)),
        "hit_any": stat(sum(1 for k in ranks if k is not None)),
        "pattern_frequency": dict(sorted(freq.items(), key=lambda kv: -kv[1])),
        "unmatched_count": sum(1 for k in ranks if k is None),
        "note": "The test set is mostly large companies, not startups, so these rates are likely higher than startup rates.",
    }
    path = ROOT / "data" / "email-validation.json"
    path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    args = sys.argv[1:]
    validate() if "--validate" in args else crawl_all() if "--crawl" in args else smtp_all() if "--smtp" in args else guess_all()
