import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatETB } from '../lib/format';
import { PLATFORM_META, displayHandle, type Listing, type ListingPage, type ListingStatus } from '../types';
import PlatformIcon from './PlatformIcon';

const STATUS: Record<ListingStatus, { label: string; tone: string }> = {
  pending: { label: 'Waiting for approval', tone: 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200' },
  active: { label: 'Live', tone: 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' },
  escrow: { label: 'In progress', tone: 'border-blue-400 bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200' },
  sold: { label: 'Sold', tone: 'border-slate-400 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200' },
  rejected: { label: 'Rejected', tone: 'border-red-300 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200' },
};

function Pic({ l }: { l: Listing }) {
  const apiBase = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
  const src = l.hasPhoto ? `${apiBase}/listings/${l._id}/avatar` : l.avatarUrl && /^https?:\/\//i.test(l.avatarUrl) ? l.avatarUrl : null;
  return src ? (
    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200 object-cover" />
  ) : (
    <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-600"><PlatformIcon platform={l.platform} /></span>
  );
}

interface MyStats {
  items: { id: string; views: number; favorites: number; status: string }[];
  totals: { listings: number; views: number; favorites: number; sold: number; earnedETB: number };
}

/** The seller's own channels, accounts and websites with their status. */
export default function MyListingsPage() {
  const { t, lang } = useI18n();
  const L = (en: string, am: string) => (lang === 'am' ? am : en); // tm-analytics-ui
  const [items, setItems] = useState<Listing[] | null>(null);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<MyStats | null>(null);

  useEffect(() => {
    api<ListingPage>('/listings?mine=true&limit=50')
      .then((r) => setItems(r.items))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  // Own numbers only (the server returns just this seller's listings). If it fails, the page works without them.
  useEffect(() => {
    api<MyStats>('/listings/mine/stats').then(setStats).catch(() => setStats(null));
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">{t('My channels')}</h1>
        <Link to="/sell" className="rounded-2xl bg-[var(--gold)] px-4 py-2.5 text-sm font-extrabold text-[var(--gold-ink)]">+ {t('Sell a channel')}</Link>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {!items && !error && <p className="mt-8 text-sm text-slate-500">{t('Loading...')}</p>}
      {items && items.length === 0 && (
        <div className="mt-10 text-center">
          <p className="text-lg font-extrabold">{t('You have no listings yet.')}</p>
          <Link to="/sell" className="mt-4 inline-block rounded-full bg-[var(--gold)] px-6 py-3 text-sm font-extrabold text-[var(--gold-ink)]">{t('Sell a channel')}</Link>
        </div>
      )}
      {stats && stats.totals.listings > 0 && (
        <section aria-label={L('Your numbers', 'የእርስዎ ቁጥሮች')} className="mt-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([
              [L('Views', 'እይታዎች'), String(stats.totals.views)],
              [L('Saved by buyers', 'ያስቀመጡ ሰዎች'), String(stats.totals.favorites)],
              [L('Sold', 'የተሸጡ'), String(stats.totals.sold)],
              [L('You received', 'የተቀበሉት'), formatETB(stats.totals.earnedETB)],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-3 text-center">
                <p className="text-lg font-extrabold">{value}</p>
                <p className="text-xs font-semibold text-slate-600">{label}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">{L('Views count each visitor once per hour. Your own visits are not counted. You only see a number for saves, never who saved.', 'እይታ ለእያንዳንዱ ጎብኚ በሰዓት አንድ ጊዜ ይቆጠራል። የራስዎ ጉብኝት አይቆጠርም። ስንት ሰው እንዳስቀመጠ ቁጥሩን ብቻ ያያሉ፤ ማን እንደሆነ አይታይም።')}</p>
        </section>
      )}
      <ul className="mt-5 space-y-3">
        {(items ?? []).map((l) => {
          const s = STATUS[l.status];
          const st = stats?.items.find((x) => x.id === l._id);
          return (
            <li key={l._id} className="rounded-2xl border-2 border-[var(--blue)] bg-white p-4">
              <div className="flex items-start gap-3">
                <Pic l={l} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-extrabold">{displayHandle(l.platform, l.handle)}</p>
                  <p className="text-sm text-slate-600">{PLATFORM_META[l.platform].label}{l.platform !== 'website' ? ` · ${formatCompact(l.subscribers)}` : ''}</p>
                  <p className="mt-1 text-sm font-bold">{t('You receive')}: {formatETB(l.priceETB)}</p>
                  {st && l.status !== 'pending' && l.status !== 'rejected' && (
                    <p className="mt-1 text-xs font-semibold text-slate-600">{L('Views', 'እይታ')}: {st.views} · {L('Saved', 'የተቀመጠ')}: {st.favorites}</p>
                  )}
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${s.tone}`}>{t(s.label)}</span>
              </div>
              {l.status === 'active' && <RenewButton listing={l} />}
              {l.status === 'rejected' && l.rejectionReason && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{t('Reason')}: {l.rejectionReason}</p>
              )}
              {l.status === 'escrow' && (
                <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:bg-blue-950/40 dark:text-blue-200">{t('A buyer has bought this. The sale is in progress and the price is locked.')}</p>
              )}
              <div className="mt-3 flex gap-2">
                <Link to={`/listing/${l._id}`} className="flex-1 rounded-2xl border-2 border-[var(--blue)] px-4 py-2.5 text-center text-sm font-extrabold text-[var(--blue-text)]">
                  {l.status === 'pending' || l.status === 'active' ? t('Edit price') : t('Open')}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

// tm-renew: shown on an active listing about 50 days after it was created or last confirmed.
function RenewButton({ listing }: { listing: Listing }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const x = listing as unknown as { _id?: string; id?: string; renewedAt?: string; approvedAt?: string; createdAt?: string };
  const since = new Date(x.renewedAt ?? x.approvedAt ?? x.createdAt ?? Date.now()).getTime();
  if (done) return <p className="mt-2 text-sm font-semibold text-emerald-800" role="status">{t('Confirmed')}</p>;
  if (Date.now() - since < 50 * 24 * 3_600_000) return null;
  const id = x._id ?? x.id;
  if (!id) return null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try { await api(`/listings/${id}/renew`, { method: 'POST' }); setDone(true); } catch { /* the button stays, the seller can try again */ } finally { setBusy(false); }
      }}
      className="mt-2 inline-flex min-h-10 items-center rounded-full border border-slate-300 px-4 py-1.5 text-sm font-bold hover:bg-slate-100 disabled:opacity-50"
    >
      {t('Still for sale')}
    </button>
  );
}
