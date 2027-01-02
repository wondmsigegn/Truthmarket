import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { api, errorMessage, qs } from '../api';
import { formatCompact, formatDate, formatETB } from '../lib/format';
import { orderTotal } from '../lib/money';
import { ORDER_STATUS_META } from '../lib/orderStatus';
import { pct } from '../lib/config';
import { useWide } from '../lib/useWide';
import KycReviewPanel from './KycReviewPanel';
import AdminCommandCenter from './AdminCommandCenter';
import AdminAnalytics, { AdminGreeting } from './AdminAnalytics';
import { CATEGORIES, PLATFORMS, PLATFORM_META, TRANSFER_META, SITE_TYPE_LABEL, displayHandle, type EscrowOrder, type Listing, type ListingPage, type ListingStatus, type OrderStatus } from '../types';

/** The seller's private dashboard screenshot, loaded only when the admin asks for it. */
function ShotButton({ id }: { id: string }) {
  const [img, setImg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function toggle() {
    if (img) return setImg('');
    setBusy(true);
    setErr('');
    try { setImg((await api<{ image: string }>(`/listing-screenshots/${id}`)).image); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <div className="mt-1">
      <button type="button" onClick={() => void toggle()} disabled={busy} className="rounded-lg border border-[var(--blue)] px-3 py-1 text-xs font-extrabold text-[var(--blue-text)]">{busy ? '...' : img ? 'Hide screenshot' : 'View dashboard screenshot'}</button>
      {err && <span className="ml-2 text-xs font-semibold text-red-600">{err}</span>}
      {img && <img src={img} alt="Dashboard screenshot from the seller" className="mt-2 max-h-[28rem] rounded-xl border border-slate-300 object-contain" />}
    </div>
  );
}

type Tab = ListingStatus | 'orders' | 'identity';
const TAB_IDS = ['pending', 'active', 'escrow', 'sold', 'rejected', 'orders', 'identity'];
const isTab = (v: string | null): v is Tab => v !== null && TAB_IDS.includes(v);
const TABS: { id: Tab; label: string }[] = [
  { id: 'pending', label: 'Pending review' },
  { id: 'active', label: 'Active' },
  { id: 'escrow', label: 'In escrow' },
  { id: 'sold', label: 'Sold' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'orders', label: 'Escrow orders' },
  { id: 'identity', label: 'Identity checks' },
];

const TAB_ICON: Record<string, string> = {
  pending: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18',
  active: 'M3 12l9-9 9 9M5 10v10h14V10',
  escrow: 'M7 11V8a5 5 0 0110 0v3M5 11h14v9H5z',
  sold: 'M5 12.5l4.5 4.5L19 7.5',
  rejected: 'M6 6l12 12M18 6L6 18',
};

const PAGE_SIZE = 10; // tm-listmgmt
const ORDER_FILTERS: OrderStatus[] = ['PENDING_PAYMENT', 'FUNDS_HELD_IN_ESCROW', 'TRANSFERRED', 'DISPUTED', 'REFUND_REQUIRED', 'COMPLETED', 'REFUNDED', 'CANCELLED']; // tm-ordmgmt
const inputCls = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--blue)]';
const btn = 'rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50';

export default function AdminDashboard() {
  const { t } = useI18n();
  // The open tab lives in the address (?tab=orders) so the admin menu can link straight to it.
  const [params, setParams] = useSearchParams();
  const urlTab = params.get('tab');
  const tab: Tab = isTab(urlTab) ? urlTab : 'pending';
  const wide = useWide();
  const overview = wide && !urlTab; // desktop home: statistics only, lists open from the side menu
  const setTab = (id: Tab) => setParams({ tab: id }, { replace: true });
  const [stats, setStats] = useState<Record<string, number>>({});
  const [listings, setListings] = useState<Listing[]>([]);
  const [orders, setOrders] = useState<EscrowOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  // Listing management: search, platform filter, sort, pages and the edit form.
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [sort, setSort] = useState('newest');
  const [pg, setPg] = useState<{ tab: Tab; page: number }>({ tab: 'pending', page: 1 });
  const page = pg.tab === tab ? pg.page : 1; // every tab starts again on page 1
  const setPage = (n: number) => setPg({ tab, page: n });
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const seq = useRef(0);
  const [editing, setEditing] = useState<string | null>(null);
  // Order management: search, status chips with counts, sort, pages.
  const [osearch, setOsearch] = useState('');
  const [oquery, setOquery] = useState('');
  const [ostatus, setOstatus] = useState('');
  const [osort, setOsort] = useState('newest');
  const [ocounts, setOcounts] = useState<Record<string, number>>({});
  useEffect(() => {
    const h = setTimeout(() => { setOquery(osearch.trim()); setPg({ tab, page: 1 }); }, 350);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osearch]);
  const [form, setForm] = useState({ title: '', description: '', category: 'other', price: '', subs: '', likes: '' });
  useEffect(() => {
    const h = setTimeout(() => { setQuery(search.trim()); setPg({ tab, page: 1 }); }, 350);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  useEffect(() => {
    if (!loading && page > pages) setPg({ tab, page: pages });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, page, pages]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const s = await api<{ stats: Record<string, number> }>('/listings/stats');
      setStats(s.stats);
      if (tab === 'identity') {
        // The identity panel loads its own data.
      } else if (tab === 'orders') {
        const mine = ++seq.current;
        const r = await api<{ orders: EscrowOrder[]; total?: number; pages?: number; counts?: Record<string, number> }>(
          `/escrow${qs({ limit: PAGE_SIZE, page, sort: osort, status: ostatus || undefined, search: oquery || undefined })}`,
        );
        if (mine !== seq.current) return;
        setOrders(r.orders);
        setTotal(r.total ?? r.orders.length);
        setPages(Math.max(1, r.pages ?? 1));
        setOcounts(r.counts ?? {});
      } else {
        const mine = ++seq.current;
        const r = await api<ListingPage>(`/listings${qs({ status: tab, limit: PAGE_SIZE, sort, page, platform: platform || undefined, search: query || undefined })}`);
        if (mine !== seq.current) return; // a newer request is already on its way
        setListings(r.items);
        setTotal(r.total);
        setPages(Math.max(1, r.pages));
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [tab, sort, page, platform, query, osort, ostatus, oquery]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(id: string, fn: () => Promise<unknown>) {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const setStatus = (l: Listing, status: ListingStatus, extra: Record<string, unknown> = {}) =>
    run(l._id, () => api(`/listings/${l._id}/status`, { method: 'PATCH', body: { status, ...extra } }));

  const remove = (l: Listing) => {
    if (!window.confirm(`Delete "${l.title}" permanently? This cannot be undone.`)) return;
    run(l._id, () => api(`/listings/${l._id}`, { method: 'DELETE' }));
  };

  const startEdit = (l: Listing) => {
    setEditing(l._id);
    setForm({ title: l.title, description: l.description ?? '', category: l.category, price: String((l as Listing & { sellerNetETB?: number }).sellerNetETB ?? ''), subs: String(l.subscribers ?? 0), likes: String(l.totalLikes ?? 0) });
  };
  const saveEdit = (l: Listing) => {
    if (!window.confirm(`Save the changes to "${l.title}"?`)) return;
    const price = form.price.trim();
    run(l._id, async () => {
      await api(`/listings/${l._id}/details`, { method: 'PATCH', body: { title: form.title.trim(), description: form.description.trim(), category: form.category, ...(price ? { sellerReceivesETB: Number(price) } : {}), ...(l.platform !== 'website' ? { subscribers: Number(form.subs || 0), totalLikes: Number(form.likes || 0) } : {}) } });
      setEditing(null);
    });
  };

  const orderAction = (o: EscrowOrder, action: string) => run(o._id, () => api(`/escrow/${o._id}/${action}`, { method: 'POST', body: {} }));

  const sellerName = (l: Listing) => (typeof l.seller === 'string' ? l.seller : l.seller.name);

  return (
    <main className={wide ? 'dark grid w-full grid-cols-[190px_minmax(0,1fr)] items-start gap-4 bg-[#0b0b0e] p-4 text-slate-100' : 'mx-auto w-full max-w-6xl px-4 py-8'}>
      {wide && (
        <nav aria-label={t('Admin dashboard')} className="sticky top-20 rounded-2xl border border-[#F3C98B]/25 bg-[#121216] p-2">
          {[
            { to: '/admin', label: 'Overview', on: !urlTab, n: undefined as number | undefined },
            ...TABS.map((tb) => ({ to: `/admin?tab=${tb.id}`, label: tb.label, on: urlTab === tb.id, n: stats[tb.id] as number | undefined })),
            { to: '/admin/receipts', label: 'Payment receipts to check', on: false, n: undefined },
            { to: '/admin/disputes', label: 'Open disputes', on: false, n: undefined },
            { to: '/admin/refunds', label: 'Refunds to send', on: false, n: undefined },
            { to: '/admin/audit', label: 'Audit log', on: false, n: undefined },
          ].map((x) => (
            <Link key={x.to} to={x.to} aria-current={x.on ? 'page' : undefined} className={`mb-1 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold ${x.on ? 'bg-[#F3C98B] text-[#121216]' : 'text-slate-300 hover:bg-white/5'}`}>
              <span className="min-w-0 leading-tight">{t(x.label)}</span>
              {x.n !== undefined && <span className="text-xs tabular-nums opacity-70">{x.n}</span>}
            </Link>
          ))}
        </nav>
      )}
      <div className="min-w-0">
      <AdminGreeting />
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('Admin dashboard')}</h1>
      <p className="text-sm text-slate-600">{t('Review new listings, manage inventory and move escrow orders forward.')}</p>

      {!wide && !urlTab && <AdminCommandCenter />}

      {!wide && <div className="mt-4 flex flex-wrap gap-2">
        {TABS.filter((tb) => tb.id !== 'orders' && tb.id !== 'identity').map((tb) => {
          const on = tab === tb.id;
          const dot = ({ pending: '#C28A12', active: '#10B981', escrow: '#4F8DFF', sold: '#8B5CF6', rejected: '#EF4444' } as Record<string, string>)[tb.id] ?? '#4F8DFF';
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              aria-pressed={on}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${on ? 'border-[var(--blue)] bg-[var(--blue-soft)]' : 'border-slate-200 bg-white'}`}
            >
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: dot }} />
              {t(tb.label)}
              <span className="font-extrabold tabular-nums">{stats[tb.id] ?? 0}</span>
            </button>
          );
        })}
      </div>}

      {(!wide || overview) && <AdminAnalytics />}
      {overview && <AdminCommandCenter />}

      {!overview && <>

      {!wide && <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto border-b border-slate-200 pb-3" role="tablist">
        {TABS.map((tb) => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm font-bold ${tab === tb.id ? 'border-[var(--blue)] bg-[var(--blue)] !text-white dark:!text-[#050505]' : 'border-transparent hover:border-[var(--blue)]'}`}
          >
            {t(tb.label)}
          </button>
        ))}
      </div>}

      {tab !== 'orders' && tab !== 'identity' && (
        <div className="mt-4">
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search handle, title or description')} aria-label={t('Search listings')} className={inputCls} />
            <select value={platform} onChange={(e) => { setPlatform(e.target.value); setPage(1); }} aria-label={t('Platform')} className={inputCls}>
              <option value="">{t('All platforms')}</option>
              {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_META[p].label}</option>)}
            </select>
            <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label={t('Sort')} className={inputCls}>
              <option value="newest">{t('Newest')}</option>
              <option value="priceAsc">{t('Price: low to high')}</option>
              <option value="priceDesc">{t('Price: high to low')}</option>
              <option value="subscribers">{t('Most followers')}</option>
            </select>
          </div>
          {!loading && <p className="mt-2 text-xs font-semibold text-slate-500">{total} {t('results')}</p>}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {loading && <p className="mt-6 text-sm text-slate-500">{t('Loading...')}</p>}

      {!loading && tab !== 'orders' && tab !== 'identity' && listings.length === 0 && <p className="mt-10 text-center text-slate-500">{t('Nothing here.')}</p>}
      {!loading && tab === 'orders' && orders.length === 0 && <p className="mt-10 text-center text-slate-500">{t('No escrow orders yet.')}</p>}

      {tab === 'identity' && <KycReviewPanel />}

      {tab !== 'orders' && tab !== 'identity' && (
        <ul className="mt-4 space-y-3">
          {listings.map((l) => {
            const busy = busyId === l._id;
            const meta = PLATFORM_META[l.platform];
            return (
              <li key={l._id} className="rounded-2xl border border-slate-300 bg-white p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${meta.badge}`}>{meta.label}</span>
                      <h3 className="truncate text-base font-extrabold">{l.title}</h3>
                      {l.verified && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">{t('Verified')}</span>}
                      {l.featured && <span className="rounded-full bg-[rgb(232_185_60/0.25)] px-2 py-0.5 text-xs font-bold text-[#8a6410] dark:text-[#E8B93C]">{'★ '}{t('Featured')}</span>}
                    </div>
                    <p className="text-sm text-blue-700">{displayHandle(l.platform, l.handle)} · {sellerName(l)} · {formatDate(l.createdAt)}</p>
                    {l.website ? (
                      <>
                        <p className="mt-1 text-sm text-slate-700">
                          <span className="font-semibold">{formatCompact(l.website.monthlyVisits)}</span> visits/mo ·{' '}
                          <span className="font-semibold">{formatCompact(l.website.monthlyRevenueETB)} ETB</span> revenue/mo ·{' '}
                          {SITE_TYPE_LABEL[l.website.siteType]} · domain {l.website.domainAgeMonths} mo
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          Stack: {l.website.techStack.join(', ')}
                          {l.website.hostingProvider && ` · Hosting: ${l.website.hostingProvider}`}
                          {l.website.domainRegistrar && ` · Registrar: ${l.website.domainRegistrar}`}
                        </p>
                        {l.website.hostingNotes && <p className="mt-1 text-xs text-slate-600">Handover notes: {l.website.hostingNotes}</p>}
                      </>
                    ) : (
                      <p className="mt-1 text-sm text-slate-700">
                        <span className="font-semibold">{formatCompact(l.subscribers)}</span> {meta.audienceLabel.toLowerCase()} ·{' '}
                        <span className="font-semibold">{formatCompact(l.avgViews)}</span> avg views ·{' '}
                        <span className="font-semibold">{l.engagementRate.toFixed(1)}%</span> engagement · <span className="capitalize">{l.category}</span>
                        {l.monetized && ' · monetized'}
                      </p>
                    )}
                    {l.proofCode && (l.status === 'pending' || l.status === 'active') && (
                      <p className="mt-1 text-xs font-semibold text-slate-700">
                        Ownership code: <span className="select-all rounded bg-slate-100 px-1.5 py-0.5 font-mono font-extrabold">{l.proofCode}</span>{' '}
                        {l.proofClaimedAt ? <span className="text-emerald-700">· seller says it is in place — check the {l.platform === 'website' ? 'site' : 'bio'}, then "Approve & verify"</span> : <span className="text-amber-700">· seller has not confirmed yet</span>}
                      </p>
                    )}
                    {l.hasScreenshot && <ShotButton id={l._id} />}
                    <p className="mt-1 text-xs text-slate-600">Transfer: {l.transferMethods.map((m) => TRANSFER_META[m].label).join(', ')}</p>
                    {l.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{l.description}</p>}
                    {l.status === 'rejected' && l.rejectionReason && <p className="mt-1 text-sm font-medium text-red-700">Reason: {l.rejectionReason}</p>}
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
                    <p className="text-lg font-extrabold tabular-nums">{formatETB(l.priceETB)}</p>
                    <div className="flex flex-wrap gap-2">
                      {l.status === 'pending' && (
                        <>
                          <button disabled={busy} onClick={() => setStatus(l, 'active')} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                            {t('Approve')}
                          </button>
                          <button disabled={busy} onClick={() => setStatus(l, 'active', { verified: true })} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>
                            {t('Approve & verify')}
                          </button>
                          <button disabled={busy} onClick={() => { setRejecting(l._id); setReason(''); }} className={`${btn} border border-red-600 text-red-700 hover:bg-red-50`}>
                            {t('Reject')}
                          </button>
                        </>
                      )}
                      {l.status === 'active' && (
                        <>
                          <button disabled={busy} onClick={() => setStatus(l, 'active', { verified: !l.verified })} className={`${btn} border border-slate-900 hover:bg-slate-900 hover:text-white`}>
                            {l.verified ? t('Remove badge') : t('Mark verified')}
                          </button>
                          <button disabled={busy} onClick={() => run(l._id, () => api(`/listings/${l._id}/featured`, { method: 'PATCH', body: { featured: !l.featured } }))} className={`${btn} border border-[var(--blue)] text-[var(--blue-text)] hover:bg-[var(--blue-soft)]`}>
                            {l.featured ? t('Remove from featured') : t('Feature')}
                          </button>
                          <button disabled={busy} onClick={() => setStatus(l, 'pending')} className={`${btn} border border-slate-300 hover:bg-slate-100`}>
                            {t('Unpublish')}
                          </button>
                          <button disabled={busy} onClick={() => setStatus(l, 'sold')} className={`${btn} border border-slate-300 hover:bg-slate-100`}>
                            {t('Mark sold')}
                          </button>
                        </>
                      )}
                      {l.status === 'rejected' && (
                        <button disabled={busy} onClick={() => setStatus(l, 'pending')} className={`${btn} border border-slate-900 hover:bg-slate-900 hover:text-white`}>
                          {t('Re-open for review')}
                        </button>
                      )}
                      {l.status === 'escrow' && <span className="text-xs font-semibold text-slate-500">{t('Locked by an open escrow order')}</span>}
                      {(l.status === 'pending' || l.status === 'active' || l.status === 'rejected') && (
                        <button disabled={busy} onClick={() => startEdit(l)} className={`${btn} border border-slate-300 hover:bg-slate-100`}>
                          {t('Edit')}
                        </button>
                      )}
                      {l.status !== 'escrow' && (
                        <button disabled={busy} onClick={() => remove(l)} className={`${btn} text-red-700 hover:bg-red-50`}>
                          {t('Delete')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {editing === l._id && (
                  <form className="mt-3 grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); saveEdit(l); }}>
                    <label className="text-xs font-bold sm:col-span-2">
                      {t('Title')}
                      <input required minLength={3} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={`${inputCls} mt-1 font-normal`} />
                    </label>
                    <label className="text-xs font-bold sm:col-span-2">
                      {t('Description')}
                      <textarea rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[var(--blue)]" />
                    </label>
                    <label className="text-xs font-bold">
                      {t('Category')}
                      <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={`${inputCls} mt-1 font-normal`}>
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-bold">
                      {t('Seller receives (ETB)')}
                      <input inputMode="numeric" pattern="[0-9]*" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })} placeholder={t('Leave empty to keep the price')} className={`${inputCls} mt-1 font-normal`} />
                    </label>
                    {l.platform !== 'website' && (
                      <>
                        <label className="text-xs font-bold">
                          {t('Followers / subscribers')}
                          <input inputMode="numeric" pattern="[0-9]*" value={form.subs} onChange={(e) => setForm({ ...form, subs: e.target.value.replace(/\D/g, '') })} className={`${inputCls} mt-1 font-normal`} />
                        </label>
                        <label className="text-xs font-bold">
                          {t('Total likes')}
                          <input inputMode="numeric" pattern="[0-9]*" value={form.likes} onChange={(e) => setForm({ ...form, likes: e.target.value.replace(/\D/g, '') })} className={`${inputCls} mt-1 font-normal`} />
                        </label>
                      </>
                    )}
                    <div className="flex gap-2 sm:col-span-2">
                      <button type="submit" disabled={busy} className={`${btn} bg-blue-600 py-2 text-white hover:bg-blue-700`}>{t('Save changes')}</button>
                      <button type="button" onClick={() => setEditing(null)} className={`${btn} py-2 hover:bg-slate-100`}>{t('Cancel')}</button>
                    </div>
                  </form>
                )}

                {rejecting === l._id && (
                  <form
                    className="mt-3 flex flex-col gap-2 sm:flex-row"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await setStatus(l, 'rejected', { rejectionReason: reason || undefined });
                      setRejecting(null);
                    }}
                  >
                    <input
                      autoFocus
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={300}
                      placeholder={t('Reason shown to the seller (optional)')}
                      aria-label="Rejection reason"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-red-600"
                    />
                    <button type="submit" className={`${btn} bg-red-600 py-2 text-white hover:bg-red-700`}>
                      {t('Confirm reject')}
                    </button>
                    <button type="button" onClick={() => setRejecting(null)} className={`${btn} py-2 hover:bg-slate-100`}>
                      {t('Cancel')}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {tab === 'orders' && (
        <>
          <p className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-slate-700">
            {t('Payments are confirmed automatically by the Chapa webhook. There is no "mark as paid" button on purpose. You only step in for disputes and refunds.')}
          </p>
          <div className="mt-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <input type="search" value={osearch} onChange={(e) => setOsearch(e.target.value)} placeholder={t('Search reference, listing, buyer or seller')} aria-label={t('Search orders')} className={inputCls} />
              <select value={osort} onChange={(e) => { setOsort(e.target.value); setPage(1); }} aria-label={t('Sort')} className={inputCls}>
                <option value="newest">{t('Newest')}</option>
                <option value="oldest">{t('Oldest')}</option>
                <option value="priceDesc">{t('Price: high to low')}</option>
              </select>
            </div>
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t('Status')}>
              {[{ id: '', label: 'All', n: Object.values(ocounts).reduce((a, b) => a + b, 0) }, ...ORDER_FILTERS.map((s) => ({ id: s as string, label: ORDER_STATUS_META[s].label, n: ocounts[s] ?? 0 }))].map((c) => (
                <button
                  key={c.id || 'all'}
                  type="button"
                  aria-pressed={ostatus === c.id}
                  onClick={() => { setOstatus(c.id); setPage(1); }}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${ostatus === c.id ? 'border-[var(--blue)] bg-[var(--blue)] text-white dark:text-[#050505]' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}
                >
                  {t(c.label)} <span className="tabular-nums opacity-70">{c.n}</span>
                </button>
              ))}
            </div>
            {!loading && <p className="mt-2 text-xs font-semibold text-slate-500">{total} {t('results')}</p>}
          </div>
          <ul className="mt-4 space-y-3">
            {orders.map((o) => {
              const busy = busyId === o._id;
              const meta = ORDER_STATUS_META[o.status];
              return (
                <li key={o._id} className="rounded-2xl border border-slate-300 bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 text-sm">
                      <p className="font-extrabold">
                        {o.listing?.title ?? 'Deleted listing'} <span className="font-medium text-slate-500">@{o.listing?.handle}</span>
                      </p>
                      <p className="text-slate-600">
                        Buyer {o.buyer?.name} {o.buyer?.phone && `(${o.buyer.phone})`} · Seller {o.seller?.name}
                      </p>
                      <p className="text-slate-600">
                        Paid {formatETB(orderTotal(o))}
                        {o.fundsHeldAt && (
                          <>
                            {' '}
                            = commission {formatETB(o.commissionETB)} ({pct(o.commissionRate)}){(o.buyerFeeETB ?? 0) > 0 && <> + buyer fee {formatETB(o.buyerFeeETB ?? 0)}</>} + seller escrow {formatETB(o.sellerEscrowETB)}
                          </>
                        )}
                      </p>
                      <p className="break-all font-mono text-xs text-slate-500">{o.txRef}</p>
                      {o.status === 'REFUNDED' && o.refund && ['manual', 'reversed'].includes(o.refund.status) && (
                        <p className="font-bold text-red-700">Refund NOT paid automatically: return the money by hand. {o.refund.note}</p>
                      )}
                      {o.inspectionEndsAt && o.status === 'TRANSFERRED' && <p className="text-slate-600">Safety check at: {formatDate(o.inspectionEndsAt)}</p>}
                      {o.status === 'TRANSFERRED' && o.adminReviewAt && <p className="rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">Needs your decision: {o.adminReviewReason ?? 'not released automatically'}</p>}
                      {o.handoverNote && <p className="text-sm text-slate-700"><span className="font-bold">Handover note: </span>{o.handoverNote}</p>}
                      <p className="text-xs text-slate-500">
                        Opened {formatDate(o.createdAt)}
                        {o.paymentMethod && ` · ${o.paymentMethod}`}
                        {o.autoReleased && ' · auto-released'}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.tone}`}>{t(meta.label)}</span>
                      <div className="flex flex-wrap gap-2">
                        {(o.status === 'TRANSFERRED' || o.status === 'DISPUTED') && (
                          <button
                            disabled={busy}
                            onClick={() => window.confirm('Release the seller share now?') && orderAction(o, 'confirmReceipt')}
                            className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}
                          >
                            {t('Release to seller')}
                          </button>
                        )}
                        {['FUNDS_HELD_IN_ESCROW', 'TRANSFERRED', 'DISPUTED', 'REFUND_REQUIRED'].includes(o.status) && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              window.confirm('Mark this order as refunded and relist the account? Send the actual refund from the Chapa dashboard.') && orderAction(o, 'refund')
                            }
                            className={`${btn} border border-red-600 text-red-700 hover:bg-red-50`}
                          >
                            {o.status === 'REFUND_REQUIRED' ? t('Mark refunded') : t('Refund buyer')}
                          </button>
                        )}
                        {o.status === 'PENDING_PAYMENT' && (
                          <button disabled={busy} onClick={() => orderAction(o, 'cancel')} className={`${btn} border border-slate-300 hover:bg-slate-100`}>
                            {t('Cancel unpaid')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {tab !== 'identity' && pages > 1 && (
        <nav className="mt-4 flex items-center justify-between gap-3" aria-label={t('Pages')}>
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className={`${btn} border border-slate-300 py-2 hover:bg-slate-100`}>{'← '}{t('Previous')}</button>
          <span className="text-sm font-bold tabular-nums">{t('Page')} {page} / {pages}</span>
          <button type="button" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} className={`${btn} border border-slate-300 py-2 hover:bg-slate-100`}>{t('Next')}{' →'}</button>
        </nav>
      )}
      </>}
      </div>
    </main>
  );
}
