// tm-manualpay
import { useCallback, useEffect, useState } from 'react';
import { api, apiImageUrl, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';
import { useManualPay } from '../lib/manualPay';

interface Row {
  id: string; reference: string; note: string; at: string | null; payerName?: string; payerPhone?: string; telegram?: string;
  order: { id: string; txRef?: string; status?: string; totalETB?: number } | null;
  buyer: { name?: string; phone?: string } | null;
}

/** Administrator: receipt screenshots sent by buyers. In manual payment mode, confirm a payment only after the money is in YOUR bank account. */
export default function AdminReceiptsPage() {
  const { t } = useI18n();
  const manual = useManualPay();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [shown, setShown] = useState<{ id: string; url: string } | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');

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

  async function confirm(r: Row) {
    if (!r.order) return;
    const amountETB = Number(amounts[r.id]);
    if (!amountETB || amountETB <= 0) { setError(t('Type the amount you received.')); return; }
    if (!window.confirm(t('Confirm only if the money is already in your bank account. Continue?'))) return;
    setBusyId(r.id); setError('');
    try {
      await api<{ ok: boolean }>(`/admin/manual-pay/${r.order.id}/confirm`, { method: 'POST', body: { reference: r.reference, amountETB } });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId('');
    }
  }

  async function reject(r: Row) {
    if (!r.order) return;
    if (!window.confirm(t('Reject this payment? The order will be cancelled.'))) return;
    setBusyId(r.id); setError('');
    try {
      await api<{ ok: boolean }>(`/admin/manual-pay/${r.order.id}/reject`, { method: 'POST', body: {} });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId('');
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">{t('Payment receipts')}</h1>
      <p className="text-sm text-slate-600">
        {manual
          ? t('A receipt is only evidence. An order becomes paid only when you confirm that the money arrived in your bank account.')
          : t('A receipt is only evidence. An order becomes paid only when Chapa confirms it. Search the order reference in the Chapa dashboard before you refund by hand.')}
      </p>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {rows.length === 0 && !error && <p className="mt-8 text-center text-slate-500">{t('Nothing here.')}</p>}
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-2xl border-[1.5px] border-slate-900 bg-white p-4 text-sm">
            <p className="font-extrabold">{r.buyer?.name} <span className="font-semibold text-slate-500">{r.buyer?.phone}</span></p>
            {r.order && <p>{t('Order')}: <span className="select-all font-mono">{r.order.txRef}</span> · {r.order.status} · {formatETB(r.order.totalETB ?? 0)}</p>}
            {r.reference && <p>{t('Transaction number')}: <span className="select-all font-mono font-bold">{r.reference}</span></p>}
            {(r.payerName || r.payerPhone || r.telegram) && (
              <p>{t('Paid by')}: <span className="font-bold">{r.payerName}</span>{' '}
                {r.payerPhone && <span className="select-all font-mono">{r.payerPhone}</span>}{' '}
                {r.telegram && <a href={`https://t.me/${encodeURIComponent(r.telegram)}`} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-700 underline">@{r.telegram}</a>}
              </p>
            )}
            <p className="text-xs text-slate-500">{r.at ? formatDate(r.at) : ''}</p>
            <button onClick={() => (shown?.id === r.id ? setShown(null) : void view(r))} className="mt-2 rounded-lg border border-slate-900 px-3 py-1.5 font-bold hover:bg-slate-900 hover:text-white">
              {shown?.id === r.id ? t('Hide screenshot') : t('View screenshot')}
            </button>
            {shown?.id === r.id && <img src={shown.url} alt={t('Receipt screenshot')} className="mt-3 max-h-[28rem] max-w-full rounded-lg border border-slate-200 object-contain" />}
            {manual && r.order?.status === 'PENDING_PAYMENT' && (
              <div className="mt-3 rounded-lg border border-slate-300 p-3">
                <p className="font-bold">{t('Expected')}: {formatETB(r.order.totalETB ?? 0)}</p>
                <label className="mt-2 block text-xs font-semibold">{t('Amount received (ETB)')}
                  <input
                    type="number" inputMode="decimal" min="0" value={amounts[r.id] ?? ''}
                    onChange={(e) => setAmounts((a) => ({ ...a, [r.id]: e.target.value }))}
                    className="mt-1 block w-full rounded-lg border border-slate-400 px-3 py-2 text-base"
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button disabled={busyId === r.id} onClick={() => void confirm(r)} className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white disabled:opacity-50">{t('Money is in my bank: confirm')}</button>
                  <button disabled={busyId === r.id} onClick={() => void reject(r)} className="rounded-lg border border-red-700 px-3 py-2 font-bold text-red-700 disabled:opacity-50">{t('Payment not found: reject')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
