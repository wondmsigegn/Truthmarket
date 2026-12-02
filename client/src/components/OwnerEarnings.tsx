import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';

interface Data {
  earnedETB: number;
  withdrawnETB: number;
  availableETB: number;
  items: { id: string; amountETB: number; reference: string; note: string; at: string; by: string; voided?: boolean; voidReason?: string }[];
}

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20';

/** Admin only. Truth Market's own earned profit and what the owner already took out. It records a transfer; it never moves money. */
export default function OwnerEarnings() {
  const { t } = useI18n();
  const [d, setD] = useState<Data | null>(null);
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api<Data>('/admin/revenue/owner').then(setD).catch((e) => setMsg({ ok: false, text: errorMessage(e) })), []);
  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1) return setMsg({ ok: false, text: t('Enter a whole amount in ETB.') });
    if (!window.confirm(t('Record that you already sent {n} ETB to yourself?', { n }))) return;
    setBusy(true);
    setMsg(null);
    try {
      await api('/admin/revenue/owner', { method: 'POST', body: { amountETB: n, reference: ref, note: note || undefined } });
      setAmount(''); setRef(''); setNote('');
      setMsg({ ok: true, text: t('Recorded.') });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function undo(id: string) {
    const reason = window.prompt(t('Why cancel this record? (at least 3 letters)')); // tm-ownerundo
    if (!reason || reason.trim().length < 3) return;
    try {
      await api(`/admin/revenue/owner/${id}/void`, { method: 'POST', body: { reason: reason.trim() } });
      setMsg({ ok: true, text: t('Cancelled.') });
      await load();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    }
  }

  return (
    <section className="mt-8" aria-labelledby="owner-earn">
      <h2 id="owner-earn" className="text-lg font-extrabold">{t('My earnings (profit)')}</h2>
      <div className="mt-3 rounded-2xl border-[1.5px] border-blue-600 bg-white p-4">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><p className="text-[11px] font-bold uppercase text-slate-500">{t('Earned')}</p><p className="font-extrabold tabular-nums">{formatETB(d?.earnedETB ?? 0)}</p></div>
          <div><p className="text-[11px] font-bold uppercase text-slate-500">{t('Taken out')}</p><p className="font-extrabold tabular-nums">{formatETB(d?.withdrawnETB ?? 0)}</p></div>
          <div><p className="text-[11px] font-bold uppercase text-emerald-600">{t('Available')}</p><p className="font-extrabold tabular-nums text-emerald-600">{formatETB(d?.availableETB ?? 0)}</p></div>
        </div>
        <p className="mt-3 text-xs text-slate-500">{t('Only completed sales count. Money held for sellers is never included. This page does not move money: send it from your Chapa dashboard first, then record it here.')}</p>
        <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-bold">{t('Amount (ETB)')}<input type="number" min={1} step={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} mt-1.5`} /></label>
          <label className="text-sm font-bold">{t('Transfer reference')}<input required minLength={4} maxLength={80} value={ref} onChange={(e) => setRef(e.target.value)} className={`${field} mt-1.5`} /></label>
          <label className="text-sm font-bold">{t('Note (optional)')}<input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1.5`} /></label>
          <div className="sm:col-span-3">
            <button type="submit" disabled={busy || !d || d.availableETB < 1} className="min-h-12 w-full rounded-xl bg-[var(--blue)] px-4 font-extrabold text-white disabled:opacity-50 sm:w-auto">{t('Record my withdrawal')}</button>
          </div>
        </form>
        {msg && <p role="alert" className={`mt-3 text-sm font-bold ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</p>}
        {d && d.items.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-200 text-sm">
            {d.items.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 py-2">
                <span className={i.voided ? 'line-through opacity-60' : ''}><b>{formatETB(i.amountETB)}</b> <span className="text-slate-500">· {i.reference}{i.note ? ` · ${i.note}` : ''}</span>{i.voided && <span className="ml-1 no-underline text-xs font-bold text-amber-600">({t('Cancelled')}: {i.voidReason})</span>}</span>
                <span className="flex flex-col items-end gap-1 whitespace-nowrap text-xs text-slate-500">{formatDate(i.at)}{!i.voided && <button type="button" onClick={() => void undo(i.id)} className="font-bold text-red-600 underline">{t('Undo')}</button>}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
