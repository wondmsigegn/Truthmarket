import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import ThemeToggle from '../theme/ThemeToggle';
import LanguageToggle from './LanguageToggle';

interface Item { to: string; label: string; on: (path: string, tab: string) => boolean }

const LISTING_TABS = ['pending', 'active', 'escrow', 'sold', 'rejected'];
const page = (path: string, label: string): Item => ({ to: path, label, on: (p) => p === path });

/** Menu shown on every admin page: the dashboard sections and the admin pages in one scrollable row (tm-admin-nav). */
export default function AdminNav() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  const row = useRef<HTMLDivElement>(null);
  const tab = new URLSearchParams(search).get('tab') ?? '';

  useEffect(() => {
    const el = row.current?.querySelector('[aria-current="page"]');
    if (el && 'scrollIntoView' in el) (el as HTMLElement).scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [pathname, tab]);

  if (!user || user.role !== 'admin') return null;

  const items: Item[] = [
    { to: '/admin', label: 'Dashboard', on: (p, tb) => p === '/admin' && tb === '' },
    { to: '/admin?tab=pending', label: 'Listings', on: (p, tb) => p === '/admin' && LISTING_TABS.includes(tb) },
    { to: '/admin?tab=orders', label: 'Escrow orders', on: (p, tb) => p === '/admin' && tb === 'orders' },
    { to: '/admin?tab=identity', label: 'Identity checks', on: (p, tb) => p === '/admin' && tb === 'identity' },
    page('/admin/revenue', 'Commission & Revenue'),
    page('/admin/disputes', 'Disputes'),
    page('/admin/receipts', 'Payment receipts'),
    page('/admin/payouts', 'Seller payouts'),
    page('/admin/reports', 'Reports'),
    page('/admin/support', 'Support inbox'),
    page('/admin/audit', 'Audit log'),
  ];
  const initials = user.name.trim().split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase() || 'A';

  return (
    <nav aria-label={t('Admin dashboard')} className="mx-auto w-full max-w-6xl px-4 pt-3">
      {/* phones: who is signed in, language and theme (the full header on larger screens already has them) */}
      <div className="mb-2 flex items-center gap-3 md:hidden">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#F7D46A,#D49A1B)] text-sm font-extrabold text-[#1A1405]">{initials}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-extrabold">{user.name}</p>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{t('Admin')}</p>
        </div>
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <div ref={row} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {items.map((it) => {
          const on = it.on(pathname, tab);
          return (
            <Link
              key={it.to}
              to={it.to}
              aria-current={on ? 'page' : undefined}
              className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-bold transition ${on ? 'border-transparent bg-[linear-gradient(135deg,#F7D46A,#D49A1B)] text-[#1A1405] shadow-sm' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'}`}
            >
              {t(it.label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
