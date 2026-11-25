import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';

/** The pinned "Chat with Admin" card on the Inbox page, with a badge for unread replies. */
export default function SupportCard() {
  const { t } = useI18n();
  const [unread, setUnread] = useState(0);
  useEffect(() => { api<{ unread: number }>('/support/unread').then((r) => setUnread(r.unread)).catch(() => undefined); }, []);
  return (
    <Link to="/support" className="tm-card mt-4 flex items-center gap-3 p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--blue)] text-white dark:text-[#050505]">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold">{t('Chat with Admin')}</span>
        <span className="block text-sm text-slate-600">{t('Tap to message support anytime')}</span>
      </span>
      {unread > 0 ? (
        <span className="rounded-full bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white">{unread}</span>
      ) : (
        <span className="rounded-full bg-[var(--gold)] px-3 py-1 text-xs font-bold text-[var(--gold-ink)]">{t('Pinned')}</span>
      )}
    </Link>
  );
}
