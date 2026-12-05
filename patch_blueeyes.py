from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/client/src/index.css")
t = p.read_text(encoding="utf-8")
if "tm-blue-dark" in t:
    print("Already applied"); sys.exit(0)
if 'html[data-palette="navy"]:not(.dark) body.bg-white' not in t:
    print("UNEXPECTED index.css (navy palette rule not found)"); sys.exit(1)
css = '''
/* tm-blue-dark: with the navy palette, dark mode uses blue (not gold); light mode gets a softer page background.
   White on #2563EB = 5.2:1, #7DB0FF on near-black is well above 7:1, #0F172A on #EEF2F8 is about 15:1. */
html[data-palette="navy"].dark {
  --gold: #2563EB; --gold-ink: #FFFFFF; --gold-text: #7DB0FF; --gold-soft: rgb(37 99 235 / 0.20); --gold-line: #3B82F6;
}
html[data-palette="navy"].dark [class*="bg-[var(--gold)]"],
html[data-palette="navy"].dark [class*="bg-[var(--gold)]"] * { color: #FFFFFF; }
html[data-palette="navy"]:not(.dark) body.bg-white { background-color: #EEF2F8; }
html[data-palette="navy"]:not(.dark) { --tm-bg: #EEF2F8; }
'''
p.write_text(t.rstrip("\n") + "\n" + css, encoding="utf-8")
print("OK: dark mode blue + softer light background")
