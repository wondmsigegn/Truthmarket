import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { TELEGRAM_URL } from '../lib/links';

/** Floating gold button (phones only) with the four things people do most. Only for signed-in members. */
export default function QuickActions() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);
  if (!user || user.role === 'admin') return null;

  const row = 'flex min-h-12 items-center gap-3 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-bold';
  return (
    <div className="md:hidden">
      {open && (
        <div role="menu" className="tm-card fixed bottom-[calc(10.5rem+env(safe-area-inset-bottom))] right-3 z-40 w-64 space-y-2 p-3">
          <p className="px-1 pb-1 text-sm font-extrabold text-[var(--gold-text)]">{t('Quick actions')}</p>
          <Link role="menuitem" to="/sell" className={row}>{t('Sell an account')}</Link>
          <Link role="menuitem" to="/wallet" className={row}>{t('Withdraw')}</Link>
          <Link role="menuitem" to="/orders" className={row}>{t('My orders')}</Link>
          {TELEGRAM_URL && <a role="menuitem" href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={row}>{t('Contact us')}</a>}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? t('Close') : t('Quick actions')}
        onClick={() => setOpen((o) => !o)}
        className="tm-fab fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-3 z-40 grid h-14 w-14 place-items-center rounded-full transition active:scale-95"
      >
        {open ? (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true"><path d="M13.5 2L5 13.5h6L10 22l9-12.5h-6z" /></svg>
        )}
      </button>
    </div>
  );
}
