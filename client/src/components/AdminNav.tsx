import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useWide } from '../lib/useWide';

interface Item { to: string; label: string; on: (path: string, tab: string) => boolean }

const LISTING_TABS = ['pending', 'active', 'escrow', 'sold', 'rejected'];
const page = (path: string, label: string): Item => ({ to: path, label, on: (p) => p === path });

/** The admin pages, shared by this row and the desktop side menu of the dashboard. */
export const ADMIN_PAGES = [
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/revenue', label: 'Commission & Revenue' },
  { to: '/admin/disputes', label: 'Disputes' },
  { to: '/admin/refunds', label: 'Refunds' },
  { to: '/admin/receipts', label: 'Payment receipts' },
  { to: '/admin/payouts', label: 'Seller payouts' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/support', label: 'Support inbox' },
  { to: '/admin/audit', label: 'Audit log' },
  { to: '/admin/settings', label: 'Settings' },
];

/** Menu shown on every admin page: the dashboard sections and the admin pages in one scrollable row (tm-admin-nav). */
export default function AdminNav() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  const wide = useWide();
  const row = useRef<HTMLDivElement>(null);
  const tab = new URLSearchParams(search).get('tab') ?? '';

  useEffect(() => {
    const el = row.current?.querySelector('[aria-current="page"]');
    if (el && 'scrollIntoView' in el) (el as HTMLElement).scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [pathname, tab]);

  if (!user || user.role !== 'admin') return null;
  if (wide && pathname === '/admin') return null; // the dashboard has its own side menu on desktop

  const items: Item[] = [
    { to: '/admin', label: 'Dashboard', on: (p, tb) => p === '/admin' && tb === '' },
    { to: '/admin?tab=pending', label: 'Listings', on: (p, tb) => p === '/admin' && LISTING_TABS.includes(tb) },
    { to: '/admin?tab=orders', label: 'Escrow orders', on: (p, tb) => p === '/admin' && tb === 'orders' },
    { to: '/admin?tab=identity', label: 'Identity checks', on: (p, tb) => p === '/admin' && tb === 'identity' },
    ...ADMIN_PAGES.map((x) => page(x.to, x.label)),
  ];
  const initials = user.name.trim().split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase() || 'A';

  return (
    <nav aria-label={t('Admin dashboard')} className="mx-auto w-full max-w-6xl px-4 pt-3">
      {/* tm-nav2: who is signed in. Language and theme are already in the header. */}
      <div className="mb-3 flex items-center gap-3 md:hidden">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full tm-admin-gold text-sm font-extrabold text-[#1A1405]">{initials}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-extrabold">{user.name}</p>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{t('Admin')}</p>
        </div>
      </div>
      <div ref={row} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {items.map((it) => {
          const on = it.on(pathname, tab);
          return (
            <Link
              key={it.to}
              to={it.to}
              aria-current={on ? 'page' : undefined}
              className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-bold transition ${on ? 'border-transparent tm-admin-gold text-[#1A1405] shadow-sm' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'}`}
            >
              {t(it.label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
