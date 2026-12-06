"""Build src/data/startups.json: India-based YC startups (tier 1 from the hiring sheet,
tier 2 topped up from yc-oss), enriched with public YC company pages.

Stdlib only. Raw downloads and caches live in data/private/ (gitignored).
Run: py -3.12 scripts/build_dataset.py
"""
import csv
import html
import json
import re
import time
import unicodedata
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ROOT / "data" / "private"
CACHE = PRIVATE / "cache"
SHEET_URL = (
    "https://docs.google.com/spreadsheets/d/1TnDrhKbS8I5USY8ZZdXIC7v6tj4lwfmowguB44M_YR8"
    "/export?format=csv&gid=435945444"
)
OSS_URL = "https://yc-oss.github.io/api/companies/all.json"
USER_AGENT = "proofr-outreach-dataset/0.1"
MIN_DELAY = 2.0
TARGET = 50
INDIA_RX = re.compile(
    r"\bIN\b|India|Bengaluru|Bangalore|Mumbai|Delhi|Gurugram|Gurgaon|Noida|Pune|Hyderabad|Chennai"
)

CITY_RX = re.compile(r"Bengaluru|Bangalore|Mumbai|Delhi|Gurugram|Gurgaon|Noida|Pune|Hyderabad|Chennai")

_last_request = 0.0
requests_made = 0


def fetch(url, path):
    """Return the text at url, cached at path. Never refetches a cached file."""
    global _last_request, requests_made
    if path.exists():
        return path.read_text(encoding="utf-8")
    wait = MIN_DELAY - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp:
        body = resp.read().decode("utf-8")
    _last_request = time.monotonic()
    requests_made += 1
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(body, encoding="utf-8", newline="")
    return body


LOGO_DIR = ROOT / "public" / "logos"
LOGO_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg"}


def fetch_logo(slug, url):
    """Download a small logo once into public/logos/<slug>.<ext>. Returns '/logos/<slug>.<ext>' or None."""
    global _last_request, requests_made
    if not url:
        return None
    for have in sorted(LOGO_DIR.glob(f"{slug}.*")):
        return f"/logos/{have.name}"
    wait = MIN_DELAY - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body, ctype = resp.read(), resp.headers.get_content_type()
    except OSError:
        return None
    finally:
        _last_request = time.monotonic()
        requests_made += 1
    ext = Path(urlparse(url).path).suffix.lower().lstrip(".").replace("jpeg", "jpg")
    if ext not in LOGO_TYPES.values():
        ext = LOGO_TYPES.get(ctype)
    if not ext:
        return None
    LOGO_DIR.mkdir(parents=True, exist_ok=True)
    (LOGO_DIR / f"{slug}.{ext}").write_bytes(body)
    return f"/logos/{slug}.{ext}"


def fix_mojibake(s):
    """Repair text decoded as cp1252 when it round-trips. Also swaps em dashes for hyphens (repo style)."""
    if not isinstance(s, str):
        return s
    try:
        s = s.encode("cp1252").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    return s.replace("\u2014", "-")


def kebab(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def domain_of(url):
    if not url:
        return None
    host = urlparse(url if "//" in url else "//" + url).hostname
    return host.removeprefix("www.") if host else None


def extract(text, entries):
    """Names of lexicon entries with any alias as a whole word (case-insensitive).
    Whole word = not touching a letter or digit, so 'IIT B' never matches inside 'IIT Bombay'."""
    found = []
    for e in entries:
        for alias in e["aliases"]:
            pat = r"(?<![A-Za-z0-9])" + re.escape(alias).replace(r"\ ", r"\s+") + r"(?![A-Za-z0-9])"
            if re.search(pat, text, re.IGNORECASE):
                found.append(e["name"])
                break
    return found


# A company counts as a past employer only with one of these words in the 4 words before it.
EMPLOYMENT_CUES = {
    "ex", "former", "formerly", "previously", "prev", "worked", "working", "work", "at", "from",
    "joined", "alum", "alumni", "led", "leading", "built", "founding", "engineer", "pm",
    "manager", "intern",
}


def is_employer(before):
    """True when an employment cue is in the last 4 words of `before` and no investor word is."""
    words = [w.lower() for w in re.findall(r"[A-Za-z0-9@]+", before)[-4:]]
    if "backed" in words or "funded" in words:
        return False
    return any(w in EMPLOYMENT_CUES or "@" in w for w in words)


def extract_employers(text, entries):
    """Like extract(), but a match only counts when an employment cue (or '@') is within the
    previous 4 words, so 'backed by Coinbase' is not a past employer."""
    found = []
    for e in entries:
        for alias in e["aliases"]:
            pat = r"(?<![A-Za-z0-9])" + re.escape(alias).replace(r"\ ", r"\s+") + r"(?![A-Za-z0-9])"
            if any(is_employer(text[: m.start()]) for m in re.finditer(pat, text, re.IGNORECASE)):
                found.append(e["name"])
                break
    return found


def read_sheet():
    rows = list(csv.reader(fetch(SHEET_URL, PRIVATE / "yc-hiring-sheet.csv").splitlines(True)))
    h = next(i for i, r in enumerate(rows) if r and r[0] == "#")
    head = rows[h]
    return [dict(zip(head, r)) for r in rows[h + 1 :] if r and r[0].strip().isdigit()]


def clean(s):
    return re.sub(r"\s+", " ", s or "").strip()


def yc_founders(slug, lex):
    page = fetch(f"https://www.ycombinator.com/companies/{slug}", CACHE / f"yc-{slug}.html")
    m = re.search(r'data-page="([^"]*)"', page)
    if not m:
        raise RuntimeError(f"no data-page on YC page for {slug}")
    company = json.loads(html.unescape(m.group(1)))["props"]["company"]
    yc_url = f"https://www.ycombinator.com/companies/{slug}"
    out = []
    for f in company.get("founders") or []:
        name = clean(fix_mojibake(f.get("full_name")))
        if not name:
            continue
        bio = fix_mojibake((f.get("founder_bio") or "").strip()) or None
        out.append(
            {
                "id": f"{slug}--{kebab(name)}",
                "name": name,
                "title": clean(fix_mojibake(f.get("title"))) or None,
                "bio": bio,
                "linkedin": f.get("linkedin_url") or None,
                "education": extract(bio, lex["institutions"]) if bio else [],
                "pastCompanies": extract_employers(bio, lex["companies"]) if bio else [],
                "source": yc_url,
            }
        )
    return company, out


def build_startup(c, row, selection, lex):
    slug = c["slug"]
    company, founders = yc_founders(slug, lex)
    website = c.get("website") or company.get("website") or None
    city = (c["all_locations"] or "").split(";")[0].strip() or None
    hiring = None
    if row:
        listed = clean(row["Listed roles"])
        hiring = {
            "role": clean(row["Example opening"]),
            "location": clean(row["Role location"]),
            "experience": clean(row["Experience"]),
            "postingAge": clean(row["Posting age"]),
            "listedRoles": int(listed) if listed.isdigit() else None,
        }
    return {
        "id": slug,
        "name": fix_mojibake(c["name"]),
        "website": website,
        "domain": domain_of(website),
        "logo": fetch_logo(slug, c.get("small_logo_thumb_url")),
        "oneLiner": fix_mojibake(c.get("one_liner")) or None,
        "description": fix_mojibake(c.get("long_description")) or None,
        "industry": c.get("industry") or None,
        "tags": c.get("tags") or [],
        "city": city,
        "batch": c.get("batch") or None,
        "teamSize": c.get("team_size"),
        "hiring": hiring,
        "selection": selection,
        "jobsUrl": f"https://www.ycombinator.com/companies/{slug}/jobs",
        "ycUrl": f"https://www.ycombinator.com/companies/{slug}",
        "founders": founders,
    }


def batch_year(c):
    m = re.search(r"\d{4}", c.get("batch") or "")
    return int(m.group()) if m else 0


def main():
    lex = json.loads((ROOT / "src" / "data" / "lexicon.json").read_text(encoding="utf-8"))
    sheet = read_sheet()
    oss = json.loads(fetch(OSS_URL, CACHE / "yc-oss-all.json"))
    by_name = {}
    for c in oss:
        by_name.setdefault(c["name"].lower(), []).append(c)

    def any_india(c):
        return "india" in (c["all_locations"] or "").lower()

    # Tier 1: on the hiring sheet with an India location, matched to yc-oss, and either
    # any company location is India or the role location names an Indian city.
    tier1, dropped = [], []
    for row in sheet:
        if not INDIA_RX.search(row["Role location"]):
            continue
        name = row["Startup"]
        ok = [c for c in by_name.get(name.lower(), []) if any_india(c) or CITY_RX.search(row["Role location"])]
        if len(ok) > 1:  # same name twice: only trust the one that is listed in India
            ok = [c for c in ok if any_india(c)]
        if len(ok) != 1:
            dropped.append(name)
            continue
        tier1.append((ok[0], row))

    # Tier 2: top up from yc-oss only, newest and largest first, until TARGET startups.
    t1_slugs = {c["slug"] for c, _ in tier1}
    pool = [
        c for c in oss
        if c["status"] == "Active" and c.get("isHiring") and not c.get("nonprofit")
        and "india" in (c["all_locations"] or "").split(";")[0].lower()
        and batch_year(c) >= 2022 and c["slug"] not in t1_slugs
    ]
    pool.sort(key=lambda c: (-batch_year(c), -(c.get("team_size") or 0), c["name"]))
    tier2 = pool[: max(0, TARGET - len(tier1))]

    startups = [build_startup(c, row, "hiring-list", lex) for c, row in tier1]
    startups += [build_startup(c, None, "yc-india-hiring", lex) for c in tier2]
    startups.sort(key=lambda s: s["name"].lower())
    out = ROOT / "src" / "data" / "startups.json"
    out.write_text(json.dumps(startups, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    no_founders = [s["name"] for s in startups if not s["founders"]]
    print(f"tier 1 kept {len(tier1)}: {', '.join(sorted(c['name'] for c, _ in tier1))}")
    print(f"tier 1 dropped {len(dropped)}: {', '.join(sorted(dropped))}")
    print(f"tier 2 pool {len(pool)}, taken {len(tier2)} (target total {TARGET}): {', '.join(c['name'] for c in tier2)}")
    print(f"no founders on YC page: {', '.join(no_founders) or 'none'}")
    print(f"logos: {sum(1 for s in startups if s['logo'])} of {len(startups)}")
    print(f"network requests: {requests_made}")


if __name__ == "__main__":
    main()
