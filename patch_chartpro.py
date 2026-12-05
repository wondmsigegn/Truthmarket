from pathlib import Path
import sys
R = Path("/workspaces/Truthmarket/client/src")
f = R / "components/AdminAnalytics.tsx"
t = f.read_text(encoding="utf-8")
if "tm-chart-pro" in t:
    print("Already applied"); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old)
    if n != 1:
        print("ANCHOR PROBLEM (%d):" % n, old[:70]); sys.exit(1)
    t = t.replace(old, new)

# 1. smooth-curve helper
once("/** Change of the last month against the one before it. null when there is nothing to compare. */",
"""// tm-chart-pro: smooth curve through the points (horizontal tangents, so it never dips below zero or overshoots)
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += ` C ${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
  }
  return d;
}

/** Change of the last month against the one before it. null when there is nothing to compare. */""")

# 2. profit is green (matches the app palette), sales stay blue
once("const profit: Series = { name: nm('Profit per month', 'Profit'), color: GOLD,", "const profit: Series = { name: nm('Profit per month', 'Profit'), color: GREEN,")
once("vals={m.map(profit.pick)} color={GOLD}", "vals={m.map(profit.pick)} color={GREEN}")

# 3. area under every line + smooth lines
once("series.length === 1 && n > 1 && (", "false && (")
once("{hover !== null && <line x1={x(hover)}",
"""{n > 1 && series.map((s, si) => (
          <g key={`area-${s.name}`}>
            <defs>
              <linearGradient id={`tm-area-${si}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={series.length > 1 ? 0.18 : 0.3} />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${smoothPath(months.map((m, i) => ({ x: x(i), y: y(s.pick(m)) })))} L ${x(n - 1)} ${y(0)} L ${x(0)} ${y(0)} Z`} fill={`url(#tm-area-${si})`} />
          </g>
        ))}
        {hover !== null && <line x1={x(hover)}""")
once("""<polyline fill="none" stroke={s.color} strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" points={months.map((m, i) => `${x(i)},${y(s.pick(m))}`).join(' ')} />""",
"""<path fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d={smoothPath(months.map((m, i) => ({ x: x(i), y: y(s.pick(m)) })))} />""")

# 4. an unfinished month is not compared with a finished one
once("function Delta({ vals, badIsUp, halves }: { vals: number[]; badIsUp?: boolean; halves?: boolean }) {",
     "function Delta({ vals, badIsUp, halves, partial }: { vals: number[]; badIsUp?: boolean; halves?: boolean; partial?: boolean }) {")
once("const c = change(vals, halves);",
     "if (partial) return <span className=\"text-[11px] font-semibold text-slate-500\">{t('Month in progress')}</span>;\n  const c = change(vals, halves);")
once("function Tile({ label, value, vals, color, active, onClick, badIsUp, halves }: { label: string; value: string; vals: number[]; color: string; active: boolean; onClick: () => void; badIsUp?: boolean; halves?: boolean }) {",
     "function Tile({ label, value, vals, color, active, onClick, badIsUp, halves, partial }: { label: string; value: string; vals: number[]; color: string; active: boolean; onClick: () => void; badIsUp?: boolean; halves?: boolean; partial?: boolean }) {")
once("<Delta vals={vals} badIsUp={badIsUp} halves={halves} />", "<Delta vals={vals} badIsUp={badIsUp} halves={halves} partial={partial} />")
once("""<span className="text-[11px] text-slate-500">{halves ? t('vs earlier days') : t('vs last month')}</span>""",
     """{!partial && <span className="text-[11px] text-slate-500">{halves ? t('vs earlier days') : t('vs last month')}</span>}""")
if t.count("<Tile halves={daily} ") != 4:
    print("ANCHOR PROBLEM Tile calls", t.count("<Tile halves={daily} ")); sys.exit(1)
t = t.replace("<Tile halves={daily} ", "<Tile halves={daily} partial={partial} ")
once("<Delta vals={m.map(s.pick)} badIsUp={metric.badIsUp} halves={daily} />", "<Delta vals={m.map(s.pick)} badIsUp={metric.badIsUp} halves={daily} partial={partial} />")
once("const daily = data.granularity === 'day';",
     "const daily = data.granularity === 'day';\n  const partial = !daily && m[m.length - 1]?.month === new Date().toISOString().slice(0, 7); // tm-chart-pro: the current month is not finished")
f.write_text(t, encoding="utf-8")

# Amharic label
am = R / "i18n/am.ts"
a = am.read_text(encoding="utf-8")
anchor = "  'Avg post views': 'አማካይ የፖስት እይታ',\n"
if "'Month in progress':" not in a and a.count(anchor) == 1:
    am.write_text(a.replace(anchor, anchor + "  'Month in progress': 'ወሩ ገና አልተጠናቀቀም',\n"), encoding="utf-8")
    print("Amharic label added")
print("OK: smooth area charts, green profit line, unfinished month shown as 'Month in progress'")
