import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';
import type { SellerEarnings, Wallet, WithdrawalRow } from '../types';

const DAY = 24 * 3600 * 1000;

function Tile({ label, value, tone }: { label: string; value: ReactNode; tone: string }) {
  return (
    <div className="tm-card p-4">
      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>{label}</span>
      <p className="mt-3 truncate text-2xl font-extrabold tabular-nums">{value}</p>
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
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${pa}% ${aLabel}, ${pb}% ${bLabel}`}>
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
      api<{ items: { status: string }[] }>('/listings?mine=true&limit=100'),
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
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Tile label={t('Available balance')} value={formatETB(wallet?.availableETB ?? 0)} tone="bg-emerald-100 text-emerald-800" />
            <Tile label={t('Income')} value={formatETB(earn?.totals.netProceedsETB ?? 0)} tone="bg-amber-100 text-amber-900" />
            <Tile label={t('Sold accounts')} value={stats.sold} tone="bg-blue-100 text-blue-800" />
            <Tile label={t('Total listings')} value={stats.total} tone="bg-blue-100 text-blue-800" />
            <Tile label={t('On sale now')} value={stats.live} tone="bg-emerald-100 text-emerald-800" />
            <Tile label={t('Payout in progress')} value={formatETB(earn?.totals.pendingPayoutETB ?? 0)} tone="bg-amber-100 text-amber-900" />
          </div>

          <section className="tm-card mt-6 p-5" aria-labelledby="wd-title">
            <h2 id="wd-title" className="text-lg font-extrabold">{t('Withdrawal analytics')}</h2>
            <p className="text-sm text-slate-600">{t('Your payout requests over the last 30 days')}</p>
            <div className="mt-4 space-y-3">
              <Row label={t('Paid out')} amount={stats.wd.paidSum} count={stats.wd.paid.length} tone="border-emerald-300 bg-emerald-50 text-emerald-800" />
              <Row label={t('In progress')} amount={stats.wd.openSum} count={stats.wd.open.length} tone="border-amber-500 bg-amber-100 text-amber-900" />
              <Row label={t('Rejected')} amount={stats.wd.rejSum} count={stats.wd.rej.length} tone="border-red-200 bg-red-50 text-red-700" />
              <Split title={t('Payout progress')} a={stats.wd.paidSum} b={stats.wd.openSum} aLabel={t('Paid out')} bLabel={t('In progress')} />
              {!stats.wd.any && empty}
            </div>
            <Link to="/wallet" className="mt-4 inline-block text-sm font-bold text-[var(--gold-text)] hover:underline">{t('Request a payout')} →</Link>
          </section>

          <section className="tm-card mt-6 p-5" aria-labelledby="es-title">
            <h2 id="es-title" className="text-lg font-extrabold">{t('Earning analytics')}</h2>
            <p className="text-sm text-slate-600">{t('Sales released to you, or still held in escrow, over the last 30 days')}</p>
            <div className="mt-4 space-y-3">
              <Row label={t('Released to you')} amount={stats.es.relSum} count={stats.es.rel.length} tone="border-emerald-300 bg-emerald-50 text-emerald-800" />
              <Row label={t('In escrow')} amount={stats.es.escSum} count={stats.es.esc.length} tone="border-amber-500 bg-amber-100 text-amber-900" />
              <Row label={t('Refunded to buyer')} amount={stats.es.refSum} count={stats.es.ref.length} tone="border-red-200 bg-red-50 text-red-700" />
              <Split title={t('Sales progress')} a={stats.es.relSum} b={stats.es.escSum} aLabel={t('Released')} bLabel={t('In escrow')} />
              {!stats.es.any && empty}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
