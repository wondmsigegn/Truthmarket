import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';
import { orderTotal } from '../lib/money';
import { ORDER_STATUS_META, timeLeft } from '../lib/orderStatus';
import { DisputeStart, DisputeThread } from './DisputePanel';
import OrderProgress from './OrderProgress';
import OrderChat from './OrderChat';
import ReceiptUpload from './ReceiptUpload';
import ManualPayBox from './ManualPayBox';
import ReviewBox from './ReviewBox';
import SupportCard from './SupportCard';
import { displayHandle, type EscrowOrder, type OrderStatus } from '../types';

type Tab = 'processing' | 'success' | 'cancelled';
const TAB_OF: Record<OrderStatus, Tab> = {
  PENDING_PAYMENT: 'processing', FUNDS_HELD_IN_ESCROW: 'processing', TRANSFERRED: 'processing', DISPUTED: 'processing', REFUND_REQUIRED: 'processing',
  COMPLETED: 'success', CANCELLED: 'cancelled', REFUNDED: 'cancelled',
};

const btn = 'rounded-lg px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50';

/** The seller must say what they handed over and how, so the buyer and the admin can check it later. */
// tm-releasecheck: the buyer ticks what he checked before the money is released. Guidance only: the server rules for release do not change.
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

function HandoverForm({ busy, onSubmit }: { busy: boolean; onSubmit: (note: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const ok = note.trim().length >= 10;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center rounded-full bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700">
        {t('I handed over the account')}
      </button>
    );
  }
  return (
    <form
      className="w-full space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSubmit(note.trim());
      }}
    >
      <label htmlFor="handover-note" className="block text-sm font-bold">{t('What did you hand over, and how?')}</label>
      <textarea id="handover-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder={t('Example: Gave admin rights on the channel and sent the login by phone call.')} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600" />
      <p className="text-xs text-slate-500">{t('The buyer and our team can read this. Never write a password here.')} {note.trim().length}/500</p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !ok} className="inline-flex min-h-11 items-center rounded-full bg-blue-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{t('Confirm handover')}</button>
        <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 py-2 text-sm font-bold">{t('Cancel')}</button>
      </div>
    </form>
  );
}

export default function OrdersPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [orders, setOrders] = useState<EscrowOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<Tab>('processing');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      setOrders((await api<{ orders: EscrowOrder[] }>('/escrow')).orders);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Keeps statuses and timers fresh, so a payment confirmed by Chapa appears without a manual reload.
    const poll = setInterval(load, 15000);
    const tick = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [load]);

  async function act(o: EscrowOrder, action: string, body: Record<string, unknown> = {}) {
    setBusyId(o._id);
    setError('');
    try {
      await api(`/escrow/${o._id}/${action}`, { method: 'POST', body });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const counts: Record<Tab, number> = { processing: 0, success: 0, cancelled: 0 };
  for (const o of orders) counts[TAB_OF[o.status]] += 1;
  const needle = q.trim().toLowerCase();
  const shown = orders.filter(
    (o) => TAB_OF[o.status] === tab && (!needle || `${o.listing?.title ?? ''} ${o.listing?.handle ?? ''} ${o.listing?.platform ?? ''}`.toLowerCase().includes(needle)),
  );
  const TABS: { id: Tab; label: string }[] = [
    { id: 'processing', label: t('Processing') },
    { id: 'success', label: t('Success') },
    { id: 'cancelled', label: t('Cancelled') },
  ];

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('Inbox')}</h1>
      <p className="text-sm text-slate-600">{t('Purchases and sales protected by escrow. Payments are confirmed automatically by Chapa.')}</p>

      <label className="sr-only" htmlFor="order-search">{t('Search orders')}</label>
      <input id="order-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search orders, platforms...')} className="mt-4 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-600" />

      <SupportCard />

      <h2 className="mt-6 text-lg font-extrabold">{t('Orders')}</h2>
      <div role="tablist" aria-label={t('Order status')} className="mt-2 grid grid-cols-3 gap-1 rounded-full border border-slate-200 p-1">
        {TABS.map((x) => (
          <button
            key={x.id}
            role="tab"
            type="button"
            aria-selected={tab === x.id}
            onClick={() => setTab(x.id)}
            className={`flex items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-sm font-bold transition ${tab === x.id ? 'bg-sky-500 text-white shadow' : 'text-slate-500'}`}
          >
            {x.label}
            <span className={`rounded-full px-2 text-xs ${tab === x.id ? 'bg-white/30' : 'bg-slate-200'}`}>{counts[x.id]}</span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
          {error}
            {/National ID|identity/i.test(error) && (
              <a href="/verify" className="ml-2 font-bold underline">
                Verify here · እዚህ ያረጋግጡ
              </a>
            )}
        </p>
      )}
      {loading && <p className="mt-8 text-sm text-slate-500">{t('Loading...')}</p>}
      {!loading && shown.length === 0 && (
        <div className="mt-10 text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 8h12l1 12H5zM9 8a3 3 0 016 0" /></svg>
          </div>
          <p className="mt-4 text-lg font-extrabold">{tab === 'processing' ? t('No processing orders') : tab === 'success' ? t('No completed orders') : t('No cancelled orders')}</p>
          <p className="text-sm text-slate-600">{t('Buy a listing to start a trade.')}</p>
          <Link to="/" className="mt-4 inline-block rounded-full bg-blue-600 px-6 py-3 text-sm font-bold text-white">{t('Browse marketplace')}</Link>
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {shown.map((o) => {
          const meta = ORDER_STATUS_META[o.status];
          const isBuyer = o.buyer._id === user?.id;
          const isSeller = o.seller._id === user?.id;
          const busy = busyId === o._id;
          const payLeft = o.status === 'PENDING_PAYMENT' ? timeLeft(o.expiresAt, now) : null;
          const inspectLeft = o.status === 'TRANSFERRED' ? timeLeft(o.inspectionEndsAt, now) : null;
          return (
            <li key={o._id} className="rounded-2xl border-[1.5px] border-slate-900 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold">{o.listing?.title ?? t('Removed listing')}</h2>
                  <p className="text-sm text-blue-700">{o.listing ? displayHandle(o.listing.platform, o.listing.handle) : ''}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.tone}`}>{t(meta.label)}</span>
              </div>

              <OrderProgress status={o.status} />

              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div className="flex justify-between gap-2">
                  <dt className="font-bold">{isBuyer ? t('You paid') : t('You receive')}</dt>
                  <dd className="font-extrabold tabular-nums">{formatETB(isBuyer ? orderTotal(o) : (o.sellerEscrowETB || o.priceETB))}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">{isBuyer ? t('Seller') : t('Buyer')}</dt>
                  <dd className="font-semibold">{isBuyer ? o.seller.name : o.buyer.name}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">{t('Opened')}</dt>
                  <dd>{formatDate(o.createdAt)}</dd>
                </div>
              </dl>

              <p className="mt-3 text-sm text-slate-600">
                {isSeller && o.status === 'FUNDS_HELD_IN_ESCROW'
                  ? t('The buyer has paid and the money is locked. Hand over the account, then tell us below.')
                  : isSeller && o.status === 'TRANSFERRED'
                    ? o.adminReviewAt
                      ? t('The inspection time is over. Our team is checking this order before your share is released.')
                      : t('Waiting for the buyer to inspect the account. Your share is released when they confirm. When the timer ends, a quick safety check runs; if anything is unusual, our team reviews it first.')
                    : isSeller && o.status === 'COMPLETED'
                      ? `${t('Released to you:')} ${formatETB(o.sellerEscrowETB)}`
                      : t(meta.help)}
              </p>
              {['FUNDS_HELD_IN_ESCROW', 'TRANSFERRED', 'DISPUTED', 'COMPLETED', 'REFUNDED'].includes(o.status) && <OrderChat orderId={o._id} />}
              <Link to={`/support?order=${o._id}`} className="mt-2 inline-block text-xs font-bold text-[var(--blue-text)] hover:underline">{t('Problem with this order? Chat with support')}</Link>
              {isBuyer && o.status === 'PENDING_PAYMENT' && !o.checkoutUrl && <ManualPayBox orderId={o._id} />}
            {isBuyer && (o.status === 'PENDING_PAYMENT' || o.status === 'REFUND_REQUIRED' || o.status === 'CANCELLED') && <ReceiptUpload orderId={o._id} />}
              {o.handoverNote && o.status !== 'FUNDS_HELD_IN_ESCROW' && (
                <p className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-sm"><span className="font-bold">{t('Handover note from the seller:')} </span>{o.handoverNote}</p>
              )}
              {o.status === 'TRANSFERRED' && o.adminReviewAt && isBuyer && (
                <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{t('Your money is still safe. Our team is reviewing this order. If you have a problem with the account, report it now.')}</p>
              )}
              {payLeft && <p className="mt-1 text-sm font-semibold text-amber-800">{t('Reserved for you:')} {payLeft}</p>}
              {inspectLeft && (
                <p className="mt-1 text-sm font-semibold text-blue-800">
                  {isBuyer ? t('Inspection time left') : t('Safety check in')}: {inspectLeft}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {isBuyer && o.status === 'PENDING_PAYMENT' && o.checkoutUrl && payLeft && (
                  <a href={o.checkoutUrl} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                    {t('Continue to payment')}
                  </a>
                )}
                {isBuyer && o.status === 'PENDING_PAYMENT' && (
                  <button disabled={busy} onClick={() => act(o, 'cancel')} className={`${btn} border border-slate-300 hover:bg-slate-100`}>
                    {t('Cancel order')}
                  </button>
                )}
                {isSeller && o.status === 'FUNDS_HELD_IN_ESCROW' && (
                  <HandoverForm busy={busy} onSubmit={(note) => act(o, 'markTransferred', { handoverNote: note })} />
                )}
                {isBuyer && o.status === 'TRANSFERRED' && (
                  <>
                    <ReleaseGate busy={busy} onRelease={() => act(o, 'confirmReceipt')} />
                    <DisputeStart orderId={o._id} onDone={load} />
                  </>
                )}
              </div>
              {isBuyer && o.status === 'REFUNDED' && o.refund && (
                <p className={`mt-2 text-sm font-semibold ${o.refund.status === 'refunded' ? 'text-emerald-800' : o.refund.status === 'queued' || o.refund.status === 'requesting' ? 'text-blue-800' : 'text-amber-800'}`}>
                  {o.refund.status === 'refunded' ? t('Your money was returned.') : o.refund.status === 'queued' || o.refund.status === 'requesting' ? t('Your refund was sent and is being processed by the payment provider.') : t('Your refund was approved. Our team is returning it by hand and will contact you.')}
                </p>
              )}
              {(o.status === 'DISPUTED' || o.status === 'REFUNDED') && (isBuyer || isSeller) && <DisputeThread orderId={o._id} />}
              {isBuyer && o.status === 'COMPLETED' && <ReviewBox orderId={o._id} />}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
