from pathlib import Path
import re, sys
R = Path("/workspaces/Truthmarket/client/src")
f = R / "components/OrdersPage.tsx"
t = f.read_text(encoding="utf-8")
if "tm-releasecheck" in t:
    print("Already applied"); sys.exit(0)

btn = re.compile(
    r"<button disabled=\{busy\} onClick=\{\(\) => window\.confirm\(t\('Release the money to the seller\? This cannot be undone\.'\)\) && act\(o, 'confirmReceipt'\)\} className=\{`\$\{btn\} bg-emerald-600 text-white hover:bg-emerald-700`\}>\s*\{t\('I received it - release funds'\)\}\s*</button>"
)
if len(btn.findall(t)) != 1:
    print("ANCHOR PROBLEM: release button not found exactly once"); sys.exit(1)
t = btn.sub("<ReleaseGate busy={busy} onRelease={() => act(o, 'confirmReceipt')} />", t)

comp = '''// tm-releasecheck: the buyer ticks what he checked before the money is released. Guidance only: the server rules for release do not change.
function ReleaseGate({ busy, onRelease }: { busy: boolean; onRelease: () => void }) {
  const { t } = useI18n();
  const items = [
    'I can log in to the account myself',
    'I changed the password and the recovery e-mail or phone',
    'I turned on or reset two-step verification (2FA)',
    'The followers, posts and details match the listing',
  ];
  const [on, setOn] = useState<boolean[]>(items.map(() => false));
  const all = on.every(Boolean);
  return (
    <div className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3">
      <p className="text-sm font-bold">{t('Before you release the money, check:')}</p>
      <ul className="mt-2 space-y-2">
        {items.map((it, i) => (
          <li key={it}>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-600" checked={on[i]} onChange={(e) => setOn((s) => s.map((v, j) => (j === i ? e.target.checked : v)))} />
              <span>{t(it)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-600">{t('Something is wrong? Do not release. Open a dispute instead.')}</p>
      <button
        type="button"
        disabled={busy || !all}
        onClick={() => window.confirm(t('Release the money to the seller? This cannot be undone.')) && onRelease()}
        className="mt-3 inline-flex min-h-11 items-center rounded-full bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {t('I received it - release funds')}
      </button>
    </div>
  );
}

'''
m = list(re.finditer(r"^function HandoverForm\(", t, re.M))
if len(m) == 1:
    t = t[:m[0].start()] + comp + t[m[0].start():]
else:
    a = "import SupportCard from './SupportCard';\n"
    if t.count(a) != 1:
        print("ANCHOR PROBLEM: no place for the component"); sys.exit(1)
    t = t.replace(a, a + "\n" + comp, 1)
f.write_text(t, encoding="utf-8")

am = R / "i18n/am.ts"
a = am.read_text(encoding="utf-8")
anchor = "  'Avg post views': 'አማካይ የፖስት እይታ',\n"
new = {
 'I can log in to the account myself': 'ወደ አካውንቱ በራሴ መግባት እችላለሁ',
 'I changed the password and the recovery e-mail or phone': 'የይለፍ ቃሉን እና የማገገሚያ ኢሜይሉን ወይም ስልኩን ቀይሬያለሁ',
 'I turned on or reset two-step verification (2FA)': 'ባለ ሁለት ደረጃ ማረጋገጫን (2FA) አብርቻለሁ ወይም እንደገና አስጀምሬያለሁ',
 'The followers, posts and details match the listing': 'ተከታዮቹ፣ ፖስቶቹ እና ዝርዝሮቹ ከ listing ጋር ይመሳሰላሉ',
 'Before you release the money, check:': 'ገንዘቡን ከመልቀቅዎ በፊት ያረጋግጡ፦',
 'Something is wrong? Do not release. Open a dispute instead.': 'የሆነ ችግር አለ? አይልቀቁ፤ ይልቁንም ክርክር ይክፈቱ።',
}
if a.count(anchor) == 1:
    add = "".join("  '%s': '%s',\n" % (k, v) for k, v in new.items() if ("'" + k + "':") not in a)
    if add:
        am.write_text(a.replace(anchor, anchor + add), encoding="utf-8")
        print("Amharic labels added")
else:
    print("NOTE: am.ts anchor not found, Amharic labels skipped (English shows)")
print("OK: release checklist added for the buyer")
