from pathlib import Path
import sys
R = Path("/workspaces/Truthmarket/client/src")
nav = R / "components/AdminNav.tsx"
ana = R / "components/AdminAnalytics.tsx"
css = R / "index.css"
n = nav.read_text(encoding="utf-8"); a = ana.read_text(encoding="utf-8"); c = css.read_text(encoding="utf-8")
if "tm-admin-gold" in c:
    print("Already applied"); sys.exit(0)
g = "bg-[linear-gradient(135deg,#F7D46A,#D49A1B)]"
if n.count(g) != 2:
    print("ANCHOR PROBLEM nav", n.count(g)); sys.exit(1)
t_old = "Math.min(84, Math.max(16, (x(hover) / W) * 100))"
if a.count(t_old) != 1:
    print("ANCHOR PROBLEM tooltip", a.count(t_old)); sys.exit(1)
nav.write_text(n.replace(g, "tm-admin-gold"), encoding="utf-8")
ana.write_text(a.replace(t_old, "Math.min(70, Math.max(30, (x(hover) / W) * 100))"), encoding="utf-8")
c = c.rstrip("\n") + '''

/* tm-admin-gold: admin menu pill + avatar. Gold by default, green with the navy palette (light), blue in dark mode.
   #0F172A on #10B981 is about 7:1 and white on #2563EB is about 5:1. */
.tm-admin-gold { background: linear-gradient(135deg, #F7D46A, #D49A1B); }
html[data-palette="navy"]:not(.dark) .tm-admin-gold { background: linear-gradient(135deg, #34D399, #10B981); color: #0F172A; }
html[data-palette="navy"].dark .tm-admin-gold { background: linear-gradient(135deg, #3B82F6, #2563EB); color: #FFFFFF; }
'''
css.write_text(c, encoding="utf-8")
print("OK: admin menu green/blue with the palette + tooltip no longer cut off at the left edge")
