from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/client/src/index.css")
t = p.read_text(encoding="utf-8")
if "tm-fab-dim" in t:
    print("Already applied"); sys.exit(0)
if ".tm-fab {" not in t or "tm-blue-dark" not in t:
    print("UNEXPECTED index.css (.tm-fab or tm-blue-dark missing)"); sys.exit(1)
css = '''
/* tm-fab-dim: navy palette - green "+" button in light mode, blue in dark mode; a slightly deeper, calmer light background.
   #0F172A on #E4EAF3 is about 14:1; muted grey text darkened to #526076 (about 5:1 on the page background). */
html[data-palette="navy"]:not(.dark) .tm-fab { background: linear-gradient(135deg, #34D399, #10B981); color: #0F172A; box-shadow: 0 10px 26px -6px rgb(16 185 129 / .6); }
html[data-palette="navy"].dark .tm-fab { background: linear-gradient(135deg, #3B82F6, #2563EB); color: #FFFFFF; box-shadow: 0 10px 26px -6px rgb(37 99 235 / .6); }
html[data-palette="navy"]:not(.dark) body.bg-white { background-color: #E4EAF3; }
html[data-palette="navy"]:not(.dark) { --tm-bg: #E4EAF3; }
html[data-palette="navy"]:not(.dark) .text-slate-500 { color: #526076; }
'''
p.write_text(t.rstrip("\n") + "\n" + css, encoding="utf-8")
print("OK: green/blue plus button + calmer light background")
