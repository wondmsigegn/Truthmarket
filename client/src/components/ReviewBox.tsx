import { useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';

const LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Buyer rates the seller with 1 to 5 stars after a COMPLETED order, once. The server enforces both rules; this only collects the input. */
export default function ReviewBox({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState<{ rating: number; comment: string } | null | undefined>(undefined);
  const [rating, setRating] = useState(0); // no star is pre-selected: the buyer chooses on purpose
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ review: { rating: number; comment: string } | null }>(`/reviews/order/${orderId}`).then((r) => setDone(r.review)).catch(() => setDone(null));
  }, [orderId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (rating < 1) { setError(t('Tap a star to rate the seller.')); return; }
    setBusy(true);
    setError('');
    try {
      await api('/reviews', { method: 'POST', body: { orderId, rating, comment: comment.trim() || undefined } });
      setDone({ rating, comment });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done === undefined) return null;
  if (done) return <p className="mt-3 text-sm font-semibold text-emerald-800" role="status">🌟 {t('Thank you. Your rating:')} <span className="text-amber-500">{'★'.repeat(done.rating)}</span><span className="text-slate-300">{'★'.repeat(5 - done.rating)}</span></p>;
  const shown = hover || rating;
  return (
    <form onSubmit={submit} className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <p className="text-sm font-bold">🌟 {t('How was this seller? Give stars')}</p>
      <div role="radiogroup" aria-label={t('Rating')} className="mt-1 flex items-center gap-1 text-3xl leading-none" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} ${t('stars')}`} onClick={() => setRating(n)} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(0)} className={`p-0.5 transition-transform hover:scale-110 ${n <= shown ? 'text-amber-500' : 'text-slate-300'}`}>★</button>
        ))}
        {shown > 0 && <span className="ml-2 text-sm font-bold text-amber-800">{t(LABELS[shown - 1])}</span>}
      </div>
      <input className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('Comment (optional)')} />
      {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="mt-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">{t('Send rating')}</button>
    </form>
  );
}
