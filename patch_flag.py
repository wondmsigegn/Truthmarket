from pathlib import Path
import sys
f = Path("/workspaces/Truthmarket/client/src/components/AccountPage.tsx")
t = f.read_text(encoding="utf-8")
if "tm-flag" in t:
    print("Already applied"); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old)
    if n != 1:
        print("ANCHOR PROBLEM (%d):" % n, old[:70]); sys.exit(1)
    t = t.replace(old, new)

G = "border-transparent bg-[#078930] text-white"
Y = "border-transparent bg-[#FCDD09] text-[#1A1405]"
R = "border-transparent bg-[#DA121A] text-white"
once("// tm-tiles-fit. tm-account-v2:", "// tm-flag (Ethiopian flag colours, compact rows). tm-tiles-fit. tm-account-v2:")
# icon tile colours: green / yellow / red (white on #078930 4.9:1, white on #DA121A 5.0:1, dark on #FCDD09 about 14:1)
for key, val in (("sky", G), ("teal", G), ("emerald", G), ("violet", R), ("rose", R), ("orange", R), ("red", R), ("amber", Y), ("indigo", Y)):
    import re
    m = re.search(r"^  %s: '[^']*',$" % key, t, re.M)
    if not m or len(re.findall(r"^  %s: '[^']*',$" % key, t, re.M)) != 1:
        print("ANCHOR PROBLEM tone", key); sys.exit(1)
    t = t[:m.start()] + "  %s: '%s'," % (key, val) + t[m.end():]
# alternate green / yellow / red inside each group
once("""<Item to="/dashboard" icon="grid" tone="sky" """, """<Item to="/dashboard" icon="grid" tone="amber" """)
once("""icon="admin" tone="amber" """, """icon="admin" tone="red" """)
once("""icon="chat" tone="teal" """, """icon="chat" tone="amber" """)
once("""icon="swap" tone="violet" """, """icon="swap" tone="amber" """)
# smaller rows and tiles
once("grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${TONES[tone]}", "grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${TONES[tone]}")
once("""<svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" """, """<svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" """)
once("flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left", "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left")
once("""<li className="flex min-h-16 items-center gap-3 px-4 py-3">""", """<li className="flex min-h-12 items-center gap-3 px-4 py-2">""")
once("grid h-8 w-8 place-items-center rounded-lg bg-slate-100", "grid h-7 w-7 place-items-center rounded-lg bg-slate-100")
once("""<section className="mt-6">""", """<section className="mt-4">""")
# thin neutral borders instead of the thick blue ones
once("rounded-3xl border-2 border-[var(--blue)] bg-white\">{children}", "rounded-2xl border border-slate-300 bg-white\">{children}")
once("overflow-hidden rounded-3xl border-2 border-[var(--blue)] bg-white p-6", "overflow-hidden rounded-2xl border border-slate-300 bg-white p-5")
# avatar: green core, yellow and red rings
once("grid h-28 w-28 place-items-center rounded-full border-4 border-slate-200 bg-gradient-to-br from-[#F7D46A] to-[#D49A1B] text-4xl font-extrabold text-slate-900",
     "grid h-24 w-24 place-items-center rounded-full border-4 border-[#FCDD09] bg-[#078930] text-3xl font-extrabold text-white ring-4 ring-[#DA121A]")
# section dots
once("""title={t('Personalize')} dot="bg-sky-400\"""", """title={t('Personalize')} dot="bg-[#078930]\"""")
once("""title={t('Account')} dot="bg-teal-400\"""", """title={t('Account')} dot="bg-[#FCDD09]\"""")
once("""title={t('Messages')} dot="bg-indigo-400\"""", """title={t('Messages')} dot="bg-[#DA121A]\"""")
once("""title={t('Wallet')} dot="bg-emerald-400\"""", """title={t('Wallet')} dot="bg-[#078930]\"""")
once("""title={t('Need help?')} dot="bg-sky-400\"""", """title={t('Need help?')} dot="bg-[#FCDD09]\"""")
f.write_text(t, encoding="utf-8")
print("OK: Account page in Ethiopian colours, more compact")
