import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';
import type { SellerEarnings, Wallet, WithdrawalRow } from '../types';

const DAY = 24 * 3600 * 1000;

function Icon({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Tile({ label, value, tone, icon }: { label: string; value: ReactNode; tone: string; icon: string }) {
  return (
    <div className="tm-card p-3.5">
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon d={icon} /></span>
      <p className="mt-3 text-xs font-semibold leading-tight text-slate-600">{label}</p>
      <p className="mt-1 truncate text-2xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}

function Row({ label, amount, count, tone }: { label: string; amount: number; count: number; tone: string }) {
  return (
    <div className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${tone}`}>
      <div>
        <p className="text-sm font-bold">{label}</p>
        <p className="text-xl font-extrabold tabular-nums">{formatETB(amount)}</p>
      </div>
      <span className="text-lg font-bold tabular-nums">{count}</span>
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

/** The seller's overview. Every figure comes from the server (wallet, earnings, own listings); the 30-day filter only decides which rows are counted. */
export default function DashboardPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [earn, setEarn] = useState<SellerEarnings | null>(null);
  const [listings, setListings] = useState<{ status: string }[]>([]);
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
  const empty = <p className="tm-tile grid min-h-24 place-items-center text-center text-sm text-slate-500">{t('No activity in the last 30 days.')}</p>;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
        {t('Welcome back,')} <span className="text-[var(--gold-text)]">{first}</span>
      </h1>
      <p className="text-sm text-slate-600">{t('Your sales, payouts and activity in one place.')}</p>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
      {loading && !error && <p className="mt-6 text-sm text-slate-500">{t('Loading...')}</p>}

      {!loading && !error && (
        <>
          <section className="tm-hero mt-5 overflow-hidden rounded-3xl border border-[var(--gold)] bg-gradient-to-br from-[#050505] via-[#111113] to-[#2a1f08] p-5 text-white shadow-lg">
            <p className="text-sm font-semibold text-[#7DB0FF]">{t('Available balance')}</p>
            <p className="mt-1 truncate text-4xl font-extrabold tabular-nums text-[#E8B93C]">{formatETB(wallet?.availableETB ?? 0)}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="text-xs text-white/70">{t('Payout in progress')}</p>
                <p className="mt-0.5 truncate font-extrabold tabular-nums">{formatETB(earn?.totals.pendingPayoutETB ?? 0)}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="text-xs text-white/70">{t('Income')}</p>
                <p className="mt-0.5 truncate font-extrabold tabular-nums">{formatETB(earn?.totals.netProceedsETB ?? 0)}</p>
              </div>
            </div>
            <Link to="/wallet" className="mt-4 flex min-h-12 items-center justify-center rounded-2xl bg-[#E8B93C] px-5 text-base font-extrabold text-[#1A1405]">{t('Request a payout')}</Link>
          </section>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <Tile label={t('On sale now')} value={stats.live} icon="M3 12l9-9 9 9M5 10v10h14V10" tone="bg-[rgb(79_141_255/0.16)] text-[#1D4ED8] dark:text-[#7DB0FF]" />
            <Tile label={t('Sold accounts')} value={stats.sold} icon="M5 12.5l4.5 4.5L19 7.5" tone="bg-[rgb(232_185_60/0.2)] text-[#8a6410] dark:text-[#E8B93C]" />
            <Tile label={t('Total listings')} value={stats.total} icon="M4 6h16M4 12h16M4 18h10" tone="bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-white/80" />
          </div>

          <section className="tm-card mt-6 border-t-4 border-t-[var(--gold)] p-5" aria-labelledby="wd-title">
            <h2 id="wd-title" className="text-lg font-extrabold">{t('Withdrawal analytics')}</h2>
            <p className="text-sm text-slate-600">{t('Your payout requests over the last 30 days')}</p>
            <div className="mt-4 space-y-3">
              <Row label={t('Paid out')} amount={stats.wd.paidSum} count={stats.wd.paid.length} tone="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200" />
              <Row label={t('In progress')} amount={stats.wd.openSum} count={stats.wd.open.length} tone="border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-200" />
              <Row label={t('Rejected')} amount={stats.wd.rejSum} count={stats.wd.rej.length} tone="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200" />
              <Split title={t('Payout progress')} a={stats.wd.paidSum} b={stats.wd.openSum} aLabel={t('Paid out')} bLabel={t('In progress')} />
              {!stats.wd.any && empty}
            </div>
            <Link to="/wallet" className="mt-4 inline-block text-sm font-bold text-[var(--gold-text)] hover:underline">{t('Request a payout')} →</Link>
          </section>

          <section className="tm-card mt-6 border-t-4 border-t-[var(--gold)] p-5" aria-labelledby="es-title">
            <h2 id="es-title" className="text-lg font-extrabold">{t('Earning analytics')}</h2>
            <p className="text-sm text-slate-600">{t('Sales released to you, or still held in escrow, over the last 30 days')}</p>
            <div className="mt-4 space-y-3">
              <Row label={t('Released to you')} amount={stats.es.relSum} count={stats.es.rel.length} tone="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200" />
              <Row label={t('In escrow')} amount={stats.es.escSum} count={stats.es.esc.length} tone="border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-200" />
              <Row label={t('Refunded to buyer')} amount={stats.es.refSum} count={stats.es.ref.length} tone="border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200" />
              <Split title={t('Sales progress')} a={stats.es.relSum} b={stats.es.escSum} aLabel={t('Released')} bLabel={t('In escrow')} />
              {!stats.es.any && empty}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
