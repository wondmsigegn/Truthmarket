import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';

/** Account page card: connect this account to the Truth Market Telegram bot to get payment and order alerts there. */
export default function TelegramConnect() {
  const { t } = useI18n();
  const [state, setState] = useState<{ configured: boolean; linked: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef<number | undefined>(undefined);

  const load = () => api<{ configured: boolean; linked: boolean }>('/telegram/status').then(setState).catch(() => undefined);
  useEffect(() => {
    load();
    return () => window.clearInterval(timer.current);
  }, []);

  async function connect() {
    setBusy(true);
    setError('');
    try {
      const r = await api<{ url: string }>('/telegram/link-code', { method: 'POST', body: {} });
      const w = (window as unknown as { Telegram?: { WebApp?: { openTelegramLink?: (u: string) => void } } }).Telegram?.WebApp;
      if (w?.openTelegramLink) w.openTelegramLink(r.url);
      else window.open(r.url, '_blank', 'noopener');
      let tries = 0;
      window.clearInterval(timer.current);
      timer.current = window.setInterval(async () => {
        tries += 1;
        await load();
        if (tries > 40) window.clearInterval(timer.current);
      }, 3000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await api('/telegram', { method: 'DELETE' });
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!state?.configured) return null;
  if (state.linked) window.clearInterval(timer.current);

  return (
    <section className="mt-6">
      <h2 className="flex items-center gap-2 px-1 text-xs font-extrabold uppercase tracking-widest text-slate-500">
        <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden="true" />
        {t('Telegram alerts')}
      </h2>
      <div className="mt-2 rounded-3xl border-2 border-[var(--blue)] bg-white p-4">
        <p className="text-sm text-slate-600">{t('Get payment and order alerts in Telegram.')}</p>
        {state.linked ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="font-bold text-emerald-600">✓ {t('Connected')}</span>
            <button type="button" disabled={busy} onClick={disconnect} className="min-h-11 rounded-xl border border-slate-300 px-4 font-bold">{t('Disconnect')}</button>
          </div>
        ) : (
          <button type="button" disabled={busy} onClick={connect} className="mt-3 min-h-12 w-full rounded-xl bg-[var(--blue)] px-4 font-extrabold text-white disabled:opacity-60">{t('Connect Telegram')}</button>
        )}
        {error && <p role="alert" className="mt-2 text-sm font-bold text-red-600">{error}</p>}
      </div>
    </section>
  );
}
