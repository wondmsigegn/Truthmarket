import { useManualPay } from '../lib/manualPay';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { compressImage } from '../lib/image';
import { formatDate } from '../lib/format';

interface Item { id: string; reference: string; at: string | null }

/**
 * For a buyer whose bank / Telebirr payment is not confirmed yet: send a screenshot of the receipt. It goes to the Truth Market team
 * as evidence. It does NOT mark the order paid: only Chapa's confirmation does, and that usually arrives by itself within minutes.
 */
export default function ReceiptUpload({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const manual = useManualPay();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState('');
  const [reference, setReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [telegram, setTelegram] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => api<{ items: Item[] }>(`/receipts/order/${orderId}`).then((r) => setItems(r.items)).catch(() => undefined), [orderId]);
  useEffect(() => { void load(); }, [load]);

  async function pick(file: File | undefined) {
    setError('');
    setImage('');
    if (!file) return;
    try {
      setImage(await compressImage(file));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!image) { setError(t('Attach a screenshot of your payment receipt.')); return; }
    setBusy(true);
    setError('');
    try {
      await api('/receipts', { method: 'POST', body: { orderId, imageDataUrl: image, reference: reference.trim() || undefined, payerName: payerName.trim() || undefined, payerPhone: payerPhone.trim() || undefined, telegram: telegram.trim() || undefined } });
      setImage('');
      setReference('');
      setPayerName('');
      setPayerPhone('');
      setTelegram('');
      setOpen(false);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
      {items.length > 0 && (
        <p className="font-semibold text-emerald-800" role="status">✓ {t('Receipt sent')} ({items.length}) · {items[0].at ? formatDate(items[0].at) : ''}</p>
      )}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="font-bold text-blue-700 hover:underline">
          {items.length > 0 ? t('Send another receipt') : t('Paid but not confirmed? Send your receipt')}
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-2">
          <p className="text-slate-700">{(manual ? t('Attach a screenshot of your bank or Telebirr receipt and type the transaction number from the bank message. Your order is paid only after the administrator sees the money in the bank.') : t('Attach a screenshot of your bank or Telebirr receipt. Payments are normally confirmed automatically by Chapa; this helps our team check yours.'))}</p>
          <input type="file" accept="image/*" id={`rc-${orderId}`} aria-label={t('Receipt screenshot')} onChange={(e) => void pick(e.target.files?.[0])} className="block w-full text-sm" />
          {image && <img src={image} alt={t('Your receipt screenshot')} className="max-h-48 max-w-full rounded-lg border border-slate-200 object-contain" />}
          <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} placeholder={manual ? t('Transaction number') : t('Transaction number (optional)')} aria-label={t('Transaction number')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600" />
          {manual && (
            <>
              <input value={payerName} onChange={(e) => setPayerName(e.target.value)} maxLength={80} placeholder={t('Name of the person who paid')} aria-label={t('Name of the person who paid')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600" />
              <input value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} type="tel" inputMode="tel" maxLength={20} placeholder={t('Phone number you paid from (09...)')} aria-label={t('Phone number you paid from (09...)')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600" />
              <input value={telegram} onChange={(e) => setTelegram(e.target.value)} maxLength={60} placeholder={t('Telegram username (@name)')} aria-label={t('Telegram username (@name)')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600" />
            </>
          )}
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setOpen(false); setError(''); }} className="rounded-lg border border-slate-300 px-3 py-2 font-bold hover:bg-white">{t('Cancel')}</button>
            <button type="submit" disabled={busy || !image} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-60">{busy ? t('Please wait...') : t('Send receipt')}</button>
          </div>
        </form>
      )}
    </div>
  );
}
