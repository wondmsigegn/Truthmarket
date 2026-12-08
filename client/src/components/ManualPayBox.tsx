// tm-manualpay
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatETB } from '../lib/format';

interface Info { instructions: string; totalETB: number; txRef: string }

/** Bank-transfer instructions for a pending order. Shows nothing when the server is not in manual payment mode. */
export default function ManualPayBox({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    let alive = true;
    api<Info>(`/manual-pay/order/${orderId}`).then((r) => { if (alive) setInfo(r); }).catch(() => undefined);
    return () => { alive = false; };
  }, [orderId]);
  if (!info) return null;
  return (
    <section className="mt-3 rounded-xl border-[1.5px] border-slate-900 bg-white p-3 text-sm text-slate-900">
      <p className="font-extrabold">{t('How to pay')}</p>
      <p className="mt-1">{t('Amount to send')}: <span className="font-extrabold">{formatETB(info.totalETB)}</span></p>
      <pre className="mt-2 whitespace-pre-wrap break-words font-sans">{info.instructions}</pre>
      <p className="mt-2">{t('Payment code')}: <span className="select-all break-all font-mono font-bold">{info.txRef}</span></p>
      <p className="mt-2 text-xs text-slate-600">{t('After you pay, upload the receipt and type the transaction number below. Your order is paid only after we see the money in our account.')}</p>
    </section>
  );
}
