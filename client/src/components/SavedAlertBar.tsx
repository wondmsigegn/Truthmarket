import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';

// tm-savedsearch: "tell me when a listing like this goes live". Up to 5 alerts, signed-in buyers only.
type Alert = { _id: string; platform?: string; category?: string; minSubscribers?: number; maxPriceETB?: number };

export default function SavedAlertBar({ platform, category, minAudience, maxPrice, loggedIn }: { platform: string | null; category: string; minAudience: string; maxPrice: string; loggedIn: boolean }) {
  const { t } = useI18n();
  const [items, setItems] = useState<Alert[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = (await api('/saved-searches')) as unknown as { items?: Alert[] };
      setItems(Array.isArray(r?.items) ? r.items : []);
    } catch { /* the alerts simply do not show */ }
  }, []);
  useEffect(() => { if (loggedIn) void load(); }, [loggedIn, load]);
  if (!loggedIn) return null;

  const hasFilter = Boolean(platform || category || minAudience || maxPrice);
  async function save() {
    if (!hasFilter) { setMsg(t('Pick a filter first (platform, followers or price).')); return; }
    setBusy(true); setMsg('');
    try {
      const q = new URLSearchParams();
      if (platform) q.set('platform', platform);
      if (category) q.set('category', category);
      if (minAudience) q.set('minSubscribers', minAudience);
      if (maxPrice) q.set('maxPriceETB', maxPrice);
      await api('/saved-searches?' + q.toString(), { method: 'POST' });
      setMsg(t('Saved. We will tell you when a match goes live.'));
      await load();
    } catch (e) {
      setMsg((e as Error).message || t('Could not save the alert.'));
    } finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { await api('/saved-searches/' + id, { method: 'DELETE' }); await load(); } catch { /* try again */ }
  }
  const label = (a: Alert) => [a.platform, a.category, a.minSubscribers ? String(a.minSubscribers) + '+' : '', a.maxPriceETB ? '<= ' + a.maxPriceETB + ' ETB' : ''].filter(Boolean).join(' · ') || '-';

  return (
    <section className="mb-3 rounded-2xl border border-slate-200 bg-slate-50 p-3" aria-label={t('Search alerts')}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={save} className="inline-flex min-h-10 items-center rounded-full border border-slate-300 px-4 py-1.5 text-sm font-bold hover:bg-slate-100 disabled:opacity-50">
          {t('Alert me about matches')}
        </button>
        {msg && <span className="text-sm font-semibold text-slate-600" role="status">{msg}</span>}
      </div>
      {items.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {items.map((a) => (
            <li key={a._id} className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600">
              {label(a)}
              <button type="button" onClick={() => remove(a._id)} aria-label={t('Remove alert')} className="font-extrabold">x</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
