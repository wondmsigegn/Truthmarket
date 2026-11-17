import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatDate } from '../lib/format';
import { useFavorites } from '../lib/favorites';
import type { Listing, ListingPage } from '../types';
import EscrowCheckoutModal from './EscrowCheckoutModal';
import ListingCard from './ListingCard';

interface Profile { seller: { name: string; verified: boolean; completedSales: number; memberSince: string | null }; average: number | null; count: number; reviews: { rating: number; comment: string; at: string | null; by: string }[] }

/** Public seller page: trust numbers, every review, and the seller's listings that are on sale now. */
export default function SellerProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const { ids: saved, toggle } = useFavorites();
  const navigate = useNavigate();
  const location = useLocation();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [items, setItems] = useState<Listing[]>([]);
  const [error, setError] = useState('');
  const [buying, setBuying] = useState<Listing | null>(null);

  useEffect(() => {
    let live = true;
    setError('');
    api<Profile>(`/reviews/seller/${id}`).then((r) => live && setProfile(r)).catch((e) => live && setError(errorMessage(e)));
    api<ListingPage>(`/listings?seller=${id}&limit=50`).then((r) => live && setItems(r.items)).catch(() => undefined);
    return () => { live = false; };
  }, [id]);

  if (error) return <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center"><p role="alert" className="font-semibold text-red-700">{error}</p><Link to="/" className="mt-4 inline-block font-bold text-blue-700 hover:underline">{t('Back to the marketplace')}</Link></main>;
  if (!profile) return <main className="mx-auto w-full max-w-3xl px-4 py-10"><div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-hidden="true" /></main>;

  const login = () => navigate('/login', { state: { from: location.pathname } });
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6">
      <Link to="/" className="text-sm font-bold text-blue-700 hover:underline">← {t('Back to the marketplace')}</Link>
      <header className="mt-3 rounded-2xl border-[1.5px] border-slate-900 bg-white p-5">
        <h1 className="text-2xl font-extrabold tracking-tight">{profile.seller.name} {profile.seller.verified && <span className="ml-1 text-base font-bold text-emerald-700">✓ {t('ID verified')}</span>}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {profile.seller.completedSales} {t('sales')}
          {profile.seller.memberSince && ` · ${t('since')} ${formatDate(profile.seller.memberSince)}`}
          {profile.average != null && <span className="ml-2 font-bold text-amber-600">★ {profile.average.toFixed(1)} ({profile.count})</span>}
        </p>
      </header>

      <h2 className="mt-6 text-lg font-extrabold">{t('Listings on sale')}</h2>
      {items.length === 0 ? <p className="mt-2 text-sm text-slate-500">{t('Nothing here.')}</p> : (
        <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((l) => (
            <ListingCard key={l._id} listing={l} isOwn={!!user && user.id === id} onBuy={(x) => (user ? setBuying(x) : login())} saved={saved.has(l._id)} onToggleSave={(x) => (user ? void toggle(x._id) : login())} />
          ))}
        </div>
      )}

      <h2 className="mt-8 text-lg font-extrabold">{t('Reviews')}</h2>
      {profile.reviews.length === 0 ? <p className="mt-2 text-sm text-slate-500">{t('No reviews yet.')}</p> : (
        <ul className="mt-3 space-y-2">
          {profile.reviews.map((r, i) => (
            <li key={i} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <span className="font-bold text-amber-600">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span> <span className="text-xs text-slate-500">{r.by}{r.at ? ` · ${formatDate(r.at)}` : ''}</span>
              {r.comment && <p className="mt-1 text-slate-700">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      {buying && <EscrowCheckoutModal listing={buying} onClose={() => setBuying(null)} />}
    </main>
  );
}
