import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';
import { useWide } from '../lib/useWide';
import type { SellerEarnings, Wallet, WithdrawalRow } from '../types';

const DAY = 24 * 3600 * 1000;

// Desktop side menu: the pages a member already has.
const SIDE_MENU = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/sell', label: 'Sell an account' },
  { to: '/my-listings', label: 'My channels' },
  { to: '/orders', label: 'My orders' },
  { to: '/wallet', label: 'My wallet' },
  { to: '/support', label: 'Support' },
  { to: '/account', label: 'Account' },
];

function Icon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Tile({ label, value, icon, spark }: { label: string; value: ReactNode; icon: string; spark?: number[] }) {
  return (
    <div className="tm-gold-card tm-blue tm-fixed rounded-3xl border-2 border-[var(--blue)] bg-white p-4 shadow-sm min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-bold uppercase leading-tight tracking-wide text-slate-600">{label}</p>
        <span className="text-[var(--blue-text)]"><Icon d={icon} /></span>
      </div>
      <p className="mt-2 truncate text-2xl font-extrabold tabular-nums">{value}</p>
      {spark && spark.some((v) => v > 0) && <Spark values={spark} />}
    </div>
  );
}

function Row({ label, amount, count, tone }: { label: string; amount: number; count: number; tone: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--blue)] px-4 py-3">
      <div className="min-w-0">
        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}`}>{label}</span>
        <p className="mt-1 truncate text-xl font-extrabold tabular-nums">{formatETB(amount)}</p>
      </div>
      <span className="grid h-9 min-w-9 place-items-center rounded-full border border-[var(--blue)] px-2 text-base font-extrabold tabular-nums text-[var(--blue-text)]">{count}</span>
    </div>
  );
}

function Split({ title, a, b, aLabel, bLabel }: { title: string; a: number; b: number; aLabel: string; bLabel: string }) {
  const total = a + b;
  const pa = total ? Math.round((a / total) * 100) : 0;
  const pb = total ? Math.round((b / total) * 100) : 0;
  return (
    <div className="tm-tile">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-slate-600">{title}</span>
        <span className="font-bold">{pa}% {aLabel} · {pb}% {bLabel}</span>
      </div>
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="img" aria-label={`${pa}% ${aLabel}, ${pb}% ${bLabel}`}>
        <span className="bg-emerald-500" style={{ width: `${pa}%` }} />
        <span className="bg-amber-400" style={{ width: `${pb}%` }} />
      </div>
    </div>
  );
}

// tm-dash-v2: CRM-style overview (greeting, trend lines, sales chart, gauge, recent sales). Real numbers only.
function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  const w = 100, h = 28;
  const pts = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * w},${h - 2 - (v / max) * (h - 6)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-7 w-full text-emerald-500" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function AreaChart({ labels, values }: { labels: string[]; values: number[] }) {
  const wide = useWide();
  const max = Math.max(...values, 1);
  const w = wide ? 520 : 300, h = wide ? 190 : 120, pad = 6;
  const x = (i: number) => pad + (i / Math.max(values.length - 1, 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);
  const line = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join(' ');
  const area = `${line} L${x(values.length - 1)},${h - pad} L${x(0)},${h - pad} Z`;
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className={`${wide ? 'h-auto' : 'h-36'} w-full text-emerald-500`} role="img" aria-label="Sales over time">
        <defs>
          <linearGradient id="tm-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={pad} x2={w - pad} y1={pad + g * (h - pad * 2)} y2={pad + g * (h - pad * 2)} stroke="currentColor" strokeOpacity="0.12" />)}
        <path d={area} fill="url(#tm-area)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3" fill="currentColor" />)}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] font-bold text-slate-500">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
    </div>
  );
}

function Gauge({ percent, label }: { percent: number; label: string }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto h-36 w-36" role="img" aria-label={`${percent}% ${label}`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="9" />
        {percent > 0 && <circle cx="50" cy="50" r={r} fill="none" stroke="#10B981" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(percent / 100) * c} ${c}`} />}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-3xl font-extrabold tabular-nums">{percent}%</p>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
        </div>
      </div>
    </div>
  );
}

/** The seller's overview. Every figure comes from the server (wallet, earnings, own listings); the 30-day filter only decides which rows are counted. */
export default function DashboardPage() {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const wide = useWide();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [earn, setEarn] = useState<SellerEarnings | null>(null);
  const [listings, setListings] = useState<{ status: string }[]>([]);
  const [paid, setPaid] = useState<{ totalETB: number; count: number; items: { id: string; date: string; listing: string; status: string; amountETB: number }[] } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    if (!user || user.role === 'admin') return;
    Promise.all([
      api<{ wallet: Wallet; withdrawals: WithdrawalRow[] }>('/wallet'),
      api<SellerEarnings>('/wallet/earnings'),
      api<{ items: { status: string }[] }>('/listings?mine=true&limit=50'),
    ])
      .then(([w, e, l]) => {
        if (!live) return;
        setWallet(w.wallet);
        setWithdrawals(w.withdrawals);
        setEarn(e);
        setListings(l.items);
      })
      .catch((e) => live && setError(errorMessage(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [user]);

  // What this person paid as a BUYER (confirmed payments only, from the server).
  useEffect(() => {
    let live = true;
    if (!user || user.role === 'admin') return undefined;
    api<{ totalETB: number; count: number; items: { id: string; date: string; listing: string; status: string; amountETB: number }[] }>('/my-payments')
      .then((r) => { if (live) setPaid(r); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [user]);

  const stats = useMemo(() => {
    const since = Date.now() - 30 * DAY;
    const wd = withdrawals.filter((w) => new Date(w.createdAt).getTime() >= since);
    const sum = (rows: WithdrawalRow[]) => rows.reduce((s, r) => s + r.amountETB, 0);
    const paid = wd.filter((w) => w.status === 'paid');
    const open = wd.filter((w) => w.status === 'requested' || w.status === 'processing');
    const rej = wd.filter((w) => w.status === 'rejected');
    const sales = (earn?.sales ?? []).filter((s) => new Date(s.date).getTime() >= since);
    const by = (k: string) => sales.filter((s) => s.payout === k);
    const sumS = (rows: typeof sales) => rows.reduce((s, r) => s + r.netETB, 0);
    return {
      wd: { paid, open, rej, paidSum: sum(paid), openSum: sum(open), rejSum: sum(rej), any: wd.length > 0 },
      es: { rel: by('released'), esc: by('in_escrow'), ref: by('refunded'), relSum: sumS(by('released')), escSum: sumS(by('in_escrow')), refSum: sumS(by('refunded')), any: sales.length > 0 },
      sold: listings.filter((l) => l.status === 'sold').length,
      live: listings.filter((l) => l.status === 'active').length,
      total: listings.length,
    };
  }, [withdrawals, earn, listings]);

  if (user?.role === 'admin') {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-extrabold">{t('Dashboard')}</h1>
        <p className="mt-2 text-slate-600">{t('Admins manage the platform from the admin dashboard.')}</p>
        <Link to="/admin" className="mt-4 inline-block rounded-full bg-blue-600 px-5 py-2.5 text-sm font-bold text-white">{t('Admin dashboard')}</Link>
      </main>
    );
  }

  const first = user?.name.split(' ')[0] ?? '';
  const hour = new Date().getHours();
  const greet = hour < 12 ? t('Good morning,') : hour < 18 ? t('Good afternoon,') : t('Good evening,');
  const kept = (earn?.sales ?? []).filter((x) => x.payout !== 'refunded');
  const monthFmt = new Intl.DateTimeFormat(lang === 'am' ? 'am-ET' : 'en', { month: 'short' });
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    return { y: d.getFullYear(), m: d.getMonth(), label: monthFmt.format(d) };
  });
  const monthly = months.map((mo) => kept.filter((x) => { const d = new Date(x.date); return d.getFullYear() === mo.y && d.getMonth() === mo.m; }).reduce((a, x) => a + x.netETB, 0));
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const end = Date.now() - (7 - i) * 7 * DAY, start = end - 7 * DAY;
    return kept.filter((x) => { const tm = new Date(x.date).getTime(); return tm > start && tm <= end; }).reduce((a, x) => a + x.netETB, 0);
  });
  const soldPct = stats.total ? Math.round((stats.sold / stats.total) * 100) : 0;
  const recent = [...(earn?.sales ?? [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 4);
  const PAYOUT_LABEL = { in_escrow: 'In escrow', released: 'Released to you', refunded: 'Refunded to buyer' } as const;
  const PAYOUT_TONE = { in_escrow: 'border-amber-500/60 bg-amber-500/15 text-amber-600', released: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-600', refunded: 'border-slate-400/60 bg-slate-500/15 text-slate-500' } as const;
  const empty = <p className="tm-tile grid min-h-24 place-items-center text-center text-sm text-slate-500">{t('No activity in the last 30 days.')}</p>;

  return (
    <main className={wide ? 'dark grid w-full grid-cols-[190px_minmax(0,1fr)] items-start gap-4 bg-[#0b0b0e] p-4 text-slate-100' : 'mx-auto w-full max-w-3xl px-4 py-6'}>
      {wide && (
        <nav aria-label={t('Dashboard')} className="sticky top-20 rounded-2xl border border-[#F3C98B]/25 bg-[#121216] p-2">
          {SIDE_MENU.map((x) => (
            <Link key={x.to} to={x.to} aria-current={x.to === '/dashboard' ? 'page' : undefined} className={`mb-1 block rounded-xl px-3 py-2 text-sm font-bold ${x.to === '/dashboard' ? 'bg-[#F3C98B] text-[#121216]' : 'text-slate-300 hover:bg-white/5'}`}>
              {t(x.label)}
            </Link>
          ))}
        </nav>
      )}
      <div className="min-w-0">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
        {greet} <span className="text-[var(--blue-text)]">{first}</span>
      </h1>
      <p className="text-sm text-slate-600">{t('Your sales, payouts and activity in one place.')}</p>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
      {loading && !error && <p className="mt-6 text-sm text-slate-500">{t('Loading...')}</p>}

      {!loading && !error && (
        <div className="min-[900px]:grid min-[900px]:grid-cols-6 min-[900px]:gap-x-3">
          <div className="mt-5 grid grid-cols-2 gap-3 min-[900px]:col-span-6 min-[900px]:grid-cols-4">
            <Tile label={t('Available balance')} value={formatETB(wallet?.availableETB ?? 0)} icon="M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2" />
            <Tile label={t('Income')} value={formatETB(earn?.totals.netProceedsETB ?? 0)} icon="M4 19V9M10 19V5M16 19v-7M22 19H2" spark={weekly} />
            <Tile label={t('Payout in progress')} value={formatETB(earn?.totals.pendingPayoutETB ?? 0)} icon="M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18" />
            <Tile label={t('On sale now')} value={stats.live} icon="M3 12l9-9 9 9M5 10v10h14V10" />
            <Tile label={t('Sold accounts')} value={stats.sold} icon="M5 12.5l4.5 4.5L19 7.5" />
            <Tile label={t('Total listings')} value={stats.total} icon="M4 6h16M4 12h16M4 18h10" />
            <Tile label={t('You paid (confirmed)')} value={formatETB(paid?.totalETB ?? 0)} icon="M3 7h18v12H3zM3 7l2-3h14l2 3M12 11v4M10 13h4" />
          </div>
          <Link to="/wallet" className="min-[900px]:col-span-6 mt-4 flex min-h-12 items-center justify-center rounded-2xl border border-[var(--blue)] bg-[var(--blue)] px-5 text-base font-extrabold text-white dark:text-[#050505]">{t('Request a payout')}</Link>

          <section className="mt-6 rounded-3xl border-2 border-[var(--blue)] bg-white p-5 shadow-sm min-[900px]:mt-3 min-[900px]:col-span-4 min-[900px]:self-stretch min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]" aria-labelledby="chart-title">
            <h2 id="chart-title" className="text-base font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Sales over time')}</h2>
            <p className="text-sm text-slate-600">{t('What you receive from sales each month. Refunds are not counted.')}</p>
            <div className="mt-4">
              {monthly.some((v) => v > 0) ? <AreaChart labels={months.map((mo) => mo.label)} values={monthly} /> : <p className="tm-tile grid min-h-24 place-items-center text-center text-sm text-slate-500">{t('No sales yet.')}</p>}
            </div>
          </section>

          <section className="mt-6 rounded-3xl border-2 border-[var(--blue)] bg-white p-5 shadow-sm min-[900px]:mt-3 min-[900px]:col-span-2 min-[900px]:self-stretch min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]" aria-labelledby="gauge-title">
            <h2 id="gauge-title" className="text-base font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Sold listings')}</h2>
            <p className="text-sm text-slate-600">{stats.sold} / {stats.total} {t('of your listings are sold')}</p>
            <div className="mt-4"><Gauge percent={soldPct} label={t('Sold')} /></div>
          </section>

          <section className="mt-6 rounded-3xl border-2 border-[var(--blue)] bg-white p-5 shadow-sm min-[900px]:mt-3 min-[900px]:col-span-3 min-[900px]:self-stretch min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]" aria-labelledby="recent-title">
            <h2 id="recent-title" className="text-base font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Recent sales')}</h2>
            <ul className="mt-3 space-y-2">
              {recent.length === 0 && <li className="tm-tile grid min-h-24 place-items-center text-center text-sm text-slate-500">{t('No sales yet.')}</li>}
              {recent.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--blue)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{x.listing}</p>
                    <p className="text-xs text-slate-500">{new Date(x.date).toLocaleDateString()}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-extrabold tabular-nums">{formatETB(x.netETB)}</p>
                    <span className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${PAYOUT_TONE[x.payout]}`}>{t(PAYOUT_LABEL[x.payout])}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-6 rounded-3xl border-2 border-[var(--blue)] bg-white p-5 shadow-sm min-[900px]:mt-3 min-[900px]:col-span-3 min-[900px]:self-stretch min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]" aria-labelledby="paid-title">
            <h2 id="paid-title" className="text-base font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Your purchases')}</h2>
            <p className="text-sm text-slate-600">{t('Money you paid, confirmed by the administrator.')}</p>
            <ul className="mt-3 space-y-2">
              {(paid?.items ?? []).length === 0 && <li className="tm-tile grid min-h-24 place-items-center text-center text-sm text-slate-500">{t('No confirmed payments yet.')}</li>}
              {(paid?.items ?? []).map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--blue)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{x.listing}</p>
                    <p className="text-xs text-slate-500">{new Date(x.date).toLocaleDateString()}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-extrabold tabular-nums">{formatETB(x.amountETB)}</p>
                    <span className="mt-1 inline-block rounded-full border border-emerald-500/60 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600">{x.status === 'COMPLETED' ? t('Completed') : t('In escrow')}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-6 rounded-3xl border-2 border-[var(--blue)] bg-white p-5 shadow-sm min-[900px]:mt-3 min-[900px]:col-span-3 min-[900px]:self-stretch min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]" aria-labelledby="wd-title">
            <h2 id="wd-title" className="text-base font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Withdrawal analytics')}</h2>
            <p className="text-sm text-slate-600">{t('Your payout requests over the last 30 days')}</p>
            <div className="mt-4 space-y-3">
              <Row label={t('Paid out')} amount={stats.wd.paidSum} count={stats.wd.paid.length} tone="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200" />
              <Row label={t('In progress')} amount={stats.wd.openSum} count={stats.wd.open.length} tone="border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-200" />
              <Row label={t('Rejected')} amount={stats.wd.rejSum} count={stats.wd.rej.length} tone="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200" />
              <Split title={t('Payout progress')} a={stats.wd.paidSum} b={stats.wd.openSum} aLabel={t('Paid out')} bLabel={t('In progress')} />
              {!stats.wd.any && empty}
            </div>
            <Link to="/wallet" className="mt-4 inline-block text-sm font-bold text-[var(--blue-text)] hover:underline">{t('Request a payout')} →</Link>
          </section>

          <section className="mt-6 rounded-3xl border-2 border-[var(--blue)] bg-white p-5 shadow-sm min-[900px]:mt-3 min-[900px]:col-span-3 min-[900px]:self-stretch min-[900px]:!border min-[900px]:!border-[#F3C98B]/30 min-[900px]:!bg-[#121216]" aria-labelledby="es-title">
            <h2 id="es-title" className="text-base font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Earning analytics')}</h2>
            <p className="text-sm text-slate-600">{t('Sales released to you, or still held in escrow, over the last 30 days')}</p>
            <div className="mt-4 space-y-3">
              <Row label={t('Released to you')} amount={stats.es.relSum} count={stats.es.rel.length} tone="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200" />
              <Row label={t('In escrow')} amount={stats.es.escSum} count={stats.es.esc.length} tone="border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-200" />
              <Row label={t('Refunded to buyer')} amount={stats.es.refSum} count={stats.es.ref.length} tone="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200" />
              <Split title={t('Sales progress')} a={stats.es.relSum} b={stats.es.escSum} aLabel={t('Released')} bLabel={t('In escrow')} />
              {!stats.es.any && empty}
            </div>
          </section>
        </div>
      )}
      </div>
    </main>
  );
}
