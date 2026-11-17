import { useI18n } from '../i18n/I18nContext';
import type { OrderStatus } from '../types';

const STEPS = ['Payment', 'Funds in escrow', 'Account handed over', 'Funds released'] as const;

/** Where the order is: how many steps are finished, and which one is happening now. Closed orders that did not complete show no bar. */
function position(status: OrderStatus): { done: number; problem?: boolean } | null {
  switch (status) {
    case 'PENDING_PAYMENT': return { done: 0 };
    case 'FUNDS_HELD_IN_ESCROW': return { done: 2 };
    case 'TRANSFERRED': return { done: 3 };
    case 'DISPUTED': return { done: 3, problem: true };
    case 'COMPLETED': return { done: 4 };
    default: return null; // cancelled, refunded, refund in progress
  }
}

export default function OrderProgress({ status }: { status: OrderStatus }) {
  const { t } = useI18n();
  const p = position(status);
  if (!p) return null;
  return (
    <ol className="mt-3 flex items-start" aria-label={t('Order progress')}>
      {STEPS.map((label, i) => {
        const finished = i < p.done;
        const current = i === p.done && p.done < STEPS.length;
        const bad = current && p.problem;
        return (
          <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center text-center" aria-current={current ? 'step' : undefined}>
            {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-3 h-0.5 w-full ${i <= p.done ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
            <span
              className={`relative z-10 grid h-6 w-6 place-items-center rounded-full text-[11px] font-extrabold ${
                finished ? 'bg-emerald-500 text-white' : bad ? 'bg-red-600 text-white' : current ? 'bg-blue-600 text-white ring-4 ring-blue-600/20' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {finished ? '✓' : bad ? '!' : i + 1}
            </span>
            <span className={`mt-1 px-0.5 text-[10px] font-semibold leading-tight sm:text-xs ${finished || current ? 'text-slate-900' : 'text-slate-500'}`}>{t(label)}</span>
          </li>
        );
      })}
    </ol>
  );
}
