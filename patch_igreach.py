from pathlib import Path
import sys
R = Path("/workspaces/Truthmarket")
srv = R/"server/src/controllers/listingController.ts"
cli = R/"client/src/components/SellListingPage.tsx"
s = srv.read_text(encoding="utf-8"); c = cli.read_text(encoding="utf-8")
if "tm-igreach" in s and "tm-igreach" in c:
    print("Already applied"); sys.exit(0)

a1 = "if (b.avgViews === undefined) issue(['avgViews'], 'Average views are required');"
b1 = "if (b.avgViews === undefined && b.platform !== 'instagram') issue(['avgViews'], 'Average views are required'); // tm-igreach (Instagram reach is not public)"
a2 = "onBlur={() => !f.engagementRate && suggestEngagement()} />"
b2 = a2 + "\n                {f.platform === 'instagram' && (<span className=\"mt-1 block text-xs font-normal opacity-70\">{/* tm-igreach */}{t('Optional. Instagram does not publish this. Open Instagram → Insights → Reach and type the number you see. Leave empty if unsure.')}</span>)}"
for name, txt, a in (("server", s, a1), ("client", c, a2)):
    if txt.count(a) != 1:
        print("ANCHOR PROBLEM", name, txt.count(a)); sys.exit(1)
srv.write_text(s.replace(a1, b1), encoding="utf-8")
cli.write_text(c.replace(a2, b2), encoding="utf-8")
print("OK: Instagram reach is optional + helper text added")
