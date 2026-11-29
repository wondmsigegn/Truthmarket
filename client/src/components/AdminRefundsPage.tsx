import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';

type Tab = 'decide' | 'return' | 'done';
interface Item {
  id: string;
  listing: { title?: string; handle?: string } | null;
  buyer: { name?: string; phone?: string } | null;
  status: string;
  amountETB: number;
  refund: { status?: string; note?: string; at?: string } | null;
  updatedAt?: string;
}
interface Data { counts: Record<Tab, number>; items: Item[] }

/** Administrator: where every refund stands. Decide, send the money, then record that it was sent. Nothing here moves money by itself. */
export default function AdminRefundsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('return');
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try { setData(await api<Data>(`/admin/refunds?tab=${tab}`)); setError(''); } catch (e) { setError(errorMessage(e)); }
  }, [tab]);
  useEffect(() => { setData(null); void load(); }, [load]);

  async function refund(o: Item) {
    if (!window.confirm(t('Refund the buyer in full? This cannot be undone.'))) return;
    setBusy(o.id);
    try { await api(`/escrow/${o.id}/refund`, { method: 'POST' }); await load(); } catch (e) { setError(errorMessage(e)); }
    setBusy('');
  }
  async function returned(o: Item) {
    const note = (notes[o.id] ?? '').trim();
    if (note.length < 5) { setError(t('Write a short note (at least 5 characters), for example how and when you sent it')); return; }
    if (!window.confirm(t('Have you really sent {amount} to the buyer?', { amount: formatETB(o.amountETB) }))) return;
    setBusy(o.id);
    try { await api(`/admin/refunds/${o.id}/returned`, { method: 'POST', body: { note } }); await load(); } catch (e) { setError(errorMessage(e)); }
    setBusy('');
  }

  const tabs: { k: Tab; label: string }[] = [
    { k: 'decide', label: t('Needs decision') },
    { k: 'return', label: t('Money to return') },
    { k: 'done', label: t('Returned') },
  ];
  const statusText = (o: Item) => {
    const s = o.refund?.status;
    if (!s) return t('Not sent yet');
    return ({ requesting: t('Being sent'), queued: t('Sent to the provider'), refunded: t('Returned'), reversed: t('Provider reversed it: send by hand'), manual: t('Needs a person') } as Record<string, string>)[s] ?? s;
  };

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Refunds')}</h1>
      <p className="mt-1 text-sm text-slate-600">{t('Send the money back from your Chapa dashboard, then record it here. This page never moves money by itself.')}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {tabs.map((x) => (
          <button key={x.k} role="tab" aria-selected={tab === x.k} onClick={() => setTab(x.k)} className={`rounded-full px-4 py-2 text-sm font-bold ${tab === x.k ? 'bg-slate-900 text-white' : 'border border-slate-300'}`}>
            {x.label}{data ? ` (${data.counts[x.k]})` : ''}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {!data && !error && <div className="mt-4 h-24 animate-pulse rounded-2xl bg-slate-100" />}
      {data && data.items.length === 0 && <p className="mt-8 text-center text-slate-500">{t('Nothing here.')}</p>}
      <ul className="mt-4 space-y-3">
        {data?.items.map((o) => (
          <li key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-extrabold">{o.listing?.title ?? '—'}</p>
                <p className="text-sm text-slate-600">{t('Buyer')}: {o.buyer?.name ?? '—'} {o.buyer?.phone ?? ''}</p>
              </div>
              <p className="text-xl font-extrabold tabular-nums">{formatETB(o.amountETB)}</p>
            </div>
            <p className="mt-1 text-xs text-slate-500">{statusText(o)}{o.updatedAt ? ` · ${formatDate(o.updatedAt)}` : ''}</p>
            {o.refund?.note && <p className="mt-1 text-sm text-slate-700">{o.refund.note}</p>}
            {tab === 'decide' && (
              <button type="button" disabled={busy === o.id} onClick={() => refund(o)} className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">{t('Refund buyer')}</button>
            )}
            {tab === 'return' && (
              <div className="mt-3">
                <input value={notes[o.id] ?? ''} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })} maxLength={250} placeholder={t('How and when you sent it (e.g. Chapa, 29 Nov)')} aria-label={t('Note')} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button type="button" disabled={busy === o.id || o.refund?.status === 'requesting' || o.refund?.status === 'queued'} onClick={() => returned(o)} className="mt-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">{t('I sent the money')}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
