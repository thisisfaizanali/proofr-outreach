"""Guess founder email addresses from name patterns and check that the domain has MX records.

Stdlib only. DNS lookups use Cloudflare DNS-over-HTTPS. No mail server is contacted
and no email is sent. Guesses are UNVERIFIED.

Run: py -3.12 scripts/find_emails.py              -> src/data/emails.json
     py -3.12 scripts/find_emails.py --validate   -> data/email-validation.json (aggregates only)
"""
import csv
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ROOT / "data" / "private"
MX_CACHE = PRIVATE / "cache" / "mx.json"
KNOWN = PRIVATE / "known-emails.csv"
USER_AGENT = "proofr-outreach-dataset/0.1"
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


def mx_hosts(domain, cache):
    if domain not in cache:
        url = "https://cloudflare-dns.com/dns-query?" + urlencode({"name": domain, "type": "MX"})
        req = urllib.request.Request(url, headers={"accept": "application/dns-json", "User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=30) as resp:
            answer = json.load(resp).get("Answer") or []
        hosts = []
        for a in answer:
            if a.get("type") == 15:  # MX
                host = a["data"].split()[-1].rstrip(".").lower()
                if host:  # a bare "." is a null MX
                    hosts.append(host)
        cache[domain] = hosts
        MX_CACHE.write_text(json.dumps(cache, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
    return cache[domain]


def guess_all():
    startups = json.loads((ROOT / "src" / "data" / "startups.json").read_text(encoding="utf-8"))
    cache = json.loads(MX_CACHE.read_text(encoding="utf-8")) if MX_CACHE.exists() else {}
    out = []
    for s in startups:
        for f in s["founders"]:
            domain = s["domain"]
            if not domain:
                out.append({"founderId": f["id"], "domain": "", "mx": False, "mxProvider": None,
                            "candidates": [], "best": None, "status": "no-domain"})
                continue
            hosts = mx_hosts(domain, cache)
            cands = candidates(f["name"], domain)
            out.append({
                "founderId": f["id"],
                "domain": domain,
                "mx": bool(hosts),
                "mxProvider": classify_mx(hosts),
                "candidates": cands,
                "best": cands[0]["email"] if hosts and cands else None,
                "status": "pattern-guess-mx-ok" if hosts else "no-mx",
            })
    path = ROOT / "src" / "data" / "emails.json"
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(out)} founders, {sum(g['mx'] for g in out)} with MX")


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
    validate() if "--validate" in sys.argv[1:] else guess_all()
