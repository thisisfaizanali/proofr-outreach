"""Plain-assert checks. Run: py -3.12 scripts/test_scripts.py"""
import json
import smtplib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_dataset import extract, extract_employers, fix_mojibake, kebab  # noqa: E402
import find_emails  # noqa: E402
from find_emails import (  # noqa: E402
    candidates, classify_mx, cf_decode, committed_emails, crawl_domain, email_kind, extract_emails, homepage_links, learn,
    load_site, make_guess, parse_mx, pattern_of, probe_domain, split_name,
)

LEX = json.loads((Path(__file__).resolve().parent.parent / "src" / "data" / "lexicon.json").read_text(encoding="utf-8"))

# name splitting
assert split_name("Ravi Kumar Sharma") == ("ravi", "sharma")
assert split_name("Madonna") == ("madonna", None)
assert split_name("Zoë Müller-Álvarez") == ("zoe", "mulleralvarez")
assert split_name("  ") == (None, None)

# candidate order and single names
assert candidates("Ravi Kumar Sharma", "x.com") == [
    {"email": e, "pattern": p}
    for e, p in [
        ("ravi@x.com", "first"),
        ("ravi.sharma@x.com", "first.last"),
        ("ravisharma@x.com", "firstlast"),
        ("rsharma@x.com", "flast"),
        ("r.sharma@x.com", "f.last"),
        ("ravi_sharma@x.com", "first_last"),
        ("sharma@x.com", "last"),
    ]
]
assert candidates("Madonna", "x.com") == [{"email": "madonna@x.com", "pattern": "first"}]
assert candidates("", "x.com") == []

# lexicon extraction
bio = extract("Ex-Flipkart, IIT Bombay CS grad", LEX["institutions"]), extract("Ex-Flipkart, IIT Bombay CS grad", LEX["companies"])
assert bio == (["IIT Bombay"], ["Flipkart"]), bio
assert extract("IIT Bombay grad", LEX["institutions"]) == ["IIT Bombay"]  # not also 'IIT B'
assert extract("I like IIT Bombays", LEX["institutions"]) == []  # whole word only
assert extract("worked at AWS and the Visa office", LEX["companies"]) == ["Amazon"]
assert extract("studied at IIT Bhilai", LEX["institutions"]) == []  # no partial alias hits
assert extract("IIT B and IITB", LEX["institutions"]) == ["IIT Bombay"]
C = LEX["companies"]
assert extract_employers("PYOR (backed by Coinbase and Castle Island)", C) == []
assert extract_employers("first engineer at PYOR (backed by Coinbase and Castle Island)", C) == []
assert extract_employers("Ex-Flipkart, IIT Bombay", C) == ["Flipkart"]
assert extract_employers("Previously at Razorpay, now building", C) == ["Razorpay"]
assert extract_employers("CS grad @ Rippling", C) == ["Rippling"]
assert extract_employers("Billing API (equivalent to Google Billing Library)", C) == []
assert extract_employers("worked at Google Billing", C) == ["Google"]  # known edge case: a product name after a cue still matches
assert fix_mojibake("a" + chr(0x2014) + "b") == "a-b"
assert fix_mojibake(("it" + chr(0x2019) + "s").encode("utf-8").decode("cp1252")) == "it" + chr(0x2019) + "s"
assert kebab("Zoë Müller") == "zoe-muller"

# mx provider
assert classify_mx(["aspmx.l.google.com", "alt1.aspmx.l.google.com"]) == "google"
assert classify_mx(["x.mail.protection.outlook.com"]) == "microsoft"
assert classify_mx(["mx.zoho.in"]) == "zoho"
assert classify_mx(["mail.example.org"]) == "other"
assert classify_mx([]) is None

# email extraction: plain, mailto, percent-encoded, Cloudflare, [at]/(at) forms, domain filter
enc = bytes([0x42]) + bytes(b ^ 0x42 for b in b"hello@acme.com")
assert cf_decode(enc.hex()) == "hello@acme.com"
page = (
    '<a href="mailto:Founders@acme.com?subject=hi">x</a> info@acme.com. '
    '<a href="mailto:sam%40acme.com">y</a> <span data-cfemail="' + enc.hex() + '"></span> '
    '<a href="/cdn-cgi/l/email-protection#' + enc.hex() + '">z</a> '
    'priya [at] acme [dot] com, jo (at) mail (dot) acme (dot) com, ceo@other.com, logo@2x.acme.png, x@notacme.com'
)
assert extract_emails(page, "acme.com") == [
    "founders@acme.com", "hello@acme.com", "info@acme.com", "jo@mail.acme.com", "priya@acme.com", "sam@acme.com"]
assert extract_emails("no addresses here", "acme.com") == []
assert email_kind("hello@acme.com") == "role" and email_kind("ravi@acme.com") == "personal"
assert email_kind("no-reply@acme.com") == "role"

# links from the homepage: same host, relevant, no assets, max 3
links = homepage_links(
    '<a href="/about">a</a><a href="https://acme.com/team#x">t</a><a href="https://evil.com/about">e</a>'
    '<a href="/img/team.png">i</a><a href="mailto:contact@acme.com">m</a><a href="/blog">b</a>'
    '<a href="/contact">c</a><a href="/careers">d</a>', "https://acme.com/", "acme.com")
assert links == ["https://acme.com/about", "https://acme.com/team", "https://acme.com/contact"], links

# pattern learning and published detection
FS = [{"id": "a--ravi", "name": "Ravi Sharma"}, {"id": "a--meera", "name": "Meera Iyer"}]
assert pattern_of("ravi.sharma", "Ravi Sharma") == "first.last" and pattern_of("zzz", "Ravi Sharma") is None
pub, learned = learn(FS, {"ravi.sharma@acme.com": "https://acme.com/team", "hello@acme.com": "https://acme.com/"}, "acme.com")
assert pub == {"a--ravi": ("ravi.sharma@acme.com", "https://acme.com/team")}
assert learned == ("first.last", "https://acme.com/team")
assert learn(FS, {"hello@acme.com": "u"}, "acme.com") == ({}, None)  # role addresses teach nothing
assert learn(FS, {"ravi.sharma@mail.acme.com": "u"}, "acme.com") == ({}, ("first.last", "u"))  # other host: learned, not published
assert learn([{"id": "1", "name": "Ravi Sharma"}, {"id": "2", "name": "Ravi Kumar"}], {"ravi@acme.com": "u"}, "acme.com") == ({}, None)  # ambiguous

# only role and founder addresses are written out; other people's personal addresses are counted
FOUND = {"hello@acme.com": "u1", "ravi.sharma@acme.com": "u2", "intern.bob@acme.com": "u3", "carol@acme.com": "u4"}
rows, other = committed_emails(FOUND, {"ravi.sharma@acme.com"})
assert rows == [{"email": "hello@acme.com", "kind": "role", "source": "u1"},
                {"email": "ravi.sharma@acme.com", "kind": "personal", "source": "u2"}] and other == 2
assert "intern.bob@acme.com" not in json.dumps(rows) and committed_emails({}, set()) == ([], 0)

G = ["aspmx.l.google.com"]
g1 = make_guess(FS[0], "acme.com", G, pub["a--ravi"], learned)
assert (g1["status"], g1["best"], g1["evidence"]) == ("published", "ravi.sharma@acme.com", "Published on https://acme.com/team.")
assert g1["candidates"][0] == {"email": "ravi.sharma@acme.com", "pattern": "first.last", "smtp": None}
g2 = make_guess(FS[1], "acme.com", G, None, learned)
assert (g2["status"], g2["best"]) == ("pattern-learned", "meera.iyer@acme.com")
assert g2["evidence"] == "Learned the first.last pattern from an address published on https://acme.com/team."
assert [c["pattern"] for c in g2["candidates"]][:2] == ["first.last", "first"]
g3 = make_guess(FS[1], "acme.com", G, None, None)
assert (g3["status"], g3["best"]) == ("guess", "meera@acme.com") and "Google Workspace" in g3["evidence"]
assert make_guess(FS[1], "acme.com", [], None, None)["status"] == "no-mx"
assert make_guess(FS[1], "acme.com", [], None, None)["best"] is None
assert make_guess(FS[1], None, [], None, None)["status"] == "no-domain"
assert make_guess({"id": "x", "name": "Madonna"}, "acme.com", G, None, ("first.last", "u"))["status"] == "guess"  # no such pattern for her

# crawl with a fake transport and a temp cache: robots, caching, page cap, same-host filter
import tempfile  # noqa: E402

calls = []


def fake_get(url, html_only=True):
    calls.append(url)
    rec = {"url": url, "final": url, "status": 200, "type": "text/html", "text": "<p>page</p>", "error": None}
    if url.endswith("/robots.txt"):
        rec["text"] = "User-agent: *" + chr(10) + "Disallow: /team" + chr(10)
    elif url == "https://acme.com/":
        rec["text"] = '<a href="/about">a</a> hello@acme.com ceo@other.com'
    elif url.endswith("/contact"):
        rec["text"] = "mail ravi.sharma [at] acme [dot] com"
    elif url.endswith("/jobs"):
        rec.update(status=404, text=None)
    return rec


with tempfile.TemporaryDirectory() as tmp:
    find_emails.SITE, find_emails.MIN_DELAY = Path(tmp), 0
    pages, blocked = crawl_domain("acme.com", fake_get)
    assert blocked == ["https://acme.com/team"], blocked
    assert pages[0] == "https://acme.com/" and pages[1] == "https://acme.com/about" and len(pages) == 12
    n = len(calls)
    assert n == 13 and calls.count("https://acme.com/robots.txt") == 1  # 12 pages + robots
    crawl_domain("acme.com", fake_get)
    assert len(calls) == n  # second run is served from the cache
    site = load_site("acme.com")
    assert site["found"] == {"hello@acme.com": "https://acme.com/", "ravi.sharma@acme.com": "https://acme.com/contact"}
    assert (site["pages"], site["ok"], site["blocked"]) == (12, 11, 1)
    assert load_site("never.com") is None

# MX parsing keeps preference order
assert parse_mx([{"type": 15, "data": "20 alt.x.com."}, {"type": 15, "data": "5 mx.x.com."}, {"type": 15, "data": "0 ."}, {"type": 1, "data": "1.2.3.4"}]) == [(5, "mx.x.com"), (20, "alt.x.com")]


# SMTP probe against a fake server. The fake has no data(): the stage cannot send a message.
class FakeSMTP:
    cfg = {}
    log = []

    def __init__(self, host, port, timeout, local_hostname):
        FakeSMTP.log = [("connect", host, port)]
        if "connect" in FakeSMTP.cfg:
            raise FakeSMTP.cfg["connect"]

    def ehlo(self):
        FakeSMTP.log.append(("ehlo",))
        return FakeSMTP.cfg.get("ehlo", (250, b"ok"))

    def helo(self):
        FakeSMTP.log.append(("helo",))
        return 250, b"ok"

    def mail(self, sender):
        FakeSMTP.log.append(("mail", sender))
        return FakeSMTP.cfg.get("mail", (250, b"ok"))

    def rcpt(self, addr):
        FakeSMTP.log.append(("rcpt", addr))
        cfg = FakeSMTP.cfg
        if addr in cfg.get("codes", {}):
            return cfg["codes"][addr], b"x"
        return cfg.get("catch_all_code", 550), b"no such user"

    def rset(self):
        FakeSMTP.log.append(("rset",))
        return 250, b"ok"

    def quit(self):
        FakeSMTP.log.append(("quit",))
        return 221, b"bye"


def probe(founders, **cfg):
    FakeSMTP.cfg = cfg
    return probe_domain("acme.com", "mx.acme.com", founders, FakeSMTP)


def rcpts():
    return [e[1] for e in FakeSMTP.log if e[0] == "rcpt"]


F2 = [{"id": "f1", "emails": ["a@acme.com", "b@acme.com", "c@acme.com"]}, {"id": "f2", "emails": ["d@acme.com"]}]
# catch-all: the random probe is accepted, no real candidate is tested
r = probe(F2, catch_all_code=250)
assert r["catchAll"] is True and r["founders"] == {} and r["status"] == "ok" and len(rcpts()) == 1
assert rcpts()[0].endswith("@acme.com") and len(rcpts()[0].split("@")[0]) == 16
assert FakeSMTP.log[-1] == ("quit",) and ("mail", "") in FakeSMTP.log
# verified on the 2nd candidate: stops there, the 3rd is never asked; rset + null sender between founders
r = probe(F2, codes={"b@acme.com": 250, "d@acme.com": 550})
assert r["catchAll"] is False
assert r["founders"]["f1"] == [{"email": "a@acme.com", "result": "rejected"}, {"email": "b@acme.com", "result": "accepted"}]
assert "c@acme.com" not in rcpts() and rcpts()[-1] == "d@acme.com"
assert [e[0] for e in FakeSMTP.log].count("rset") == 1 and FakeSMTP.log.count(("mail", "")) == 2
# all rejected
r = probe(F2)
assert [x["result"] for x in r["founders"]["f1"]] == ["rejected"] * 3 and r["founders"]["f2"][0]["result"] == "rejected"
# 4xx is unknown and the next candidate is still tried; 4xx on the catch-all probe tests nothing
r = probe(F2, codes={"a@acme.com": 450, "b@acme.com": 251})
assert [x["result"] for x in r["founders"]["f1"]] == ["unknown", "accepted"]
r = probe(F2, catch_all_code=451)
assert r["status"] == "ok" and r["catchAll"] is None and r["founders"] == {} and len(rcpts()) == 1
# blocked: refused connection, 554 greeting, null sender refused, policy answer to the first RCPT
r = probe(F2, connect=ConnectionRefusedError("refused"))
assert r["status"] == "blocked" and "refused" in r["message"] and r["founders"] == {}
r = probe(F2, connect=smtplib.SMTPConnectError(554, b"blocked using zen.spamhaus.org"))
assert r["status"] == "blocked" and "spamhaus" in r["message"]
r = probe(F2, mail=(550, b"sender blocked"))
assert r["status"] == "blocked" and "sender blocked" in r["message"] and rcpts() == []
r = probe(F2, catch_all_code=554)
assert r["status"] == "blocked" and len(rcpts()) == 1
# caps: 4 candidates per founder, 12 RCPTs per connection including the probe
BIG = [{"id": f"f{i}", "emails": [f"{c}{i}@acme.com" for c in "abcdef"]} for i in range(5)]
r = probe(BIG)
assert len(rcpts()) == 12 and all(len(v) <= 4 for v in r["founders"].values())
assert FakeSMTP.log[-1] == ("quit",) and not any(e[0] == "data" for e in FakeSMTP.log)

# SMTP results feed the guess: verified beats published, catch-all keeps the best, rejected is noted
rec_ok = {"status": "ok", "catchAll": False, "founders": {"a--meera": [
    {"email": "meera@acme.com", "result": "rejected"}, {"email": "meera.iyer@acme.com", "result": "accepted"}]}}
g = make_guess(FS[1], "acme.com", G, None, None, rec_ok)
assert (g["status"], g["best"]) == ("verified", "meera.iyer@acme.com") and g["candidates"][0]["smtp"] == "accepted"
assert g["candidates"][1]["smtp"] == "rejected"
g = make_guess(FS[0], "acme.com", G, pub["a--ravi"], learned, {"status": "ok", "catchAll": True, "founders": {}})
assert g["status"] == "published"  # published outranks catch-all
g = make_guess(FS[1], "acme.com", G, None, None, {"status": "ok", "catchAll": True, "founders": {}})
assert (g["status"], g["best"]) == ("catch-all", "meera@acme.com")
g = make_guess(FS[1], "acme.com", G, None, None, {"status": "ok", "catchAll": False, "founders": {"a--meera": [{"email": "meera@acme.com", "result": "rejected"}]}})
assert g["status"] == "guess" and g["evidence"].endswith("rejected every address it was asked about.")
g = make_guess(FS[1], "acme.com", G, None, None, {"status": "blocked", "catchAll": None, "founders": {}})
assert g["status"] == "guess"

print("ok")
