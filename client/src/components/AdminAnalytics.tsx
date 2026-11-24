import { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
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
  return (
    <section className="mt-6" aria-labelledby="an-title">
      <h2 id="an-title" className="text-lg font-extrabold">{t('Analytics (last 6 months)')}</h2>
      <p className="text-sm text-slate-600">{t('All numbers are counted from real records.')}</p>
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
