from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/client/src/i18n/am.ts")
t = p.read_text(encoding="utf-8")
if "tm-amig" in t:
    print("Already applied"); sys.exit(0)
anchor = "  'Avg post views': 'አማካይ የፖስት እይታ',\n"
if t.count(anchor) != 1:
    print("ANCHOR PROBLEM", t.count(anchor)); sys.exit(1)
new = {
 'Average likes per post (optional)': 'አማካይ ላይክ በአንድ ፖስት (አማራጭ)',
 'Avg likes (stated by seller)': 'አማካይ ላይክ (ሻጩ የገለጸው)',
 'Instagram does not publish this number. Buyers see it marked as stated by you.': 'Instagram ይህን ቁጥር በይፋ አያሳይም። ገዢዎች "ሻጩ የገለጸው" ተብሎ ምልክት ተደርጎ ያዩታል።',
 'Optional. Instagram does not publish this. Open Instagram → Insights → Reach and type the number you see. Leave empty if unsure.': 'አማራጭ። Instagram ይህን በይፋ አያሳይም። Instagram → Insights → Reach ክፈትና የሚታየውን ቁጥር ተይብ። እርግጠኛ ካልሆንክ ባዶ ተው።',
 'Avg post reach': 'አማካይ የፖስት ተደራሽነት',
}
add = ""
for k, v in new.items():
    if ("'" + k + "':") in t:
        print("exists, skipped:", k[:40]); continue
    add += "  '%s': '%s', // tm-amig\n" % (k, v)
if not add:
    print("Nothing to add"); sys.exit(0)
p.write_text(t.replace(anchor, anchor + add), encoding="utf-8")
print("OK: Amharic labels added")
