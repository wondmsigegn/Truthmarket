import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';
import type { AppNotification } from '../types';

/** Bell in the header: unread count, the latest messages in the user's language, "mark all read". Polls every 45 seconds. */
export default function NotificationBell() {
  const { t, lang } = useI18n();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ unread: number; items: AppNotification[] }>('/notifications');
      setItems(r.items);
      setUnread(r.unread);
    } catch {
      /* the bell is a convenience; the order page always has the truth */
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(load, 45_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      try {
        await api('/notifications/read', { method: 'POST', body: {} });
        setUnread(0);
        setItems((xs) => xs.map((x) => ({ ...x, read: true })));
      } catch { /* ignore */ }
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={t('Notifications')} className="relative grid h-9 w-9 place-items-center rounded-full border border-slate-300 transition hover:border-slate-900">
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 004 0" /></svg>
        {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-[18px] text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-80 max-w-[85vw] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <p className="border-b border-slate-100 px-4 py-2.5 text-sm font-bold">{t('Notifications')}</p>
          {items.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">{t('No notifications yet.')}</p>}
          <ul className="max-h-80 overflow-y-auto">
            {items.map((n) => (
              <li key={n.id} className="border-b border-slate-100 last:border-0">
                <Link to={n.link} onClick={() => setOpen(false)} className={`block px-4 py-3 text-sm hover:bg-slate-50 ${n.read ? '' : 'bg-blue-50/60'}`}>
                  <span className="block">{lang === 'am' ? n.am : n.en}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{formatDate(n.at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
