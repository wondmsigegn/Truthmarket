import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, formatETB } from '../lib/format';
import { PLATFORM_META, type ListingPage } from '../types';

/* tm-command: what needs the admin's attention now. Every number comes from real records; nothing here changes data. */

interface Entry { id: string; at: string; action: string; summary: string; actor: { name: string } | null }
interface Receipt { order: { id: string; status?: string } | null }

const card = 'rounded-2xl border border-white/10 bg-[#121216] p-4';

function Panel({ title, to, link, children }: { title: string; to: string; link: string; children: ReactNode }) {
  return (
    <section className={card}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-extrabold text-[#f5f5f7]">{title}</h3>
        <Link to={to} className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold text-[#f3c98b]">{link}</Link>
      </div>
      {children}
    </section>
  );
}

export default function AdminCommandCenter() {
  const { t } = useI18n();
  const [pending, setPending] = useState<ListingPage | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [receipts, setReceipts] = useState<number | null>(null);
  const [activity, setActivity] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const get = <T,>(path: string, use: (data: T) => void) => {
      api<T>(path).then((d) => { if (live) use(d); }).catch(() => { if (live) setFailed(true); });
    };
    get<ListingPage>('/listings?status=pending&limit=4&sort=newest', setPending);
    get<{ counts?: Record<string, number> }>('/escrow?limit=1', (d) => setCounts(d.counts ?? {}));
    get<{ items: Receipt[] }>('/admin/receipts', (d) => setReceipts(new Set(d.items.flatMap((r) => (r.order?.status === 'PENDING_PAYMENT' ? [r.order.id] : []))).size));
    get<{ entries: Entry[] }>('/admin/audit?limit=6', (d) => setActivity(d.entries));
    return () => { live = false; };
  }, []);

  const tiles: { label: string; value: number | null; to: string }[] = [
    { label: 'Pending review', value: pending ? pending.total : null, to: '/admin?tab=pending' },
    { label: 'Payment receipts to check', value: receipts, to: '/admin/receipts' },
    { label: 'Open disputes', value: counts ? counts.DISPUTED ?? 0 : null, to: '/admin/disputes' },
    { label: 'Refunds to send', value: counts ? counts.REFUND_REQUIRED ?? 0 : null, to: '/admin/refunds' },
  ];

  return (
    <div className="mt-5 rounded-3xl border border-[#f3c98b]/25 bg-[#09090b] p-3 sm:p-5">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#f3c98b]">{t('Needs your attention')}</p>
      {failed && <p role="alert" className="mt-2 text-xs font-semibold text-red-300">{t('Some numbers could not be loaded. Refresh the page.')}</p>}

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((tile) => {
          const hot = (tile.value ?? 0) > 0;
          return (
            <Link key={tile.label} to={tile.to} className={`rounded-2xl border p-4 ${hot ? 'border-[#f3c98b]/60 bg-[#1f1a12] shadow-[0_0_26px_-8px_rgb(243_201_139/0.45)]' : 'border-white/10 bg-[#121216]'}`}>
              <span className="block text-[11px] font-bold uppercase leading-tight tracking-wide text-slate-400">{t(tile.label)}</span>
              <span className={`mt-2 block text-3xl font-extrabold tabular-nums ${hot ? 'text-[#f3c98b]' : 'text-[#f5f5f7]'}`}>{tile.value ?? '-'}</span>
            </Link>
          );
        })}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel title={t('Verification queue')} to="/admin?tab=pending" link={t('View all')}>
          {!pending ? <p className="text-xs text-slate-400">{t('Loading...')}</p> : pending.items.length === 0 ? <p className="text-xs text-slate-400">{t('Nothing here.')}</p> : (
            <ul className="space-y-2">
              {pending.items.map((l) => (
                <li key={l._id}>
                  <Link to="/admin?tab=pending" className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#16161b] p-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-[#f5f5f7]">{l.title}</span>
                      <span className="block truncate text-xs text-slate-400">{PLATFORM_META[l.platform].label} · {formatDate(l.createdAt)}</span>
                    </span>
                    <span className="shrink-0 text-xs font-extrabold tabular-nums text-[#f3c98b]">{formatETB(l.priceETB)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={t('Recent activity')} to="/admin/audit" link={t('Audit log')}>
          {!activity ? <p className="text-xs text-slate-400">{t('Loading...')}</p> : activity.length === 0 ? <p className="text-xs text-slate-400">{t('Nothing here.')}</p> : (
            <ul className="divide-y divide-white/5">
              {activity.map((e) => (
                <li key={e.id} className="py-2 first:pt-0 last:pb-0">
                  <p className="break-words text-sm font-semibold text-[#f5f5f7]">{e.summary || e.action}</p>
                  <p className="text-xs text-slate-400">{e.actor?.name ? `${e.actor.name} · ` : ''}{formatDate(e.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
