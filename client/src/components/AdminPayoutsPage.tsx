import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';

interface Row {
  id: string; amountETB: number; method: string; accountName: string; accountLast4: string; accountNumber: string | null;
  status: string; paymentReference: string | null; autoNote: string | null; holdUntil: string | null; createdAt: string;
  seller: { name: string; phone: string; verified: boolean } | null;
}

/**
 * Administrator: withdrawals that need a person (automatic payout off, above the limit, or refused by the provider), plus the ones
 * currently being paid automatically. "Mark paid" needs the bank/Telebirr reference; "Reject" needs a reason shown to the seller.
 */
export default function AdminPayoutsPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState<'requested' | 'processing' | 'paid' | 'rejected'>('requested');
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ items: Row[] }>(`/wallet/admin/withdrawals?status=${status}`)).items);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  async function decide(r: Row, decision: 'paid' | 'reject') {
    const v = (text[r.id] ?? '').trim();
    if (v.length < 3) { setError(decision === 'paid' ? t('Enter the transaction reference from the bank or Telebirr') : t('Give the seller a short reason')); return; }
    if (!window.confirm(decision === 'paid' ? t('Confirm you already sent this money? This cannot be undone.') : t('Reject this withdrawal?'))) return;
    setBusy(r.id);
    try {
      await api(`/wallet/admin/withdrawals/${r.id}/decision`, { method: 'POST', body: { decision, text: v } });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Seller payouts')}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        {(['requested', 'processing', 'paid', 'rejected'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${status === s ? 'bg-slate-900 text-white' : 'border border-slate-300'}`}>
            {t(s === 'requested' ? 'Needs a person' : s === 'processing' ? 'Paying automatically' : s === 'paid' ? 'Paid' : 'Rejected')}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {rows.length === 0 && !error && <p className="mt-8 text-center text-slate-500">{t('Nothing here.')}</p>}
      <ul className="mt-4 space-y-4">
        {rows.map((r) => (
          <li key={r.id} className="rounded-2xl border-[1.5px] border-slate-900 bg-white p-4 text-sm">
            <p className="text-lg font-extrabold tabular-nums">{formatETB(r.amountETB)} <span className="text-sm font-semibold text-slate-500">· {r.method}</span></p>
            <p>{r.seller?.name} {r.seller?.phone} {r.seller && !r.seller.verified && <span className="font-bold text-red-700">· {t('not verified')}</span>}</p>
            <p>{t('Account')}: <strong>{r.accountName}</strong> {r.accountNumber ? <span className="select-all font-mono font-bold">{r.accountNumber}</span> : `…${r.accountLast4}`}</p>
            <p className="text-xs text-slate-500">{formatDate(r.createdAt)}{r.paymentReference ? ` · ${r.paymentReference}` : ''}</p>
            {r.status === 'requested' && r.holdUntil && new Date(r.holdUntil).getTime() > Date.now() && (
              <p className="mt-1 rounded-lg bg-blue-50 px-3 py-2 font-semibold text-blue-900">🔒 {t('New payout account: cannot be paid before')} {new Date(r.holdUntil).toLocaleString()}</p>
            )}
            {r.autoNote && <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 font-semibold text-amber-900">{r.autoNote}</p>}
            {r.status === 'requested' && (
              <div className="mt-3 space-y-2">
                <input className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-blue-600" maxLength={300} placeholder={t('Bank/Telebirr reference (to mark paid) or reason (to reject)')} value={text[r.id] ?? ''} onChange={(e) => setText((x) => ({ ...x, [r.id]: e.target.value }))} />
                <div className="flex gap-2">
                  <button disabled={busy === r.id} onClick={() => decide(r, 'paid')} className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50">{t('Mark paid')}</button>
                  <button disabled={busy === r.id} onClick={() => decide(r, 'reject')} className="rounded-lg border border-red-600 px-4 py-2 font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">{t('Reject')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
