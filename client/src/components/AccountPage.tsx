import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';
import { TELEGRAM_URL } from '../lib/links';
import ThemeToggle from '../theme/ThemeToggle';
import LanguageToggle from './LanguageToggle';
import type { Wallet } from '../types';

function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase() || '?';
}

const Chevron = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M7 4l6 6-6 6" /></svg>
);

function Group({ title, dot, children }: { title: string; dot: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="flex items-center gap-2 px-1 text-xs font-extrabold uppercase tracking-widest text-slate-500">
        <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
        {title}
      </h2>
      <ul className="mt-2 divide-y divide-slate-200 overflow-hidden rounded-3xl border-2 border-[var(--blue)] bg-white">{children}</ul>
    </section>
  );
}

function Item({ to, href, onClick, label, badge, danger }: { to?: string; href?: string; onClick?: () => void; label: string; badge?: ReactNode; danger?: boolean }) {
  const cls = `flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left font-bold transition hover:bg-slate-50 ${danger ? 'text-red-600' : ''}`;
  const inner = (
    <>
      <span className="flex-1">{label}</span>
      {badge}
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-500"><Chevron /></span>
    </>
  );
  return (
    <li>
      {to ? <Link to={to} className={cls}>{inner}</Link> : href ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a> : <button type="button" onClick={onClick} className={cls}>{inner}</button>}
    </li>
  );
}

/** Phone-first account hub: profile and balances up top, then every account page one tap away. */
export default function AccountPage() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [wallet, setWallet] = useState<Wallet | null>(null);

  useEffect(() => {
    if (!user || user.role === 'admin') return;
    let live = true;
    api<{ wallet: Wallet }>('/wallet').then((r) => live && setWallet(r.wallet)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [user]);

  if (!user) return null;
  const idLabel = user.role === 'admin' ? t('Admin') : user.verifiedSeller ? t('Verified seller') : user.kycStatus === 'flagged' ? t('Account on hold') : user.kycStatus === 'pending_review' ? t('ID under review') : t('Verify identity to sell');

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6">
      <section className="overflow-hidden rounded-3xl border-2 border-[var(--blue)] bg-white p-6 text-center shadow-sm">
        <div className="mx-auto grid h-28 w-28 place-items-center rounded-full border-4 border-slate-200 bg-gradient-to-br from-[#F7D46A] to-[#D49A1B] text-4xl font-extrabold text-slate-900">{initials(user.name)}</div>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{user.name}</h1>
        <p className="mx-auto mt-2 inline-block max-w-full truncate rounded-full border border-slate-200 px-4 py-1.5 text-sm text-slate-600">{user.email}</p>
        <p className="mt-3"><Link to="/verify" className="inline-block rounded-full bg-[var(--gold-soft)] px-3 py-1 text-xs font-bold text-[var(--gold-text)]">{idLabel}</Link></p>
        {user.role !== 'admin' && (
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-200 pt-5 text-left">
            <div className="tm-tile">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">{t('Available')}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-600">{formatETB(wallet?.availableETB ?? 0)}</p>
            </div>
            <div className="tm-tile">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500">{t('Locked (pending)')}</p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-amber-600">{formatETB((wallet?.lockedETB ?? 0) + (wallet?.pendingETB ?? 0))}</p>
            </div>
          </div>
        )}
      </section>

      <Group title={t('Personalize')} dot="bg-sky-400">
        <Item to="/verify" label={t('Personal details')} />
        <li className="flex min-h-14 items-center gap-3 px-4 py-3">
          <span className="flex-1 font-bold">{t('Language')}</span>
          <LanguageToggle />
        </li>
        <li className="flex min-h-14 items-center gap-3 px-4 py-3">
          <span className="flex-1 font-bold">{t('Appearance')}</span>
          <ThemeToggle />
        </li>
      </Group>

      <Group title={t('Account')} dot="bg-teal-400">
        <Item to="/security" label={t('Security')} />
        <Item to="/dashboard" label={t('Dashboard')} />
        <Item to="/orders" label={t('My orders')} />
        {user.role === 'admin' && <Item to="/admin" label={t('Admin dashboard')} />}
      </Group>

      {user.role !== 'admin' && (
        <Group title={t('Wallet')} dot="bg-emerald-400">
          <Item to="/wallet" label={t('My wallet')} badge={<span className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">{formatETB(wallet?.availableETB ?? 0)}</span>} />
          <Item to="/wallet" label={t('Withdraw')} />
        </Group>
      )}

      <Group title={t('Need help?')} dot="bg-sky-400">
        {TELEGRAM_URL ? <Item href={TELEGRAM_URL} label={t('Contact us')} /> : <Item to="/terms" label={t('Terms of Service')} />}
        <Item to="/privacy" label={t('Privacy Policy')} />
      </Group>

      <ul className="tm-card mt-6 overflow-hidden border-red-200">
        <Item
          danger
          label={t('Log out')}
          onClick={() => {
            logout();
            navigate('/');
          }}
        />
      </ul>
    </main>
  );
}
