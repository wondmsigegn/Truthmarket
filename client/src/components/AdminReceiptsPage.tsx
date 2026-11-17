import { useCallback, useEffect, useState } from 'react';
import { api, apiImageUrl, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';

interface Row {
  id: string; reference: string; note: string; at: string | null;
  order: { id: string; txRef?: string; status?: string; totalETB?: number } | null;
  buyer: { name?: string; phone?: string } | null;
}

/** Administrator: receipt screenshots sent by buyers. Compare each with the Chapa dashboard (search its tx_ref) before refunding by hand. */
export default function AdminReceiptsPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [shown, setShown] = useState<{ id: string; url: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api<{ items: Row[] }>('/admin/receipts')).items);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown.url); }, [shown]);

  async function view(r: Row) {
    setError('');
    try {
      setShown({ id: r.id, url: await apiImageUrl(`/receipts/${r.id}/image`) });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Payment receipts')}</h1>
      <p className="text-sm text-slate-600">{t('A receipt is only evidence. An order becomes paid only when Chapa confirms it. Search the order reference in the Chapa dashboard before you refund by hand.')}</p>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {rows.length === 0 && !error && <p className="mt-8 text-center text-slate-500">{t('Nothing here.')}</p>}
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-2xl border-[1.5px] border-slate-900 bg-white p-4 text-sm">
            <p className="font-extrabold">{r.buyer?.name} <span className="font-semibold text-slate-500">{r.buyer?.phone}</span></p>
            {r.order && <p>{t('Order')}: <span className="select-all font-mono">{r.order.txRef}</span> · {r.order.status} · {formatETB(r.order.totalETB ?? 0)}</p>}
            {r.reference && <p>{t('Transaction number')}: <span className="select-all font-mono font-bold">{r.reference}</span></p>}
            <p className="text-xs text-slate-500">{r.at ? formatDate(r.at) : ''}</p>
            <button onClick={() => (shown?.id === r.id ? setShown(null) : void view(r))} className="mt-2 rounded-lg border border-slate-900 px-3 py-1.5 font-bold hover:bg-slate-900 hover:text-white">
              {shown?.id === r.id ? t('Hide screenshot') : t('View screenshot')}
            </button>
            {shown?.id === r.id && <img src={shown.url} alt={t('Receipt screenshot')} className="mt-3 max-h-[28rem] max-w-full rounded-lg border border-slate-200 object-contain" />}
          </li>
        ))}
      </ul>
    </main>
  );
}
