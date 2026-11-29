import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { TELEGRAM_URL } from '../lib/links';
import ChatThread, { type ThreadMsg } from './ChatThread';

/** The user's private chat with the Truth Market team. */
export default function SupportPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<ThreadMsg[]>([]);
  const [error, setError] = useState('');
  const [params] = useSearchParams();
  const listingRef = params.get('listing');
  const orderRef = params.get('order');

  const load = useCallback(() => api<{ items: ThreadMsg[] }>('/support/chat').then((r) => setItems(r.items)).catch(() => undefined), []);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => { if (!document.hidden) void load(); }, 10000);
    return () => window.clearInterval(id);
  }, [load]);

  async function send(text: string) {
    setError('');
    try {
      await api('/support/chat', { method: 'POST', body: { text, ...(listingRef ? { listing: listingRef } : {}), ...(orderRef ? { order: orderRef } : {}) } });
      await load();
    } catch (e) {
      setError(errorMessage(e));
      throw e;
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <Link to="/orders" className="text-sm font-bold text-[var(--blue-text)]">← {t('Inbox')}</Link>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{t('Chat with Admin')}</h1>
      <p className="mb-4 text-sm text-slate-600">{t('Write to our team. We answer here and you get a notification. Never send passwords.')}</p>
      {(listingRef || orderRef) && (
        <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-slate-700">
          {orderRef ? t('You are writing about an order.') : t('You are writing about a listing.')}{' '}
          {listingRef && <Link to={`/listing/${listingRef}`} className="font-bold text-[var(--blue-text)] underline">{t('View listing')}</Link>}
        </p>
      )}
      <ChatThread items={items} onSend={send} theirLabel={t('Support')} />
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {TELEGRAM_URL && (
        <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-bold text-[var(--blue-text)] hover:underline">{t('Prefer Telegram? Message us there')}</a>
      )}
    </main>
  );
}
