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

// tm-flag (Ethiopian flag colours, compact rows). tm-tiles-fit. tm-account-v2: Jano-style account hub (coloured icon tile on every row, grouped sections).
import TelegramConnect from './TelegramConnect'; // tm-tgbot
import { shareTruthMarket } from './ShareApp';
function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase() || '?';
}

const Chevron = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M7 4l6 6-6 6" /></svg>
);

// Complete class strings so Tailwind keeps them.
const TONES = {
  sky: 'border-transparent bg-[#078930] text-white',
  teal: 'border-transparent bg-[#078930] text-white',
  violet: 'border-transparent bg-[#DA121A] text-white',
  rose: 'border-transparent bg-[#DA121A] text-white',
  amber: 'border-transparent bg-[#FCDD09] text-[#1A1405]',
  emerald: 'border-transparent bg-[#078930] text-white',
  orange: 'border-transparent bg-[#DA121A] text-white',
  red: 'border-transparent bg-[#DA121A] text-white',
  indigo: 'border-transparent bg-[#FCDD09] text-[#1A1405]',
} as const;
type Tone = keyof typeof TONES;

const ICONS = {
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c0-3.3 3.6-6 8-6s8 2.7 8 6',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  moon: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z',
  shield: 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  inbox: 'M4 13l2-8h12l2 8v6H4v-6zm0 0h5l1 2h4l1-2h5',
  chat: 'M4 5h16v11H9l-5 4V5z',
  wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7zm0 0l2-3h12M16 14h2',
  swap: 'M7 7h12l-3-3M17 17H5l3 3',
  up: 'M12 19V6m-6 6l6-6 6 6',
  headset: 'M4 14v-2a8 8 0 0116 0v2M4 14h3v5H4zM17 14h3v5h-3z',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 118 0v3',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  admin: 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3zM9 12l2 2 4-4',
  out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  share: 'M18 8a3 3 0 100-6 3 3 0 000 6zM6 15a3 3 0 100-6 3 3 0 000 6zM18 22a3 3 0 100-6 3 3 0 000 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
} as const;

function Icon({ name, tone }: { name: keyof typeof ICONS; tone: Tone }) {
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${TONES[tone]}`}>
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
    </span>
  );
}

function Group({ title, dot, children }: { title: string; dot: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h2 className="flex items-center gap-2 px-1 text-xs font-extrabold uppercase tracking-widest text-slate-500">
        <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
        {title}
      </h2>
      <ul className="mt-2 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-300 bg-white">{children}</ul>
    </section>
  );
}

interface ItemProps { to?: string; href?: string; onClick?: () => void; label: string; icon: keyof typeof ICONS; tone: Tone; badge?: ReactNode; danger?: boolean }

function Item({ to, href, onClick, label, icon, tone, badge, danger }: ItemProps) {
  const cls = `flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left font-bold transition hover:bg-slate-50 ${danger ? 'text-red-600' : ''}`;
  const inner = (
    <>
      <Icon name={icon} tone={tone} />
      <span className="flex-1">{label}</span>
      {badge}
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-slate-500"><Chevron /></span>
    </>
  );
  return (
    <li>
      {to ? <Link to={to} className={cls}>{inner}</Link> : href ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a> : <button type="button" onClick={onClick} className={cls}>{inner}</button>}
    </li>
  );
}

function ToggleRow({ label, icon, tone, children }: { label: string; icon: keyof typeof ICONS; tone: Tone; children: ReactNode }) {
  return (
    <li className="flex min-h-12 items-center gap-3 px-4 py-2">
      <Icon name={icon} tone={tone} />
      <span className="flex-1 font-bold">{label}</span>
      {children}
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
  const isAdmin = user.role === 'admin';
  const idLabel = isAdmin ? t('Admin') : user.verifiedSeller ? t('Verified seller') : user.kycStatus === 'flagged' ? t('Account on hold') : user.kycStatus === 'pending_review' ? t('ID under review') : t('Verify identity to sell');

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6">
      <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white p-5 text-center shadow-sm">
        <div className="mx-auto grid h-24 w-24 place-items-center rounded-full border-4 border-[#FCDD09] bg-[#078930] text-3xl font-extrabold text-white ring-4 ring-[#DA121A]">{initials(user.name)}</div>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{user.name}</h1>
        <p className="mx-auto mt-2 inline-block max-w-full truncate rounded-full border border-slate-200 px-4 py-1.5 text-sm text-slate-600">{user.email}</p>
        <p className="mt-3"><Link to="/verify" className="inline-block rounded-full bg-[var(--gold-soft)] px-3 py-1 text-xs font-bold text-[var(--gold-text)]">{idLabel}</Link></p>
        {!isAdmin && (
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-200 pt-5 text-left">
            <Link to="/wallet" className="tm-tile flex items-center gap-3">
              <span className="hidden shrink-0 min-[400px]:block"><Icon name="wallet" tone="emerald" /></span>
              <span className="min-w-0">
                <span className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500">{t('Available')}</span>
                <span className="block text-base font-extrabold tabular-nums break-words text-emerald-600">{formatETB(wallet?.availableETB ?? 0)}</span>
              </span>
            </Link>
            <Link to="/wallet" className="tm-tile flex items-center gap-3">
              <span className="hidden shrink-0 min-[400px]:block"><Icon name="lock" tone="amber" /></span>
              <span className="min-w-0">
                <span className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500">{t('Locked (pending)')}</span>
                <span className="block text-base font-extrabold tabular-nums break-words text-amber-600">{formatETB((wallet?.lockedETB ?? 0) + (wallet?.pendingETB ?? 0))}</span>
              </span>
            </Link>
          </div>
        )}
      </section>

      <Group title={t('Personalize')} dot="bg-[#078930]">
        <Item to="/verify" icon="user" tone="sky" label={t('Personal details')} />
        <ToggleRow label={t('Language')} icon="globe" tone="indigo"><LanguageToggle /></ToggleRow>
        <ToggleRow label={t('Appearance')} icon="moon" tone="violet"><ThemeToggle /></ToggleRow>
      </Group>

      <Group title={t('Account')} dot="bg-[#FCDD09]">
        <Item to="/security" icon="shield" tone="teal" label={t('Security')} />
        <Item to="/dashboard" icon="grid" tone="amber" label={t('Dashboard')} />
        {!isAdmin && <Item to="/my-listings" icon="list" tone="violet" label={t('Channels')} />}
        {isAdmin && <Item to="/admin" icon="admin" tone="red" label={t('Admin dashboard')} />}
      </Group>

      <Group title={t('Invite friends')} dot="bg-[#0EA5E9]">
        <Item onClick={() => { void shareTruthMarket(t); }} icon="share" tone="sky" label={t('Share Truth Market')} />
      </Group>
      <TelegramConnect />

      <Group title={t('Messages')} dot="bg-[#DA121A]">
        <Item to="/orders" icon="inbox" tone="sky" label={t('Inbox')} />
        <Item to={isAdmin ? '/admin/support' : '/support'} icon="chat" tone="amber" label={isAdmin ? t('Support inbox') : t('Chat with Admin')} />
      </Group>

      {!isAdmin && (
        <Group title={t('Wallet')} dot="bg-[#078930]">
          <Item to="/wallet" icon="wallet" tone="emerald" label={t('My wallet')} badge={<span className="rounded-full border border-emerald-500/50 bg-emerald-500/15 px-3 py-1 text-sm font-bold text-emerald-600">{formatETB(wallet?.availableETB ?? 0)}</span>} />
          <Item to="/wallet" icon="swap" tone="amber" label={t('Transactions')} />
          <Item to="/wallet" icon="up" tone="orange" label={t('Withdraw')} />
        </Group>
      )}

      <Group title={t('Need help?')} dot="bg-[#FCDD09]">
        {TELEGRAM_URL ? <Item href={TELEGRAM_URL} icon="headset" tone="sky" label={t('Contact us')} /> : <Item to="/terms" icon="doc" tone="sky" label={t('Terms of Service')} />}
        <Item to="/privacy" icon="lock" tone="indigo" label={t('Privacy Policy')} />
      </Group>

      <ul className="tm-card mt-6 overflow-hidden border-red-200">
        <Item
          danger
          icon="out"
          tone="red"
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
