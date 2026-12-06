"""Plain-assert checks. Run: py -3.12 scripts/test_scripts.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_dataset import extract, extract_employers, fix_mojibake, kebab  # noqa: E402
from find_emails import candidates, classify_mx, split_name  # noqa: E402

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

print("ok")
