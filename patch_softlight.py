from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/client/src/index.css")
t = p.read_text(encoding="utf-8")
if "tm-soft-light" in t:
    print("Already applied"); sys.exit(0)
if "tm-fab-dim" not in t:
    print("UNEXPECTED index.css (tm-fab-dim missing)"); sys.exit(1)
css = '''
/* tm-soft-light: easier on the eyes in light mode (navy palette). No pure white anywhere: cards, header and tab bar are a soft
   off-white (#F3F6FB), the page is a calm blue-grey (#DCE3EE). Text stays #0F172A (about 15:1 on the cards, 12:1 on the page);
   grey text #526076 is about 5.8:1 on the cards and 4.8:1 on the page. To change the brightness later edit only these colours. */
html[data-palette="navy"]:not(.dark) .bg-white { background-color: #F3F6FB; }
html[data-palette="navy"]:not(.dark) .bg-white\\/95 { background-color: rgb(243 246 251 / 0.95); }
html[data-palette="navy"]:not(.dark) body.bg-white { background-color: #DCE3EE; }
html[data-palette="navy"]:not(.dark) { --tm-bg: #DCE3EE; --tm-surface: #F3F6FB; --tm-border: #C5D0DF; --tm-line: #C5D0DF; }
html[data-palette="navy"]:not(.dark) .tm-card, html[data-palette="navy"]:not(.dark) .tm-bar { background: #F3F6FB; }
html[data-palette="navy"]:not(.dark) .bg-slate-50, html[data-palette="navy"]:not(.dark) .hover\\:bg-slate-50:hover { background-color: #E8EDF5; }
html[data-palette="navy"]:not(.dark) .border-slate-200 { border-color: #C5D0DF; }
'''
p.write_text(t.rstrip("\n") + "\n" + css, encoding="utf-8")
print("OK: softer light mode (no pure white)")
