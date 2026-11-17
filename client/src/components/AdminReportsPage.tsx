import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';

interface Row {
  id: string; reason: string; note: string; status: string; createdAt: string; reporter: string;
  listing: { id: string; title: string; platform: string; handle: string; status: string; priceETB: number } | null;
}

const REASON: Record<string, string> = {
  fake_metrics: 'Fake followers or numbers', not_owner: 'Seller does not own it', scam: 'Looks like a scam',
  stolen: 'Stolen or hacked account', illegal: 'Illegal content', other: 'Something else',
};

/** Administrator: reports from buyers, grouped by listing. Dismiss (unfounded) or remove the listing. */
export default function AdminReportsPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState<'open' | 'actioned' | 'dismissed'>('open');
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ items: Row[] }>(`/admin/reports?status=${status}`)).items);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  async function resolve(r: Row, action: 'dismiss' | 'remove') {
    if (action === 'remove' && !window.confirm(t('Remove this listing? It will be rejected.'))) return;
    setBusy(r.id);
    try {
      await api(`/admin/reports/${r.id}/resolve`, { method: 'POST', body: { action } });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  // Group the rows by listing so an admin sees "3 reports on this listing" together.
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = r.listing?.id ?? r.id;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Reports')}</h1>
      <p className="text-sm text-slate-600">{t('Buyers report suspicious listings. Three different reports take a listing off sale until you decide.')}</p>
      <div className="mt-4 flex gap-2">
        {(['open', 'actioned', 'dismissed'] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s} className={`rounded-full border px-3.5 py-1.5 text-sm font-bold ${status === s ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300'}`}>
            {t(s === 'open' ? 'Open' : s === 'actioned' ? 'Removed' : 'Dismissed')}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {rows.length === 0 && !error && <p className="mt-8 text-center text-slate-500">{t('Nothing here.')}</p>}
      <ul className="mt-4 space-y-4">
        {[...groups.entries()].map(([key, list]) => {
          const l = list[0].listing;
          return (
            <li key={key} className="rounded-2xl border-[1.5px] border-slate-900 bg-white p-4 text-sm">
              <p className="text-base font-extrabold">{l?.title ?? t('Removed listing')} {l && <span className="text-sm font-semibold text-slate-500">· {formatETB(l.priceETB)} · {l.status}</span>}</p>
              {l && <p className="text-blue-700">{l.platform === 'website' ? l.handle : `@${l.handle}`}</p>}
              <p className="mt-1 font-bold text-red-700">{list.length} {list.length === 1 ? t('report') : t('reports')}</p>
              <ul className="mt-2 space-y-1.5">
                {list.map((r) => (
                  <li key={r.id} className="rounded-lg bg-slate-50 px-3 py-2">
                    <p><strong>{t(REASON[r.reason] ?? r.reason)}</strong> · {r.reporter} · {formatDate(r.createdAt)}</p>
                    {r.note && <p className="text-slate-700">{r.note}</p>}
                    {status === 'open' && (
                      <button disabled={busy === r.id} onClick={() => resolve(r, 'dismiss')} className="mt-1 text-xs font-bold text-slate-600 underline hover:text-slate-900">{t('Dismiss this report')}</button>
                    )}
                  </li>
                ))}
              </ul>
              {status === 'open' && (
                <button disabled={busy === list[0].id} onClick={() => resolve(list[0], 'remove')} className="mt-3 rounded-lg border border-red-600 px-4 py-2 font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">
                  {t('Remove listing')}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
