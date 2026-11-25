import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';
import ChatThread, { type ThreadMsg } from './ChatThread';

interface Row { userId: string; name: string; email: string; lastText: string; lastFrom: string; lastAt: string; unread: number }

/** Admin inbox: every user who wrote to support, unread first. Tap one to read and answer. */
export default function AdminSupportPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [who, setWho] = useState<{ name: string; email: string } | null>(null);
  const [items, setItems] = useState<ThreadMsg[]>([]);
  const [error, setError] = useState('');

  const loadRows = useCallback(() => api<{ items: Row[] }>('/admin/support/threads').then((r) => setRows(r.items)).catch((e) => setError(errorMessage(e))), []);
  const loadThread = useCallback((id: string) => api<{ user: { name: string; email: string } | null; items: ThreadMsg[] }>(`/admin/support/threads/${id}`).then((r) => { setWho(r.user); setItems(r.items); }).catch((e) => setError(errorMessage(e))), []);

  useEffect(() => {
    void loadRows();
    const id = window.setInterval(() => { if (!document.hidden) { void loadRows(); if (open) void loadThread(open); } }, 10000);
    return () => window.clearInterval(id);
  }, [loadRows, loadThread, open]);

  async function pick(id: string) {
    setOpen(id);
    setItems([]);
    await loadThread(id);
    void loadRows();
  }
  async function reply(text: string) {
    if (!open) return;
    setError('');
    try {
      await api(`/admin/support/threads/${open}`, { method: 'POST', body: { text } });
      await loadThread(open);
      void loadRows();
    } catch (e) {
      setError(errorMessage(e));
      throw e;
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <Link to="/admin" className="text-sm font-bold text-[var(--blue-text)]">← {t('Admin dashboard')}</Link>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{t('Support inbox')}</h1>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}

      {open ? (
        <section className="mt-4">
          <button type="button" onClick={() => { setOpen(null); void loadRows(); }} className="text-sm font-bold text-[var(--blue-text)]">← {t('All conversations')}</button>
          <p className="mt-2 font-extrabold">{who?.name ?? ''} <span className="text-sm font-medium text-slate-500">{who?.email ?? ''}</span></p>
          <div className="mt-2"><ChatThread items={items} onSend={reply} theirLabel={who?.name ?? t('User')} /></div>
        </section>
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.length === 0 && <li className="py-8 text-center text-sm text-slate-500">{t('No messages yet.')}</li>}
          {rows.map((r) => (
            <li key={r.userId}>
              <button type="button" onClick={() => pick(r.userId)} className="flex w-full items-center gap-3 rounded-2xl border-2 border-[var(--blue)] bg-white p-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{r.name}</span>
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
