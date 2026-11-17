import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatETB } from '../lib/format';
import type { RevenueReportRow } from '../types';

/** Revenue per period as bars (oldest left, newest right). Plain SVG, no library; the table below carries the exact numbers. */
export default function RevenueChart({ rows }: { rows: RevenueReportRow[] }) {
  const { t } = useI18n();
  if (rows.length === 0) return null;
  const data = [...rows].sort((a, b) => a.period.localeCompare(b.period)).slice(-24);
  const max = Math.max(1, ...data.map((r) => r.revenueETB));
  const W = 640, H = 180, padL = 44, padB = 22, padT = 8;
  const bw = (W - padL) / data.length;
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  const label = `${t('Revenue')}: ${data.map((r) => `${r.period} ${formatETB(r.revenueETB)}`).join(', ')}`;
  const step = Math.ceil(data.length / 8);
  return (
    <figure className="mt-3 rounded-2xl border border-slate-200 bg-white p-3">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={padL} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="currentColor" strokeOpacity={0.12} />
            <text x={padL - 6} y={y(max * f) + 4} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity={0.6}>{formatCompact(Math.round(max * f))}</text>
          </g>
        ))}
        {data.map((r, i) => {
          const top = y(r.revenueETB);
          return (
            <g key={r.period}>
              <rect x={padL + i * bw + bw * 0.15} y={top} width={bw * 0.7} height={Math.max(1, H - padB - top)} rx={3} fill="#1d5bff">
                <title>{`${r.period}: ${formatETB(r.revenueETB)} · ${r.sales} ${t('Sales')}`}</title>
              </rect>
              {i % step === 0 && <text x={padL + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="9" fill="currentColor" fillOpacity={0.6}>{r.period.slice(-5)}</text>}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
