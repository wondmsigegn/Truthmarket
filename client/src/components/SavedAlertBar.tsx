import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { PLATFORMS } from '../types';

// tm-savedsearch + tm-alertplatforms: "tell me when a listing like this goes live". Up to 5 alerts; one alert can cover several platforms.
type Alert = { _id: string; platform?: string; platforms?: string[]; category?: string; minSubscribers?: number; maxPriceETB?: number };
const NAME: Record<string, string> = { telegram: 'Telegram', tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', website: 'Websites' };

export default function SavedAlertBar({ platform, category, minAudience, maxPrice, loggedIn }: { platform: string | null; category: string; minAudience: string; maxPrice: string; loggedIn: boolean }) {
  const { t } = useI18n();
  const [items, setItems] = useState<Alert[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = (await api('/saved-searches')) as unknown as { items?: Alert[] };
      setItems(Array.isArray(r?.items) ? r.items : []);
    } catch { /* the alerts simply do not show */ }
  }, []);
  useEffect(() => { if (loggedIn) void load(); }, [loggedIn, load]);
  useEffect(() => { if (platform) setPicked([platform]); }, [platform]); // choosing a platform tab pre-selects it
  if (!loggedIn) return null;

  const toggle = (p: string) => setPicked((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  const hasFilter = Boolean(picked.length || category || minAudience || maxPrice);
  async function save() {
    if (!hasFilter) { setMsg(t('Pick a filter first (platform, followers or price).')); return; }
    setBusy(true); setMsg('');
    try {
      const q = new URLSearchParams();
      if (picked.length) q.set('platforms', picked.join(','));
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
  const label = (a: Alert) => [(a.platforms && a.platforms.length ? a.platforms : a.platform ? [a.platform] : []).map((p) => NAME[p] ?? p).join(' + '), a.category, a.minSubscribers ? String(a.minSubscribers) + '+' : '', a.maxPriceETB ? '<= ' + a.maxPriceETB + ' ETB' : ''].filter(Boolean).join(' · ') || '-';

  return (
    <section className="mb-3 rounded-2xl border border-slate-200 bg-slate-50 p-3" aria-label={t('Search alerts')}>
      <p className="mb-2 text-xs font-bold text-slate-500">{t('Choose platforms for the alert')}</p>
      <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label={t('Choose platforms for the alert')}>
        {PLATFORMS.map((p) => (
          <button key={p} type="button" aria-pressed={picked.includes(p)} onClick={() => toggle(p)}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${picked.includes(p) ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 hover:bg-slate-100'}`}>
            {NAME[p] ?? p}
          </button>
        ))}
      </div>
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
