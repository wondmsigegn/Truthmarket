import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';

interface Msg { id: string; from: 'buyer' | 'seller' | 'support'; mine: boolean; text: string; at: string | null }

/** Private conversation of one order: buyer and seller (and support inside a dispute). Opens after payment; stays readable as a record. */
export default function OrderChat({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Msg[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(() => api<{ items: Msg[]; canWrite: boolean }>(`/escrow/${orderId}/chat`).then((r) => { setItems(r.items); setCanWrite(r.canWrite); }).catch(() => undefined), [orderId]);
  useEffect(() => {
    if (!open) return;
    void load();
    const id = window.setInterval(() => { if (!document.hidden) void load(); }, 15000);
    return () => window.clearInterval(id);
  }, [open, load]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [items.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setBusy(true);
    setError('');
    try {
      await api(`/escrow/${orderId}/chat`, { method: 'POST', body: { text: v } });
      setText('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const who = (m: Msg) => (m.mine ? t('You') : m.from === 'support' ? t('Support') : m.from === 'seller' ? t('Seller') : t('Buyer'));

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="font-bold text-blue-700 hover:underline">
        💬 {open ? t('Hide messages') : t('Messages with the other side')}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-slate-600">{t('Keep the deal on Truth Market. Never pay or send money outside the platform: it removes your protection. These messages are kept as evidence for support.')}</p>
          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg bg-white p-2" role="log" aria-live="polite">
            {items.length === 0 && <p className="py-3 text-center text-slate-500">{t('No messages yet.')}</p>}
            {items.map((m) => (
              <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-xl px-3 py-1.5 ${m.mine ? 'bg-blue-600 text-white' : m.from === 'support' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-900'}`}>
                  <p className="text-[11px] font-bold opacity-80">{who(m)}{m.at ? ` · ${formatDate(m.at)}` : ''}</p>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>
          {canWrite ? (
            <form onSubmit={send} className="flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label={t('Write a message')} placeholder={t('Write a message')} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-blue-600" />
              <button type="submit" disabled={busy || !text.trim()} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-60">{t('Send')}</button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">{t('This conversation is closed. You can still read it.')}</p>
          )}
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 font-medium text-red-700">{error}</p>}
        </div>
      )}
    </div>
  );
}
