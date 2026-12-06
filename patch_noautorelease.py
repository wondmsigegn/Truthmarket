from pathlib import Path
import re, subprocess, sys
R = Path("/workspaces/Truthmarket")
tsx = R / "client/src/components/EscrowCheckoutModal.tsx"
am = R / "client/src/i18n/am.ts"
t = tsx.read_text(encoding="utf-8")
old = "t('You release the funds, or they release automatically after {hours} hours if there is no problem. Report a problem and the funds stay locked.', { hours: inspectionHours })"
NEW_EN = "You release the funds when you are satisfied. When the {hours} hours end, a quick safety check runs; if anything is unusual, our team reviews it first. Report a problem and the funds stay locked."
NEW_AM = "ሲረኩ ገንዘቡን ትለቃለህ። {hours} ሰዓቱ ሲያልቅ ፈጣን የደህንነት ፍተሻ ይደረጋል፤ ያልተለመደ ነገር ካለ ቡድናችን መጀመሪያ ይመረምራል። ችግር ካሳወቅህ ገንዘቡ እንደተቆለፈ ይቆያል።"
if NEW_EN in t:
    print("Already applied")
else:
    if t.count(old) != 1:
        print("ANCHOR PROBLEM checkout text", t.count(old)); sys.exit(1)
    tsx.write_text(t.replace(old, "t('" + NEW_EN + "', { hours: inspectionHours })"), encoding="utf-8")
    a = am.read_text(encoding="utf-8")
    pat = re.compile(r"^[ \t]*'You release the funds, or they release automatically after \{hours\} hours[^\n]*\n", re.M)
    line = "  '%s': '%s', // tm-noautorelease\n" % (NEW_EN, NEW_AM)
    if len(pat.findall(a)) == 1:
        a = pat.sub(lambda m: line, a, count=1)
    else:
        anchor = "  'Avg post views': 'አማካይ የፖስት እይታ',\n"
        if a.count(anchor) != 1:
            print("NOTE: Amharic line not placed (English will show)")
        else:
            a = a.replace(anchor, anchor + line)
    am.write_text(a, encoding="utf-8")
    print("OK: checkout no longer promises automatic release")
# report other places that may still promise automatic release (read only)
print("--- other places that mention automatic release (check these) ---")
r = subprocess.run(["grep", "-rn", "-i", "-E", "release automatically|automatically release|released automatically|auto-release|auto release", "client/src", "server/src", "docs", "README.md", "--include=*.ts", "--include=*.tsx", "--include=*.md"], cwd=str(R), capture_output=True, text=True)
lines = [l for l in r.stdout.splitlines() if "i18n/am.ts" not in l]
print("\n".join(l[:200] for l in lines[:40]) or "(none)")
