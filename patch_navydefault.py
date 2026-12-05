from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/client/src/palette.ts")
t = p.read_text(encoding="utf-8")
if "tm-palette-default" in t:
    print("Already applied"); sys.exit(0)
if "tm-palette:" not in t or "localStorage" not in t:
    print("UNEXPECTED palette.ts"); sys.exit(1)
p.write_text('''// tm-palette-default: the navy/emerald palette is the default. ?palette=classic switches to the old gold look (remembered); ?palette=navy switches back.
try {
  const q = new URLSearchParams(window.location.search).get('palette');
  if (q === 'classic') localStorage.setItem('tm-palette', 'classic');
  if (q === 'navy') localStorage.removeItem('tm-palette');
  if (localStorage.getItem('tm-palette') !== 'classic') document.documentElement.dataset.palette = 'navy';
} catch {
  /* storage blocked: the navy default applies */
  document.documentElement.dataset.palette = 'navy';
}
export {};
''', encoding="utf-8")
print("OK: navy is now the default (?palette=classic for the old look)")
