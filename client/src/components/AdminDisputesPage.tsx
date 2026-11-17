import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';
import type { AdminDispute } from '../types';
import OrderChat from './OrderChat';
import { DisputeThread } from './DisputePanel';

/** Administrator: open disputes with both sides' details, the shared thread, and the two decisions (refund buyer / pay seller). */
export default function AdminDisputesPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const [items, setItems] = useState<AdminDispute[]>([]);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: AdminDispute[] }>(`/admin/disputes?status=${status}`)).items);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  async function resolve(d: AdminDispute, decision: 'refund' | 'release') {
    const note = (notes[d.id] ?? '').trim();
    if (note.length < 10) { setError(t('Write a short reason (at least 10 characters)')); return; }
    const sure = decision === 'refund' ? t('Refund the buyer in full? This cannot be undone.') : t('Pay the seller? This cannot be undone.');
    if (!window.confirm(sure)) return;
    setBusy(d.id);
    try {
      await api(`/admin/disputes/${d.id}/resolve`, { method: 'POST', body: { decision, note } });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Disputes')}</h1>
      <div className="mt-3 flex gap-2">
        {(['open', 'resolved'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s} className={`rounded-full px-4 py-1.5 text-sm font-bold ${status === s ? 'bg-slate-900 text-white' : 'border border-slate-300'}`}>{t(s === 'open' ? 'Open' : 'Decided')}</button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {items.length === 0 && !error && <p className="mt-8 text-center text-slate-500">{t('Nothing here.')}</p>}
      <ul className="mt-4 space-y-4">
        {items.map((d) => (
          <li key={d.id} className="rounded-2xl border-[1.5px] border-slate-900 bg-white p-4">
            <p className="font-extrabold">{d.order?.listing ?? '—'} · {d.order ? formatETB(d.order.totalETB) : ''}</p>
            <p className="text-sm text-slate-600">{t('Buyer')}: {d.buyer?.name} {d.buyer?.phone} · {t('Seller')}: {d.seller?.name} {d.seller?.phone}</p>
            <DisputeThread orderId={d.orderId} disputeId={d.id} admin />
            <OrderChat orderId={d.orderId} />
            {d.status === 'open' && (
              <div className="mt-3 space-y-2">
                <input className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600" maxLength={500} placeholder={t('Reason for your decision (shown to both sides)')} value={notes[d.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [d.id]: e.target.value }))} />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy === d.id} onClick={() => resolve(d, 'refund')} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">{t('Refund buyer')}</button>
                  <button disabled={busy === d.id} onClick={() => resolve(d, 'release')} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">{t('Pay seller')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
