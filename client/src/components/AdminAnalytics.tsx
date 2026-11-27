import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { formatCompact, formatETB } from '../lib/format';

interface Month { month: string; newUsers: number; listingsCreated: number; accountsSold: number; salesETB: number; profitETB: number; refundedETB: number; visitors: number }
interface Part { key: string; count: number }
interface Analytics { months: Month[]; listingStatus: Part[]; listingPlatform: Part[]; orderStatus: Part[]; trackingSince: string | null }

function Bars({ title, data, pick, color, money }: { title: string; data: Month[]; pick: (m: Month) => number; color: string; money?: boolean }) {
  const max = Math.max(1, ...data.map(pick));
  const total = data.reduce((s, m) => s + pick(m), 0);
  const W = 300, H = 120, pad = 18;
  const bw = (W - pad) / data.length;
  return (
    <section className="tm-blue-ui rounded-3xl border-2 border-[var(--blue)] bg-white p-4 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{title}</h3>
        <span className="text-sm font-extrabold tabular-nums">{money ? formatETB(total) : total}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${data.map((m) => `${m.month} ${pick(m)}`).join(', ')}`} className="mt-2 h-auto w-full">
        <line x1="0" x2={W} y1={H - pad} y2={H - pad} stroke="currentColor" strokeOpacity="0.2" />
        {data.map((m, i) => {
          const v = pick(m);
          const h = Math.max(v > 0 ? 3 : 0, ((H - pad - 14) * v) / max);
          const x = i * bw + bw * 0.18;
          return (
            <g key={m.month}>
              <rect x={x} y={H - pad - h} width={bw * 0.64} height={h} rx="4" fill={color}><title>{`${m.month}: ${money ? formatETB(v) : v}`}</title></rect>
              {v > 0 && <text x={x + bw * 0.32} y={H - pad - h - 3} textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor">{money ? formatCompact(v) : v}</text>}
              <text x={x + bw * 0.32} y={H - 4} textAnchor="middle" fontSize="9" fill="currentColor" fillOpacity="0.65">{m.month.slice(5)}</text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function Share({ title, parts, label }: { title: string; parts: Part[]; label: (k: string) => string }) {
  const total = parts.reduce((s, p) => s + p.count, 0);
  const rows = [...parts].sort((a, b) => b.count - a.count);
  return (
    <section className="tm-blue-ui rounded-3xl border-2 border-[var(--blue)] bg-white p-4 shadow-sm">
      <h3 className="text-sm font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{title}</h3>
      {total === 0 ? <p className="mt-3 text-sm text-slate-500">-</p> : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((p) => {
            const pc = Math.round((p.count / total) * 100);
            return (
              <li key={p.key}>
                <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">{label(p.key)}</span><span className="font-extrabold tabular-nums">{pc}% <span className="text-xs font-semibold text-slate-500">({p.count})</span></span></div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="img" aria-label={`${label(p.key)} ${pc}%`}><div className="h-full rounded-full bg-[var(--blue)]" style={{ width: `${pc}%` }} /></div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// tm-admin-crm: CRM-style overview on top of the monthly graphs. Every number is counted from real records.
function greeting(t: (s: string) => string) {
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

function Spark({ values, color = '#10b981' }: { values: number[]; color?: string }) {
  const max = Math.max(...values, 1);
  const w = 100, h = 28;
  const pts = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * w},${h - 2 - (v / max) * (h - 6)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-7 w-full" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Kpi({ label, value, series, money }: { label: string; value: number; series: number[]; money?: boolean }) {
  const last = series[series.length - 1] ?? 0;
  const prev = series[series.length - 2] ?? 0;
  const change = prev > 0 ? Math.round(((last - prev) / prev) * 100) : null;
  return (
    <div className="tm-blue-ui rounded-3xl border-2 border-[var(--blue)] bg-white p-4 shadow-sm">
      <p className="text-[11px] font-bold uppercase leading-tight tracking-wide text-slate-600">{label}</p>
      <p className="mt-1 truncate text-xl font-extrabold tabular-nums">{money ? formatETB(value) : value}</p>
      {change !== null && <p className={`text-xs font-bold ${change >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{change >= 0 ? '▲' : '▼'} {Math.abs(change)}%</p>}
      <Spark values={series} />
    </div>
  );
}

function TwoAreas({ labels, a, b, aName, bName }: { labels: string[]; a: number[]; b: number[]; aName: string; bName: string }) {
  const max = Math.max(...a, ...b, 1);
  const w = 300, h = 130, pad = 8;
  const x = (i: number) => pad + (i / Math.max(a.length - 1, 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);
  const path = (vals: number[]) => vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join(' ');
  const area = (vals: number[]) => `${path(vals)} L${x(vals.length - 1)},${h - pad} L${x(0)},${h - pad} Z`;
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-40 w-full" role="img" aria-label={`${aName}, ${bName}`}>
        <defs>
          <linearGradient id="tm-a1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity="0.35" /><stop offset="100%" stopColor="#10b981" stopOpacity="0" /></linearGradient>
          <linearGradient id="tm-a2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#D49A1B" stopOpacity="0.35" /><stop offset="100%" stopColor="#D49A1B" stopOpacity="0" /></linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={pad} x2={w - pad} y1={pad + g * (h - pad * 2)} y2={pad + g * (h - pad * 2)} stroke="currentColor" strokeOpacity="0.12" />)}
        <path d={area(a)} fill="url(#tm-a1)" />
        <path d={path(a)} fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={area(b)} fill="url(#tm-a2)" />
        <path d={path(b)} fill="none" stroke="#D49A1B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] font-bold text-slate-500">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
      <div className="mt-2 flex gap-4 text-xs font-bold">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />{aName}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#D49A1B]" />{bName}</span>
      </div>
    </div>
  );
}

function Ring({ percent, label, detail }: { percent: number; label: string; detail: string }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <div className="text-center">
      <div className="relative mx-auto h-32 w-32" role="img" aria-label={`${percent}% ${label}`}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="9" />
          <circle cx="50" cy="50" r={r} fill="none" stroke="#10b981" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(percent / 100) * c} ${c}`} />
        </svg>
        <p className="absolute inset-0 grid place-items-center text-2xl font-extrabold tabular-nums">{percent}%</p>
      </div>
      <p className="mt-1 text-sm font-extrabold">{label}</p>
      <p className="text-xs text-slate-500">{detail}</p>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Admin overview graphs. Everything comes from GET /admin/analytics (counted in the database); site visits are not tracked, so none are shown. */
export default function AdminAnalytics() {
  const { t } = useI18n();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api<Analytics>('/admin/analytics').then((d) => live && setData(d)).catch((e) => live && setError(errorMessage(e)));
    return () => { live = false; };
  }, []);
  if (error) return <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</p>;
  if (!data) return <p className="mt-5 text-sm text-slate-500">{t('Loading...')}</p>;
  const m = data.months;
  const sum = (pick: (x: Month) => number) => m.reduce((s, x) => s + pick(x), 0);
  const listTotal = data.listingStatus.reduce((s, p) => s + p.count, 0);
  const listSold = data.listingStatus.find((p) => p.key === 'sold')?.count ?? 0;
  const ordTotal = data.orderStatus.reduce((s, p) => s + p.count, 0);
  const ordDone = data.orderStatus.find((p) => p.key === 'COMPLETED')?.count ?? 0;
  const pctOf = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  return (
    <section className="mt-6" aria-labelledby="an-title">
      <h2 id="an-title" className="text-lg font-extrabold">{t('Analytics (last 6 months)')}</h2>
      <p className="text-sm text-slate-600">{t('All numbers are counted from real records.')}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label={t('Profit per month')} value={sum((x) => x.profitETB)} series={m.map((x) => x.profitETB)} money />
        <Kpi label={t('Sales volume per month')} value={sum((x) => x.salesETB)} series={m.map((x) => x.salesETB)} money />
        <Kpi label={t('Accounts sold per month')} value={sum((x) => x.accountsSold)} series={m.map((x) => x.accountsSold)} />
        <Kpi label={t('New users per month')} value={sum((x) => x.newUsers)} series={m.map((x) => x.newUsers)} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <section className="tm-blue-ui rounded-3xl border-2 border-[var(--blue)] bg-white p-4 shadow-sm sm:col-span-2">
          <h3 className="text-sm font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Sales and profit')}</h3>
          <div className="mt-3"><TwoAreas labels={m.map((x) => x.month.slice(5))} a={m.map((x) => x.salesETB)} b={m.map((x) => x.profitETB)} aName={t('Sales volume per month')} bName={t('Profit per month')} /></div>
        </section>
        <section className="tm-blue-ui grid grid-cols-2 gap-2 rounded-3xl border-2 border-[var(--blue)] bg-white p-4 shadow-sm sm:grid-cols-1">
          <Ring percent={pctOf(listSold, listTotal)} label={t('Listings sold')} detail={`${listSold} / ${listTotal}`} />
          <Ring percent={pctOf(ordDone, ordTotal)} label={t('Orders completed')} detail={`${ordDone} / ${ordTotal}`} />
        </section>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Bars title={t('New users per month')} data={m} pick={(x) => x.newUsers} color="#4F8DFF" />
        <Bars title={t('Profit per month')} data={m} pick={(x) => x.profitETB} color="#D49A1B" money />
        <Bars title={t('Sales volume per month')} data={m} pick={(x) => x.salesETB} color="#4F8DFF" money />
        <Bars title={t('Accounts sold per month')} data={m} pick={(x) => x.accountsSold} color="#D49A1B" />
        <Bars title={t('Listings created per month')} data={m} pick={(x) => x.listingsCreated} color="#4F8DFF" />
        <Bars title={t('Refunds per month')} data={m} pick={(x) => x.refundedETB} color="#EF4444" money />
        <Share title={t('Listings by status')} parts={data.listingStatus} label={(k) => t(cap(k))} />
        <Share title={t('Listings by platform')} parts={data.listingPlatform} label={(k) => t(cap(k))} />
        <Share title={t('Order results')} parts={data.orderStatus} label={(k) => t(cap(k))} />
        <Bars title={t('Website visitors')} data={m} pick={(x) => x.visitors} color="#4F8DFF" />
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('Visitors per month (unique per day).')} {data.trackingSince ? `${t('Counting started on')} ${data.trackingSince}.` : t('Counting starts with the first visit; earlier months show 0.')}</p>
    </section>
  );
}
