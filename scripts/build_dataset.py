"""Build src/data/startups.json: India-based YC startups from the hiring sheet,
enriched with the open yc-oss dataset and public YC company pages.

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
INDIA_RX = re.compile(
    r"\bIN\b|India|Bengaluru|Bangalore|Mumbai|Delhi|Gurugram|Gurgaon|Noida|Pune|Hyderabad|Chennai"
)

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


def fix_mojibake(s):
    if not isinstance(s, str):
        return s
    try:
        return s.encode("cp1252").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return s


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
                "pastCompanies": extract(bio, lex["companies"]) if bio else [],
                "source": yc_url,
            }
        )
    return company, out


def main():
    lex = json.loads((ROOT / "src" / "data" / "lexicon.json").read_text(encoding="utf-8"))
    sheet = read_sheet()
    oss = json.loads(fetch(OSS_URL, CACHE / "yc-oss-all.json"))
    by_name = {}
    for c in oss:
        by_name.setdefault(c["name"].lower(), []).append(c)

    kept, dropped, startups, no_founders = [], [], [], []
    for row in sheet:
        if not INDIA_RX.search(row["Role location"]):
            continue
        name = row["Startup"]
        matches = by_name.get(name.lower(), [])
        india = [c for c in matches if "india" in (c["all_locations"] or "").split(";")[0].lower()]
        if len(india) != 1:
            dropped.append(name)
            continue
        c = india[0]
        slug = c["slug"]
        company, founders = yc_founders(slug, lex)
        website = c.get("website") or company.get("website") or None
        city = (c["all_locations"] or "").split(";")[0].strip() or None
        listed = clean(row["Listed roles"])
        startups.append(
            {
                "id": slug,
                "name": fix_mojibake(c["name"]),
                "website": website,
                "domain": domain_of(website),
                "oneLiner": fix_mojibake(c.get("one_liner")) or None,
                "description": fix_mojibake(c.get("long_description")) or None,
                "industry": c.get("industry") or None,
                "tags": c.get("tags") or [],
                "city": city,
                "batch": c.get("batch") or None,
                "teamSize": c.get("team_size"),
                "hiring": {
                    "role": clean(row["Example opening"]),
                    "location": clean(row["Role location"]),
                    "experience": clean(row["Experience"]),
                    "postingAge": clean(row["Posting age"]),
                    "listedRoles": int(listed) if listed.isdigit() else None,
                },
                "jobsUrl": f"https://www.ycombinator.com/companies/{slug}/jobs",
                "ycUrl": f"https://www.ycombinator.com/companies/{slug}",
                "founders": founders,
            }
        )
        kept.append(name)
        if not founders:
            no_founders.append(name)

    startups.sort(key=lambda s: s["name"].lower())
    out = ROOT / "src" / "data" / "startups.json"
    out.write_text(json.dumps(startups, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"kept {len(kept)}: {', '.join(sorted(kept))}")
    print(f"dropped {len(dropped)}: {', '.join(sorted(dropped))}")
    print(f"no founders on YC page: {', '.join(no_founders) or 'none'}")
    print(f"network requests: {requests_made}")


if __name__ == "__main__":
    main()
