import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';
import type { Dispute } from '../types';
import EvidencePhotos from './EvidencePhotos'; // tm-evidencephotos

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20';
const REASONS: [string, string][] = [
  ['not_transferred', 'The seller did not hand over the account'],
  ['wrong_details', 'The account is not as described'],
  ['account_locked', 'The account is locked or banned'],
  ['recovered_by_seller', 'The seller took the account back'],
  ['other', 'Other problem'],
];

/** Buyer: "Report a problem" form. Opens a real dispute record (money stays locked until the team decides). */
export function DisputeStart({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('wrong_details');
  const [description, setDescription] = useState('');
  const [links, setLinks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const evidenceLinks = links.split(/\s+/).map((s) => s.trim()).filter(Boolean);
      await api('/disputes', { method: 'POST', body: { orderId, reason, description, evidenceLinks } });
      setOpen(false);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-red-600 px-4 py-2 text-sm font-bold text-red-700 transition hover:bg-red-50">
        {t('Report a problem')}
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="mt-1 w-full space-y-3 rounded-xl border border-red-200 bg-red-50/40 p-3">
      <p className="text-xs font-semibold text-red-900">{t('The money stays locked while our team reviews this. Be specific: it is the first thing the reviewer reads.')}</p>
      <label className="block text-sm font-semibold">
        {t('What went wrong?')}
        <select className={field} value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold">
        {t('Describe the problem (at least 20 characters)')}
        <textarea className={field} rows={4} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} required minLength={20} />
      </label>
      <label className="block text-sm font-semibold">
        {t('Evidence links (optional, one per line, up to 5)')}
        <textarea className={field} rows={2} placeholder="https://..." value={links} onChange={(e) => setLinks(e.target.value)} />
        <span className="mt-1 block text-xs font-normal text-slate-500">{t('Upload screenshots or videos to Telegram, Google Drive or Imgur and paste the link. You can also add screenshots after you send the report.')}</span>
      </label>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || description.trim().length < 20} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">{t('Send report')}</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold hover:bg-slate-100">{t('Cancel')}</button>
      </div>
    </form>
  );
}

/** Shared thread: buyer, seller and the admin see the same messages. Replies are only possible while the dispute is open. */
export function DisputeThread({ orderId, admin = false, disputeId }: { orderId?: string; admin?: boolean; disputeId?: string }) {
  const { t } = useI18n();
  const [d, setD] = useState<Dispute | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      setD((await api<{ dispute: Dispute | null }>(`/disputes/order/${orderId}`)).dispute);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [orderId]);
  useEffect(() => { void load(); }, [load]);

  const id = disputeId ?? d?.id;
  async function send(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      setD((await api<{ dispute: Dispute }>(`/disputes/${id}/messages`, { method: 'POST', body: { text } })).dispute);
      setText('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!d) return error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null;
  const open = d.status === 'open';
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
      <p className="font-bold">{t('Dispute')}: {t(REASONS.find(([v]) => v === d.reason)?.[1] ?? d.reason)}</p>
      <p className="mt-1 whitespace-pre-wrap text-slate-700">{d.description}</p>
      {d.evidenceLinks.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-xs">
          {d.evidenceLinks.map((u) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-semibold text-blue-700 underline">{u}</a></li>)}
        </ul>
      )}
      <EvidencePhotos disputeId={d.id} count={(d as unknown as { photoCount?: number }).photoCount ?? 0} open={open} />
      <ul className="mt-3 space-y-2">
        {d.messages.map((m, i) => (
          <li key={i} className={`rounded-lg px-3 py-2 ${m.role === 'admin' ? 'bg-blue-100' : 'bg-white'}`}>
            <span className="text-xs font-bold uppercase text-slate-500">{t(m.role === 'admin' ? 'Truth Market team' : m.role === 'buyer' ? 'Buyer' : 'Seller')} · {formatDate(m.at)}</span>
            <p className="whitespace-pre-wrap">{m.text}</p>
          </li>
        ))}
      </ul>
      {!open && <p className="mt-3 rounded-lg bg-emerald-100 px-3 py-2 font-semibold text-emerald-900">{t('Decided')}: {d.status === 'resolved_refund' ? t('buyer refunded') : t('seller paid')}. {d.resolutionNote}</p>}
      {open && (
        <form onSubmit={send} className="mt-3 flex gap-2">
          <input className={field} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder={admin ? t('Message to both sides') : t('Write a message')} required />
          <button type="submit" disabled={busy} className="mt-1 shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">{t('Send')}</button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
