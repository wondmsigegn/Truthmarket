import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, qs } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';

/* tm-users: admin user management. Every number comes from real accounts; every suspend/activate is written to the audit log. */

interface UserRow {
  id: string; name: string; email: string; phone: string; role: 'user' | 'admin'; kycStatus: string; verified: boolean;
  suspended: boolean; suspendedAt: string | null; suspendedReason: string | null; completedSales: number; listings: number; orders: number; createdAt: string;
}
interface UserPage { items: UserRow[]; total: number; page: number; pages: number; summary: { total: number; suspended: number; verified: number } }

const PAGE_SIZE = 10;
const inputCls = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--blue)]';
const btn = 'rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50';
const STATUS_TABS: { id: 'all' | 'active' | 'suspended'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'suspended', label: 'Suspended' },
];
const KYC_LABEL: Record<string, string> = {
  verified: 'ID verified', pending_review: 'ID in review', otp_pending: 'ID in progress', rejected: 'ID rejected', flagged: 'Flagged', none: 'No ID',
};

function Tile({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
      <span className="flex items-start gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <span aria-hidden="true" className="mt-0.5 h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} />
        <span className="min-w-0 leading-tight">{label}</span>
      </span>
      <span className="mt-1.5 block text-2xl font-extrabold tabular-nums">{value}</span>
    </div>
  );
}

export default function AdminUsersPage() {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<UserPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [suspending, setSuspending] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const seq = useRef(0);

  useEffect(() => {
    const h = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(h);
  }, [search]);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const r = await api<UserPage>(`/admin/users${qs({ limit: PAGE_SIZE, page, sort, status, search: query || undefined })}`);
      if (mine !== seq.current) return;
      setData(r);
      setError('');
    } catch (e) {
      if (mine === seq.current) setError(errorMessage(e));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [page, sort, status, query]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (data && !loading && page > data.pages) setPage(data.pages);
  }, [data, loading, page]);

  async function act(id: string, path: 'suspend' | 'activate', body: Record<string, unknown> = {}) {
    setBusyId(id);
    setError('');
    try {
      await api(`/admin/users/${id}/${path}`, { method: 'POST', body });
      setSuspending(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const activate = (u: UserRow) => {
    if (!window.confirm(`Let ${u.name} log in again?`)) return;
    void act(u.id, 'activate');
  };

  const items = data?.items ?? [];
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t('User management')}</h1>
      <p className="text-sm text-slate-600">{t('Find accounts, check their status and suspend or re-activate them. Every action is logged.')}</p>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label={t('Total users')} value={data?.summary.total ?? 0} dot="#4F8DFF" />
        <Tile label={t('ID verified')} value={data?.summary.verified ?? 0} dot="#059669" />
        <Tile label={t('Suspended')} value={data?.summary.suspended ?? 0} dot="#EF4444" />
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search name, email or phone')} aria-label={t('Search users')} className={inputCls} />
        <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label={t('Sort')} className={inputCls}>
          <option value="newest">{t('Newest')}</option>
          <option value="oldest">{t('Oldest')}</option>
          <option value="name">{t('Name A-Z')}</option>
        </select>
      </div>

      <div className="mt-3 flex gap-1 rounded-full border border-slate-200 bg-white p-1" role="group" aria-label={t('Status')}>
        {STATUS_TABS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={status === s.id}
            onClick={() => { setStatus(s.id); setPage(1); }}
            className={`min-h-9 flex-1 rounded-full px-2 text-xs font-extrabold transition ${status === s.id ? 'bg-[var(--blue)] text-white dark:text-[#050505]' : 'text-slate-600'}`}
          >
            {t(s.label)}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      {data && !loading && <p className="mt-3 text-xs font-semibold text-slate-500">{data.total} {t('results')}</p>}
      {loading && !data && <p className="mt-6 text-sm text-slate-500">{t('Loading...')}</p>}
      {data && !loading && items.length === 0 && <p className="mt-10 text-center text-slate-500">{t('Nothing here.')}</p>}

      <ul className={`mt-3 space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {items.map((u) => {
          const busy = busyId === u.id;
          const initials = u.name.trim().split(/\s+/).map((w) => w[0] ?? '').slice(0, 2).join('').toUpperCase() || '?';
          return (
            <li key={u.id} className="rounded-2xl border border-slate-300 bg-white p-4">
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#F7D46A,#D49A1B)] text-sm font-extrabold text-[#1A1405]">{initials}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-extrabold">{u.name}</h3>
                    {u.role === 'admin' && <span className="rounded-full bg-[rgb(232_185_60/0.25)] px-2 py-0.5 text-xs font-bold text-[#8a6410] dark:text-[#E8B93C]">{t('Admin')}</span>}
                    {u.suspended && <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-bold text-red-700 dark:text-red-300">{t('Suspended')}</span>}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${u.kycStatus === 'verified' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : u.kycStatus === 'flagged' || u.kycStatus === 'rejected' ? 'bg-red-500/15 text-red-700 dark:text-red-300' : 'bg-slate-500/15 text-slate-600'}`}>{t(KYC_LABEL[u.kycStatus] ?? 'No ID')}</span>
                  </div>
                  <p className="break-all text-sm text-slate-600">{u.email} · {u.phone}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {t('Joined')} {formatDate(u.createdAt)} · {u.listings} {t('listings')} · {u.orders} {t('orders')} · {u.completedSales} {t('sales')}
                  </p>
                  {u.suspended && (
                    <p className="mt-1 text-xs font-semibold text-red-700 dark:text-red-300">
                      {t('Suspended')}{u.suspendedAt ? ` ${formatDate(u.suspendedAt)}` : ''}{u.suspendedReason ? `: ${u.suspendedReason}` : ''}
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  {u.role === 'admin' ? (
                    <span className="text-xs font-semibold text-slate-500">{t('Admin account')}</span>
                  ) : u.suspended ? (
                    <button type="button" disabled={busy} onClick={() => activate(u)} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>{t('Activate')}</button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => { setSuspending(u.id); setReason(''); }} className={`${btn} border border-red-600 text-red-700 hover:bg-red-50`}>{t('Suspend')}</button>
                  )}
                </div>
              </div>

              {suspending === u.id && (
                <form
                  className="mt-3 rounded-xl border border-red-200 p-3"
                  onSubmit={(e) => { e.preventDefault(); void act(u.id, 'suspend', { reason: reason.trim() || undefined }); }}
                >
                  <p className="text-xs text-slate-600">{t('They are signed out at once and cannot log in. Their live listings are taken off sale. Open escrow orders are not changed.')}</p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder={t('Reason (optional)')} aria-label={t('Reason (optional)')} className={`${inputCls} flex-1`} />
                    <button type="submit" disabled={busy} className={`${btn} bg-red-600 py-2 text-white hover:bg-red-700`}>{t('Confirm suspend')}</button>
                    <button type="button" onClick={() => setSuspending(null)} className={`${btn} py-2 hover:bg-slate-100`}>{t('Cancel')}</button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      {data && data.pages > 1 && (
        <nav className="mt-4 flex items-center justify-between gap-3" aria-label={t('Pages')}>
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className={`${btn} border border-slate-300 py-2 hover:bg-slate-100`}>{'← '}{t('Previous')}</button>
          <span className="text-sm font-bold tabular-nums">{t('Page')} {page} / {data.pages}</span>
          <button type="button" disabled={page >= data.pages || loading} onClick={() => setPage(page + 1)} className={`${btn} border border-slate-300 py-2 hover:bg-slate-100`}>{t('Next')}{' →'}</button>
        </nav>
      )}
    </main>
  );
}
