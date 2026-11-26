import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';

/** Shown to the seller on their own listing while it waits for approval. The seller always sees and types the amount they RECEIVE. */
export default function OwnerPriceEdit({ listingId, current, onSaved }: { listingId: string; current: number; onSaved: (net: number) => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState(String(current));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const n = Number(value);
  const ok = Number.isInteger(n) && n >= 100 && n !== current;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const r = await api<{ priceETB: number }>(`/listings/${listingId}/price`, { method: 'PATCH', body: { priceETB: n } });
      onSaved(r.priceETB);
      setMsg(t('Price updated.'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="mt-6 rounded-2xl border-2 border-[var(--blue)] bg-white p-4">
      <p className="text-sm font-extrabold uppercase tracking-wide text-[var(--blue-text)]">{t('Edit price')}</p>
      <p className="mt-1 text-sm text-slate-600">{t('You can change the price while the listing is waiting for approval or live. It is locked while a sale is in progress. Other details are managed by our team.')}</p>
      <label className="mt-3 block text-sm font-bold">
        {t('The amount you want to receive (ETB)')}
        <input type="number" min={100} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} className="mt-1 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base" />
      </label>
      <p className="mt-1 text-sm font-semibold text-[var(--blue-text)]">{t('Your selling price')}: {formatETB(Number.isFinite(n) ? n : current)}</p>
      <button type="submit" disabled={busy || !ok} className="mt-3 w-full rounded-2xl bg-[var(--gold)] px-4 py-3 text-sm font-extrabold uppercase tracking-wide text-[var(--gold-ink)] disabled:opacity-60">
        {busy ? t('Saving...') : t('Update listing')}
      </button>
      {msg && <p role="status" className="mt-2 text-sm font-semibold text-emerald-700">{msg}</p>}
      {error && <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
    </form>
  );
}
