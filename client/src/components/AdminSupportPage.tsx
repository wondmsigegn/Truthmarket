import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';
import ChatThread, { type ThreadMsg } from './ChatThread';

/* tm-support2 */
interface About { kind: string; id: string; label: string }
interface Row { userId: string; name: string; email: string; phone: string; verified: boolean; role: string; lastText: string; lastFrom: string; lastAt: string; unread: number; about: About | null }
interface Who { name: string; email: string; phone: string; role: string; verified: boolean }

/** Admin inbox: every user who wrote to support, unread first, with who they are and what they wrote about. Tap one to read and answer. */
export default function AdminSupportPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [who, setWho] = useState<Who | null>(null);
  const [items, setItems] = useState<ThreadMsg[]>([]);
  const [error, setError] = useState('');
  const [sms, setSms] = useState(false);
  const [note, setNote] = useState('');

  const loadRows = useCallback(() => api<{ items: Row[] }>('/admin/support/threads').then((r) => setRows(r.items)).catch((e) => setError(errorMessage(e))), []);
  const loadThread = useCallback((id: string) => api<{ user: Who | null; items: ThreadMsg[] }>(`/admin/support/threads/${id}`).then((r) => { setWho(r.user); setItems(r.items); }).catch((e) => setError(errorMessage(e))), []);

  useEffect(() => {
    void loadRows();
    const id = window.setInterval(() => { if (!document.hidden) { void loadRows(); if (open) void loadThread(open); } }, 10000);
    return () => window.clearInterval(id);
  }, [loadRows, loadThread, open]);

  async function pick(id: string) {
    setOpen(id);
    setItems([]);
    setSms(false);
    setNote('');
    await loadThread(id);
    void loadRows();
  }
  async function reply(text: string) {
    if (!open) return;
    setError('');
    setNote('');
    try {
      const r = await api<{ smsSent?: boolean }>(`/admin/support/threads/${open}`, { method: 'POST', body: { text, sms } });
      if (sms) setNote(r.smsSent ? t('SMS sent') : t('SMS could not be sent'));
      setSms(false);
      await loadThread(open);
      void loadRows();
    } catch (e) {
      setError(errorMessage(e));
      throw e;
    }
  }

  const lastAbout = [...items].reverse().find((m) => m.context)?.context ?? null;
  const aboutText = (a: About) => `${a.kind === 'order' ? t('About order') : t('About listing')}: ${a.label}`;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <Link to="/admin" className="text-sm font-bold text-[var(--blue-text)]">← {t('Admin dashboard')}</Link>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{t('Support inbox')}</h1>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}

      {open ? (
        <section className="mt-4">
          <button type="button" onClick={() => { setOpen(null); void loadRows(); }} className="text-sm font-bold text-[var(--blue-text)]">← {t('All conversations')}</button>
          <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-3">
            <p className="font-extrabold">
              {who?.name ?? ''}
              {who?.role === 'admin' && <span className="ml-2 rounded-full bg-[rgb(232_185_60/0.25)] px-2 py-0.5 text-xs font-bold text-[#8a6410] dark:text-[#E8B93C]">{t('Admin')}</span>}
              {who?.verified && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">{t('ID verified')}</span>}
            </p>
            <p className="break-all text-sm text-slate-600">{who?.email ?? ''}{who?.phone ? ` · ${who.phone}` : ''}</p>
            {lastAbout && (
              <p className="mt-1 text-sm font-semibold">
                {aboutText(lastAbout)}
                {lastAbout.kind === 'listing' && <Link to={`/listing/${lastAbout.id}`} className="ml-2 font-bold text-[var(--blue-text)] underline">{t('View listing')}</Link>}
              </p>
            )}
          </div>
          <div className="mt-2"><ChatThread items={items} onSend={reply} theirLabel={who?.name ?? t('User')} /></div>
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} className="mt-1 h-4 w-4" />
            <span>
              <span className="font-semibold">{t('Also send an SMS to the user with my next reply')}</span>
              <span className="block text-xs text-slate-500">{t('The text only says there is a new reply; it does not contain your message.')}</span>
            </span>
          </label>
          {note && <p role="status" className="mt-2 text-sm font-semibold text-slate-700">{note}</p>}
        </section>
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.length === 0 && <li className="py-8 text-center text-sm text-slate-500">{t('No messages yet.')}</li>}
          {rows.map((r) => (
            <li key={r.userId}>
              <button type="button" onClick={() => pick(r.userId)} className="flex w-full items-center gap-3 rounded-2xl border-2 border-[var(--blue)] bg-white p-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{r.name}{r.phone ? <span className="ml-2 text-xs font-medium text-slate-500">{r.phone}</span> : null}</span>
                  {r.about && <span className="block truncate text-xs font-semibold text-[var(--blue-text)]">{aboutText(r.about)}</span>}
                  <span className="block truncate text-sm text-slate-600">{r.lastFrom === 'admin' ? `${t('You')}: ` : ''}{r.lastText}</span>
                  <span className="block text-xs text-slate-500">{formatDate(r.lastAt)}</span>
                </span>
                {r.unread > 0 && <span className="rounded-full bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white">{r.unread}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
