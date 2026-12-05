from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/client/src/index.css")
t = p.read_text(encoding="utf-8")
if "tm-light-blue" in t:
    print("Already applied"); sys.exit(0)
if "tm-fab-dim" not in t or "tm-admin-gold" not in t:
    print("UNEXPECTED index.css (earlier palette patches missing)"); sys.exit(1)
css = '''
/* tm-light-blue: with the navy palette, LIGHT mode uses blue (not green) for buttons, toggles, badges, the "+" button and the admin menu.
   White on #2563EB = 5.2:1; blue text #1D4ED8 on the soft cards = about 6:1. Dark mode is already blue. */
html[data-palette="navy"]:not(.dark) {
  --gold: #2563EB; --gold-ink: #FFFFFF; --gold-text: #1D4ED8; --gold-soft: #DBEAFE; --gold-line: #2563EB;
}
html[data-palette="navy"]:not(.dark) [class*="bg-[var(--gold)]"],
html[data-palette="navy"]:not(.dark) [class*="bg-[var(--gold)]"] * { color: #FFFFFF; }
html[data-palette="navy"]:not(.dark) .tm-fab { background: linear-gradient(135deg, #3B82F6, #2563EB); color: #FFFFFF; box-shadow: 0 10px 26px -6px rgb(37 99 235 / .55); }
html[data-palette="navy"]:not(.dark) .tm-admin-gold { background: linear-gradient(135deg, #3B82F6, #2563EB); color: #FFFFFF; }
'''
p.write_text(t.rstrip("\n") + "\n" + css, encoding="utf-8")
print("OK: light mode accents are blue")
