import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatETB } from '../lib/format';
import { useWide } from '../lib/useWide';

/* tm-admin-pro: one tabbed trend chart, four headline tiles, two conversion meters and one tabbed donut. */

interface Month { month: string; newUsers: number; listingsCreated: number; accountsSold: number; salesETB: number; profitETB: number; refundedETB: number; visitors: number; returningVisitors?: number }
interface Part { key: string; count: number }
type RangeId = '7d' | '30d' | '6m' | '12m'; // tm-range
interface Analytics { granularity?: 'day' | 'month'; months: Month[]; listingStatus: Part[]; listingPlatform: Part[]; orderStatus: Part[]; trackingSince: string | null }

// One fixed colour per meaning. Text never wears these colours; a dot or a line carries them.
const BLUE = '#4F8DFF';
const GOLD = '#C28A12';
const GREEN = '#10B981';
const RED = '#EF4444';
const VIOLET = '#8B5CF6';
const PINK = '#EC4899';
const TEAL = '#14B8A6';
const GRAY = '#94A3B8';
const AMBER = '#F3C98B'; // tm-chart-gold: the two lines of the dark chart panel
const ICE = '#7FB2E5';

const STATUS_COLOR: Record<string, string> = { active: GREEN, pending: GOLD, escrow: BLUE, sold: VIOLET, rejected: RED };
const PLATFORM_COLOR: Record<string, string> = { telegram: BLUE, tiktok: VIOLET, youtube: GOLD, instagram: PINK, facebook: TEAL, website: GRAY };
// tm-anfix: order statuses are stored in CAPITALS, so lookups use the lower-case key.
const ORDER_COLOR: Record<string, string> = { completed: GREEN, refunded: RED, cancelled: GRAY, pending_payment: GOLD, funds_held_in_escrow: BLUE, transferred: VIOLET, disputed: PINK, refund_required: TEAL };

interface Series { name: string; color: string; pick: (m: Month) => number }
interface Metric { id: string; label: string; money: boolean; badIsUp: boolean; series: Series[] }

function greeting(t: (s: string) => string): string {
  const h = new Date().getHours();
  return h < 12 ? t('Good morning,') : h < 18 ? t('Good afternoon,') : t('Good evening,');
}

export function AdminGreeting() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <p className="text-lg font-bold">
      {greeting(t)} <span className="text-[var(--blue-text)]">{user?.name.split(' ')[0] ?? ''}</span>
    </p>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (m: string): string => (m.length > 7 ? `${Number(m.slice(8))} ${MONTHS[Number(m.slice(5, 7)) - 1] ?? ''}` : MONTHS[Number(m.slice(5, 7)) - 1] ?? m.slice(5));

const RANGE_LIST: { id: RangeId; label: string; title: string }[] = [
  { id: '7d', label: '7 days', title: 'Analytics (last 7 days)' },
  { id: '30d', label: '30 days', title: 'Analytics (last 30 days)' },
  { id: '6m', label: '6 months', title: 'Analytics (last 6 months)' },
  { id: '12m', label: '12 months', title: 'Analytics (last 12 months)' },
];
const loadRange = (): RangeId => {
  try { const v = localStorage.getItem('tm-admin-range'); if (v === '7d' || v === '30d' || v === '6m' || v === '12m') return v; } catch { /* ignore */ }
  return '6m';
};

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// tm-chart-pro: smooth curve through the points (horizontal tangents, so it never dips below zero or overshoots)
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

/** Change of the last month against the one before it. null when there is nothing to compare. */
function change(vals: number[], halves?: boolean): { text: string; up: boolean } | null {
  // Daily ranges compare the later half with the earlier half (one day against one day is too noisy).
  const h = Math.floor(vals.length / 2);
  const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const now = halves ? total(vals.slice(vals.length - h)) : vals[vals.length - 1] ?? 0;
  const prev = halves ? total(vals.slice(vals.length - 2 * h, vals.length - h)) : vals[vals.length - 2] ?? 0;
  if (now === 0 && prev === 0) return null;
  if (prev === 0) return { text: 'New', up: true };
  const pc = Math.round(((now - prev) / prev) * 100);
  if (pc === 0) return null;
  return { text: `${Math.abs(pc)}%`, up: pc > 0 };
}

function Delta({ vals, badIsUp, halves, partial }: { vals: number[]; badIsUp?: boolean; halves?: boolean; partial?: boolean }) {
  const { t } = useI18n();
  if (partial) return <span className="text-[11px] font-semibold text-slate-500">{t('Month in progress')}</span>;
  const c = change(vals, halves);
  if (!c) return <span className="text-[11px] font-semibold text-slate-500">{t('No change')}</span>;
  const good = badIsUp ? !c.up : c.up;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${good ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/15 text-red-700 dark:text-red-300'}`}>
      <span aria-hidden="true">{c.up ? '▲' : '▼'}</span>
      {c.text}
      <span className="sr-only">{c.up ? t('up') : t('down')}</span>
    </span>
  );
}

function Tile({ label, value, vals, color, active, onClick, badIsUp, halves, partial }: { label: string; value: string; vals: number[]; color: string; active: boolean; onClick: () => void; badIsUp?: boolean; halves?: boolean; partial?: boolean }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border p-2.5 text-left transition ${active ? 'border-[var(--blue)] bg-[var(--blue-soft)]' : 'border-slate-200 bg-white hover:border-slate-300'}`}
    >
      <span className="flex items-start gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <span aria-hidden="true" className="mt-0.5 h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
        <span className="min-w-0 break-words leading-tight">{label}</span>
      </span>
      <span className="mt-1 block truncate text-lg font-extrabold leading-tight tabular-nums">{value}</span>
      <span className="mt-1.5 flex items-center gap-1.5">
        <Delta vals={vals} badIsUp={badIsUp} halves={halves} partial={partial} />
        {!partial && <span className="text-[11px] text-slate-500">{halves ? t('vs earlier days') : t('vs last month')}</span>}
      </span>
    </button>
  );
}

function TrendChart({ months, series, money, title }: { months: Month[]; series: Series[]; money: boolean; title: string }) {
  const { t } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const wide = useWide();
  const W = wide ? 520 : 320, H = wide ? 230 : 180, L = 40, R = 22, T = 14, B = 26;
  const n = months.length;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => months.map(s.pick))));
  const x = (i: number) => (n <= 1 ? L : L + (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const fmt = (v: number) => (money ? formatCompact(v) : String(v));
  const full = (v: number) => (money ? formatETB(v) : String(v));
  const empty = series.every((s) => months.every((m) => s.pick(m) === 0));
  const ticks = max < 2 ? [0, 1] : [0, 0.5, 1]; // no repeated labels on tiny scales
  const point = (clientX: number, rect: DOMRect) => {
    const px = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  };
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}: ${months.map((m) => `${monthName(m.month)} ${series.map((s) => full(s.pick(m))).join(' / ')}`).join(', ')}`}
        className="h-auto w-full touch-pan-y select-none"
        onPointerMove={(e) => point(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerDown={(e) => point(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
      >
        <defs>
          <linearGradient id="tm-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={series[0].color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={series[0].color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((k) => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={y(max * k)} y2={y(max * k)} stroke="currentColor" strokeOpacity={k === 0 ? 0.28 : 0.1} strokeDasharray={k === 0 ? undefined : '3 4'} />
            <text x={L - 6} y={y(max * k) + 3} textAnchor="end" fontSize="9" fill="currentColor" fillOpacity="0.6">{fmt(Math.round(max * k))}</text>
          </g>
        ))}
        {months.map((m, i) => (n > 8 ? (n - 1 - i) % Math.ceil(n / 6) === 0 : true) && (
          <text key={m.month} x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fontWeight={hover === i ? 800 : 500} fill="currentColor" fillOpacity={hover === i ? 0.95 : 0.6}>{monthName(m.month)}</text>
        ))}
        {false && (
          <path d={`M ${x(0)} ${y(0)} ${months.map((m, i) => `L ${x(i)} ${y(series[0].pick(m))}`).join(' ')} L ${x(n - 1)} ${y(0)} Z`} fill="url(#tm-area)" />
        )}
        {n > 1 && series.map((s, si) => (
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
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="currentColor" strokeOpacity="0.3" />}
        {series.map((s) => (
          <g key={s.name}>
            <path fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d={smoothPath(months.map((m, i) => ({ x: x(i), y: y(s.pick(m)) })))} />
            {months.map((m, i) => (i === n - 1 || i === hover) && (
              <circle key={m.month} cx={x(i)} cy={y(s.pick(m))} r={i === hover ? 4.5 : 4} fill={s.color} className="stroke-white dark:stroke-[#141416]" strokeWidth="2" />
            ))}
          </g>
        ))}
      </svg>
      {empty && <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center text-sm font-semibold text-slate-500">{t('No data yet')}</p>}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(70, Math.max(30, (x(hover) / W) * 100))}%` }}
        >
          <p className="font-extrabold">{months[hover].month}</p>
          {series.map((s) => (
            <p key={s.name} className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              <span className="text-slate-500">{s.name}</span>
              <span className="font-extrabold tabular-nums">{full(s.pick(months[hover]))}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function Meter({ value, total, label, color }: { value: number; total: number; label: string; color: string }) {
  const pc = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-slate-400">{label}</p>
        <p className="text-xs tabular-nums text-slate-400">{value} / {total} <span className="ml-1 text-sm font-extrabold text-slate-100">{pc}%</span></p>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${label} ${pc}%`}>
        <span className="block h-full rounded-full" style={{ width: `${pc}%`, background: color }} />
      </div>
    </div>
  );
}

/** Segmented half-circle gauge for one percentage. */
function Gauge({ value, total, label }: { value: number; total: number; label: string }) {
  const pc = total > 0 ? Math.round((value / total) * 100) : 0;
  const N = 21;
  return (
    <svg viewBox="0 0 200 112" className="mx-auto w-full max-w-[220px]" role="img" aria-label={`${label} ${pc}%`}>
      {Array.from({ length: N }, (_, i) => (
        <rect key={i} x="12" y="96" width="24" height="7" rx="3.5" fill={(i + 0.5) / N <= pc / 100 ? AMBER : '#2a2a31'} transform={`rotate(${(i * 180) / (N - 1)} 100 99.5)`} />
      ))}
      <text x="100" y="88" textAnchor="middle" fontSize="28" fontWeight="800" fill="currentColor">{pc}%</text>
      <text x="100" y="106" textAnchor="middle" fontSize="10" fill="#94a3b8">{label}</text>
    </svg>
  );
}

function Donut({ parts, label, colorFor }: { parts: Part[]; label: (k: string) => string; colorFor: (k: string) => string }) {
  const total = parts.reduce((s, p) => s + p.count, 0);
  const rows = [...parts].filter((p) => p.count > 0).sort((a, b) => b.count - a.count);
  if (total === 0) return <p className="py-6 text-center text-sm text-slate-400">-</p>;
  const r = 40, c = 2 * Math.PI * r, gap = rows.length > 1 ? 3 : 0;
  let start = 0;
  return (
    <div className="flex items-center gap-4 min-[900px]:flex-col min-[900px]:items-stretch">
      <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0 min-[900px]:self-center" role="img" aria-label={rows.map((p) => `${label(p.key)} ${Math.round((p.count / total) * 100)}%`).join(', ')}>
        {rows.map((p) => {
          const len = (c * p.count) / total;
          const arc = <circle key={p.key} cx="50" cy="50" r={r} fill="none" stroke={colorFor(p.key)} strokeWidth="11" strokeDasharray={`${Math.max(1, len - gap)} ${c}`} strokeDashoffset={-start} transform="rotate(-90 50 50)" />;
          start += len;
          return arc;
        })}
        <text x="50" y="57" textAnchor="middle" fontSize="20" fontWeight="800" fill="currentColor">{total}</text>
      </svg>
      <ul className="min-w-0 flex-1 divide-y divide-white/10">
        {rows.map((p) => (
          <li key={p.key} className="flex items-center gap-2 py-1.5 text-sm">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colorFor(p.key) }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{label(p.key)}</span>
            <span className="tabular-nums text-slate-400">{p.count}</span>
            <span className="w-10 text-right font-extrabold tabular-nums">{Math.round((p.count / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const BREAKDOWNS = [
  { id: 'status', label: 'Status' },
  { id: 'platform', label: 'Platform' },
  { id: 'orders', label: 'Orders' },
] as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Admin overview. Every number is counted from real records by GET /admin/analytics. */
export default function AdminAnalytics() {
  const { t } = useI18n();
  const [data, setData] = useState<Analytics | null>(null);
  const [breakdown, setBreakdown] = useState<(typeof BREAKDOWNS)[number]['id']>('status');
  const [error, setError] = useState('');
  const [metricId, setMetricId] = useState('money');
  const [range, setRange] = useState<RangeId>(loadRange);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setBusy(true);
    api<Analytics>(`/admin/analytics?range=${range}`)
      .then((d) => { if (live) { setData(d); setError(''); } })
      .catch((e) => live && setError(errorMessage(e)))
      .finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [range]);
  const pickRange = (r: RangeId) => {
    setRange(r);
    try { localStorage.setItem('tm-admin-range', r); } catch { /* ignore */ }
  };
  if (error) return <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</p>;
  if (!data) return <p className="mt-5 text-sm text-slate-500">{t('Loading...')}</p>;

  const m = data.months;
  const daily = data.granularity === 'day';
  const partial = !daily && m[m.length - 1]?.month === new Date().toISOString().slice(0, 7); // tm-chart-pro: the current month is not finished
  const title = t(RANGE_LIST.find((r) => r.id === range)?.title ?? 'Analytics (last 6 months)');
  const nm = (monthly: string, day: string) => t(daily ? day : monthly);
  const sales: Series = { name: nm('Sales volume per month', 'Sales volume'), color: AMBER, pick: (x) => x.salesETB };
  const profit: Series = { name: nm('Profit per month', 'Profit'), color: ICE, pick: (x) => x.profitETB };
  const metrics: Metric[] = [
    { id: 'money', label: t('Sales & profit'), money: true, badIsUp: false, series: [sales, profit] },
    { id: 'users', label: t('Users'), money: false, badIsUp: false, series: [{ name: nm('New users per month', 'New users'), color: BLUE, pick: (x) => x.newUsers }] },
    { id: 'listings', label: t('Listings'), money: false, badIsUp: false, series: [{ name: nm('Listings created per month', 'Listings created'), color: BLUE, pick: (x) => x.listingsCreated }] },
    { id: 'sold', label: t('Sold'), money: false, badIsUp: false, series: [{ name: nm('Accounts sold per month', 'Accounts sold'), color: VIOLET, pick: (x) => x.accountsSold }] },
    { id: 'refunds', label: t('Refunds'), money: true, badIsUp: true, series: [{ name: nm('Refunds per month', 'Refunds'), color: RED, pick: (x) => x.refundedETB }] },
    { id: 'visitors', label: t('Visitors'), money: false, badIsUp: false, series: [{ name: t('Website visitors'), color: TEAL, pick: (x) => x.visitors }, { name: t('Returning visitors'), color: BLUE, pick: (x) => x.returningVisitors ?? 0 }] },
  ];
  const metric = metrics.find((k) => k.id === metricId) ?? metrics[0];
  const sum = (s: Series) => m.reduce((a, x) => a + s.pick(x), 0);
  const count = (parts: Part[], key: string) => parts.find((p) => p.key.toLowerCase() === key.toLowerCase())?.count ?? 0;
  const listingsTotal = data.listingStatus.reduce((a, p) => a + p.count, 0);
  const ordersTotal = data.orderStatus.reduce((a, p) => a + p.count, 0);

  return (
    <section className="mt-7 min-[900px]:mt-4 min-[900px]:grid min-[900px]:grid-cols-3 min-[900px]:items-start min-[900px]:gap-x-3" aria-labelledby="an-title">
      <div className="min-[900px]:order-1 min-[900px]:col-span-3">
        <h2 id="an-title" className="text-lg font-extrabold">{title}</h2>
        <p className="text-sm text-slate-600">{t('All numbers are counted from real records.')}</p>
      </div>

      <section className="dark mt-3 min-w-0 rounded-2xl min-[900px]:order-3 min-[900px]:col-span-2 border border-[#f3c98b]/30 bg-[#121216] p-3 text-[#f5f5f7] shadow-[0_0_32px_-10px_rgb(243_201_139/0.35)] sm:p-4">
      <div className="mb-3 flex gap-1 rounded-full border border-slate-200 bg-white p-1" role="group" aria-label={t('Time range')} aria-busy={busy}>
        {RANGE_LIST.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={r.id === range}
            onClick={() => pickRange(r.id)}
            className={`min-h-9 flex-1 rounded-full px-2 text-xs font-extrabold transition ${r.id === range ? 'bg-[var(--blue)] text-white dark:text-[#050505]' : 'text-slate-600'}`}
          >
            {t(r.label)}
          </button>
        ))}
      </div>

        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={title}>
          {metrics.map((k) => (
            <button
              key={k.id}
              type="button"
              role="tab"
              aria-selected={k.id === metric.id}
              onClick={() => setMetricId(k.id)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition ${k.id === metric.id ? 'border-[var(--blue)] bg-[var(--blue)] text-white dark:text-[#050505]' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}
            >
              {k.label}
            </button>
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
          {metric.series.map((s) => (
            <li key={s.name} className="flex items-center gap-2 text-sm">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              <span className="text-slate-600">{s.name}</span>
              <span className="font-extrabold tabular-nums">{metric.money ? formatETB(sum(s)) : sum(s)}</span>
              <Delta vals={m.map(s.pick)} badIsUp={metric.badIsUp} halves={daily} partial={partial} />
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <TrendChart months={m} series={metric.series} money={metric.money} title={metric.label} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 min-[900px]:grid-cols-2">
          {[
            { label: t('Orders completed'), key: 'completed' },
            { label: t('Disputed now'), key: 'disputed' },
            { label: t('Refunded'), key: 'refunded' },
          ].map((x) => (
            <div key={x.key} className={`rounded-xl border border-white/10 bg-[#16161b] p-2.5 ${x.key === 'completed' ? 'min-[900px]:hidden' : ''}`}>
              <p className="text-[10px] font-semibold leading-tight text-slate-400">{x.label}</p>
              <p className="mt-1 text-base font-extrabold tabular-nums">{ordersTotal > 0 ? `${Math.round((count(data.orderStatus, x.key) / ordersTotal) * 100)}%` : '-'}</p>
            </div>
          ))}
        </div>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-bold text-[var(--blue-text)]">{t('View as table')}</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-xs">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-1.5 pr-2 font-semibold">{t(daily ? 'Day' : 'Month')}</th>
                  <th className="px-2 font-semibold">{nm('Sales volume per month', 'Sales volume')}</th>
                  <th className="px-2 font-semibold">{nm('Profit per month', 'Profit')}</th>
                  <th className="px-2 font-semibold">{nm('Accounts sold per month', 'Accounts sold')}</th>
                  <th className="px-2 font-semibold">{nm('New users per month', 'New users')}</th>
                  <th className="px-2 font-semibold">{nm('Refunds per month', 'Refunds')}</th>
                  <th className="pl-2 font-semibold">{t('Website visitors')}</th>
                <th className="pl-2 font-semibold">{t('Returning visitors')}</th>
                </tr>
              </thead>
              <tbody>
                {m.map((x) => (
                  <tr key={x.month} className="border-t border-slate-200 tabular-nums">
                    <td className="py-1.5 pr-2 font-bold">{x.month}</td>
                    <td className="px-2">{formatETB(x.salesETB)}</td>
                    <td className="px-2">{formatETB(x.profitETB)}</td>
                    <td className="px-2">{x.accountsSold}</td>
                    <td className="px-2">{x.newUsers}</td>
                    <td className="px-2">{formatETB(x.refundedETB)}</td>
                    <td className="pl-2">{x.visitors}</td>
                <td className="pl-2">{x.returningVisitors ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <p className="mt-2 text-xs text-slate-500">{t(daily ? 'Visitors (unique per day).' : 'Visitors per month (unique per day).')}{data.trackingSince ? ` ${t('Counting started on')} ${data.trackingSince}.` : ''}</p>
      </section>

      <div className={`mt-3 grid grid-cols-2 gap-3 transition-opacity lg:grid-cols-4 min-[900px]:order-2 min-[900px]:col-span-3 min-[900px]:grid-cols-4 ${busy ? 'opacity-60' : ''}`}>
        <Tile halves={daily} partial={partial} label={nm('Sales volume per month', 'Sales volume')} value={formatETB(sum(sales))} vals={m.map(sales.pick)} color={BLUE} active={metricId === 'money'} onClick={() => setMetricId('money')} />
        <Tile halves={daily} partial={partial} label={nm('Profit per month', 'Profit')} value={formatETB(sum(profit))} vals={m.map(profit.pick)} color={GREEN} active={false} onClick={() => setMetricId('money')} />
        <Tile halves={daily} partial={partial} label={nm('Accounts sold per month', 'Accounts sold')} value={String(m.reduce((a, x) => a + x.accountsSold, 0))} vals={m.map((x) => x.accountsSold)} color={VIOLET} active={metricId === 'sold'} onClick={() => setMetricId('sold')} />
        <Tile halves={daily} partial={partial} label={nm('New users per month', 'New users')} value={String(m.reduce((a, x) => a + x.newUsers, 0))} vals={m.map((x) => x.newUsers)} color={BLUE} active={metricId === 'users'} onClick={() => setMetricId('users')} />
      </div>

      <section className="dark mt-3 min-w-0 min-[900px]:order-4 rounded-2xl border border-[#F3C98B]/30 bg-[#121216] p-4 text-slate-100 shadow-sm">
        <h3 className="text-sm font-extrabold text-[#F3C98B]">{t('Conversion')}</h3>
        <div className="mt-3 hidden min-[900px]:block">
          <Gauge value={count(data.orderStatus, 'completed')} total={ordersTotal} label={t('Orders completed')} />
        </div>
        <div className="mt-3 space-y-3">
          <Meter value={count(data.listingStatus, 'sold')} total={listingsTotal} label={t('Listings sold')} color={AMBER} />
          {/* on desktop the gauge above already shows this */}
          <div className="min-[900px]:hidden">
            <Meter value={count(data.orderStatus, 'completed')} total={ordersTotal} label={t('Orders completed')} color={ICE} />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-white/5 p-1">
          {BREAKDOWNS.map((b) => (
            <button key={b.id} type="button" aria-pressed={breakdown === b.id} onClick={() => setBreakdown(b.id)} className={`rounded-full px-2 py-1.5 text-xs font-extrabold ${breakdown === b.id ? 'bg-[#F3C98B] text-[#121216]' : 'text-slate-400'}`}>{t(b.label)}</button>
          ))}
        </div>
        <div className="mt-4">
          {breakdown === 'status' && <Donut parts={data.listingStatus} label={(k) => t(cap(k))} colorFor={(k) => STATUS_COLOR[k] ?? GRAY} />}
          {breakdown === 'platform' && <Donut parts={data.listingPlatform} label={(k) => t(cap(k))} colorFor={(k) => PLATFORM_COLOR[k] ?? GRAY} />}
          {breakdown === 'orders' && <Donut parts={data.orderStatus} label={(k) => t(cap(k))} colorFor={(k) => ORDER_COLOR[k.toLowerCase()] ?? GRAY} />}
        </div>
      </section>
    </section>
  );
}
