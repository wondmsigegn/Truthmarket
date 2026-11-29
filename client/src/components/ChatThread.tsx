import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';

export interface ThreadMsg { id: string; from: string; mine: boolean; text: string; at: string | null; seen?: boolean; context?: { kind: string; id: string; label: string } | null } // tm-support2

/** Message bubbles plus a send box. Used by the user's support chat and by the admin's reply screen. */
export default function ChatThread({ items, onSend, theirLabel }: { items: ThreadMsg[]; onSend: (text: string) => Promise<void>; theirLabel: string }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [items.length]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = text.trim();
    if (!v || busy) return;
    setBusy(true);
    try { await onSend(v); setText(''); } finally { setBusy(false); }
  }

  return (
    <div>
      <div className="max-h-[55vh] min-h-48 space-y-2 overflow-y-auto rounded-2xl border-2 border-[var(--blue)] bg-white p-3" role="log" aria-live="polite">
        {items.length === 0 && <p className="py-8 text-center text-sm text-slate-500">{t('No messages yet.')}</p>}
        {items.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.mine ? 'bg-[var(--blue)] !text-white dark:!text-[#050505]' : 'bg-slate-100 text-slate-900'}`}>
              <p className="text-[11px] font-bold opacity-80">{m.mine ? t('You') : theirLabel}{m.at ? ` · ${formatDate(m.at)}` : ''}</p>
              {m.context && <p className="mt-0.5 text-[11px] font-semibold opacity-80">{m.context.kind === 'order' ? t('About order') : t('About listing')}: {m.context.label}</p>}
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              {m.mine && m.seen !== undefined && <p className="mt-0.5 text-right text-[10px] font-semibold opacity-80">{m.seen ? `✓✓ ${t('Seen')}` : `✓ ${t('Delivered')}`}</p>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label={t('Write a message')} placeholder={t('Write a message')} className="min-w-0 flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm" />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-2xl bg-[var(--gold)] px-5 py-3 text-sm font-extrabold text-[var(--gold-ink)] disabled:opacity-60">{t('Send')}</button>
      </form>
    </div>
  );
}
