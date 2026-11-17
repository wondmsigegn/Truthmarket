import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import type { Listing } from '../types';

const REASONS = [
  ['fake_metrics', 'Fake followers or numbers'],
  ['not_owner', 'Seller does not own it'],
  ['scam', 'Looks like a scam'],
  ['stolen', 'Stolen or hacked account'],
  ['illegal', 'Illegal content'],
  ['other', 'Something else'],
] as const;

/** A buyer tells us a listing looks wrong. Several different reports take the listing off sale until an admin has looked. */
export default function ReportModal({ listing, onClose }: { listing: Listing; onClose(): void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState<string>('scam');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/reports', { method: 'POST', body: { listingId: listing._id, reason, note: note.trim() || undefined } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Report this listing')} className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold">{t('Report this listing')}</h2>
        <p className="mt-1 truncate text-sm text-slate-600">{listing.title}</p>
        {done ? (
          <>
            <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-medium text-green-800">{t('Thank you. Our team will look at it.')}</p>
            <button onClick={onClose} className="mt-4 w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700">{t('Close')}</button>
          </>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <fieldset>
              <legend className="text-sm font-semibold">{t('What is wrong?')}</legend>
              <div className="mt-2 space-y-1.5">
                {REASONS.map(([v, label]) => (
                  <label key={v} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="reason" value={v} checked={reason === v} onChange={() => setReason(v)} className="accent-blue-600" />
                    {t(label)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block text-sm font-semibold">
              {t('Details (optional)')}
              <textarea className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-blue-600" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold hover:bg-slate-100">{t('Cancel')}</button>
              <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60">{busy ? t('Please wait...') : t('Send report')}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
