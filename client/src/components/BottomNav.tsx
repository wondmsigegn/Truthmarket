import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';

type IconProps = { className?: string };
const base = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

const Grid = ({ className }: IconProps) => (
  <svg {...base} className={className}><rect x="3.5" y="3.5" width="7" height="9" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="15.5" width="7" height="5" rx="1.5" /></svg>
);
const Bag = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M6 8h12l1 12H5zM9 8a3 3 0 016 0" /></svg>
);
const Plus = ({ className }: IconProps) => (
  <svg {...base} className={className} strokeWidth={2.6}><path d="M12 5v14M5 12h14" /></svg>
);
const Inbox = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M3 13l3-8h12l3 8M3 13v6h18v-6M3 13h5l1 3h6l1-3h5" /></svg>
);
const User = ({ className }: IconProps) => (
  <svg {...base} className={className}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></svg>
);

/**
 * Phone-only tab bar (hidden from the md breakpoint up, where the header does the job).
 * Dashboard, Marketplace, a raised gold Sell button, Orders (the inbox) and Account.
 * Fixed to the bottom with safe-area padding; App's Layout reserves matching space.
 */
export default function BottomNav() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();

  const side = [
    { to: '/dashboard', label: t('Dashboard'), Icon: Grid, on: pathname.startsWith('/dashboard') },
    { to: '/', label: t('Market'), Icon: Bag, on: pathname === '/' || pathname.startsWith('/listing') || pathname.startsWith('/seller') },
    null,
    { to: '/orders', label: t('Orders'), Icon: Inbox, on: pathname.startsWith('/orders') },
    user
      ? { to: '/account', label: t('Account'), Icon: User, on: ['/account', '/verify', '/security', '/wallet'].some((p) => pathname.startsWith(p)) }
      : { to: '/login', label: t('Log in'), Icon: User, on: ['/login', '/register'].includes(pathname) },
  ];

  return (
    <nav aria-label={t('Main navigation')} className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] md:hidden">
      <ul className="tm-bar pointer-events-auto relative mx-auto grid max-w-md grid-cols-5 rounded-3xl border border-slate-200 px-1 shadow-[0_16px_40px_-12px_rgba(0,0,0,.45)]">
        {side.map((it, i) =>
          it ? (
            <li key={it.to}>
              <NavLink to={it.to} aria-current={it.on ? 'page' : undefined} className={`flex min-h-[3.6rem] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors active:scale-95 ${it.on ? 'text-teal-500' : 'text-slate-500'}`}>
                <it.Icon className="h-6 w-6" />
                <span className="max-w-full truncate">{it.label}</span>
              </NavLink>
            </li>
          ) : (
            <li key="sell" className="flex flex-col items-center justify-end">
              <NavLink to="/sell" aria-label={t('Sell')} className="tm-fab -mt-8 grid h-[3.7rem] w-[3.7rem] place-items-center rounded-full transition active:scale-95">
                <Plus className="h-7 w-7" />
              </NavLink>
              <span className="pb-1.5 text-[11px] font-semibold text-slate-500">{t('Sell')}</span>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}
