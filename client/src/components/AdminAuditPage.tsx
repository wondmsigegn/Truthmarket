import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';
import type { AuditEntry } from '../types';

/** Administrator: read-only log of who did what (rate changes, ID decisions, refunds, payouts, dispute decisions, 2FA changes). */
export default function AdminAuditPage() {
  const { t } = useI18n();
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [prefix, setPrefix] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (before?: string) => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ limit: '50' });
      if (prefix.trim()) q.set('action', prefix.trim());
      if (before) q.set('before', new Date(before).toISOString());
      const r = await api<{ entries: AuditEntry[]; next: string | null }>(`/admin/audit?${q}`);
      setEntries((e) => (before ? [...e, ...r.entries] : r.entries));
      setNext(r.next);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [prefix]);
  useEffect(() => { void load(); }, [load]);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Audit log')}</h1>
      <p className="text-sm text-slate-600">{t('Every sensitive admin and money action, newest first. Read-only.')}</p>
      <input className="mt-3 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600" placeholder={t('Filter by action, e.g. dispute or kyc')} value={prefix} onChange={(e) => setPrefix(e.target.value)} />
      {error && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
            <tr><th className="px-3 py-2">{t('When')}</th><th className="px-3 py-2">{t('Who')}</th><th className="px-3 py-2">{t('Action')}</th><th className="px-3 py-2">{t('Details')}</th></tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-t border-slate-100 align-top">
                <td className="whitespace-nowrap px-3 py-2">{formatDate(e.at)}</td>
                <td className="px-3 py-2">{e.actor?.name ?? '—'}<span className="block text-xs text-slate-500">{e.actorRole}</span></td>
                <td className="px-3 py-2 font-mono text-xs font-bold">{e.action}</td>
                <td className="px-3 py-2 text-slate-700">{e.summary}{e.targetId && <span className="block break-all font-mono text-[11px] text-slate-500">{e.targetType} {e.targetId}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && entries.length === 0 && !error && <p className="mt-6 text-center text-slate-500">{t('Nothing here.')}</p>}
      {next && <button type="button" onClick={() => load(next)} disabled={loading} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold hover:bg-slate-100 disabled:opacity-50">{t('Load more')}</button>}
    </main>
  );
}
