import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { shareLink, telegramShare } from '../lib/shareLink'; // tm-share
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatAge, formatCompact, formatDate, formatETB, formatMoney } from '../lib/format';
import UsdHint from './UsdHint'; // tm-usd
import { useFavorites } from '../lib/favorites';
import { PLATFORM_THEME } from '../lib/platformTheme';
import { PLATFORM_META, SITE_TYPE_LABEL, TRANSFER_META, displayHandle, type Listing } from '../types';
import EscrowCheckoutModal from './EscrowCheckoutModal';
import OwnerPriceEdit from './OwnerPriceEdit';
import ListingGallery from './ListingGallery';
import PlatformIcon from './PlatformIcon';
import ReportModal from './ReportModal';

interface SellerInfo { seller: { name: string; verified: boolean; completedSales: number; memberSince: string | null }; average: number | null; count: number; reviews: { rating: number; comment: string; at: string | null; by: string }[] }

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <dt className="text-[11px] font-semibold text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-lg font-extrabold tabular-nums">{value}</dd>
    </div>
  );
}

/** One listing in full: all numbers, the whole description, the seller's record and reviews, and the buy / save / report / share actions. */
export default function ListingDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const { ids: saved, toggle } = useFavorites();
  const navigate = useNavigate();
  const location = useLocation();
  const [listing, setListing] = useState<Listing | null>(null);
  const [info, setInfo] = useState<SellerInfo | null>(null);
  const [error, setError] = useState('');
  const [buying, setBuying] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    setListing(null);
    setError('');
    api<{ listing: Listing }>(`/listings/${id}`)
      .then((r) => {
        if (!live) return;
        setListing(r.listing);
        const sid = typeof r.listing.seller === 'string' ? r.listing.seller : r.listing.seller._id;
        api<SellerInfo>(`/reviews/seller/${sid}`).then((x) => live && setInfo(x)).catch(() => undefined);
      })
      .catch((e) => live && setError(errorMessage(e)));
    return () => { live = false; };
  }, [id]);

  useEffect(() => {
    if (!listing) return;
    const prev = document.title;
    document.title = `${listing.title} | Truth Market`;
    return () => { document.title = prev; };
  }, [listing]);

  if (error) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <p role="alert" className="font-semibold text-red-700">{error}</p>
        <Link to="/" className="mt-4 inline-block font-bold text-blue-700 hover:underline">{t('Back to the marketplace')}</Link>
      </main>
    );
  }
  if (!listing) return <main className="mx-auto w-full max-w-3xl px-4 py-10"><div className="h-72 animate-pulse rounded-2xl bg-slate-100" aria-hidden="true" /></main>;

  const meta = PLATFORM_META[listing.platform];
  const theme = PLATFORM_THEME[listing.platform];
  const site = listing.website;
  const sellerObj = typeof listing.seller === 'string' ? null : listing.seller;
  const sellerId = sellerObj?._id ?? String(listing.seller);
  const isOwn = !!user && user.id === sellerId;
  const canBuy = !isOwn && listing.status === 'active';
  const needLogin = () => navigate('/login', { state: { from: location.pathname } });
  const href = theme.link(listing.handle, site?.url);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: listing!.title, url: shareLink(listing!._id, url) }); // tm-share
      else { await navigator.clipboard.writeText(shareLink(listing!._id, url)); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* the person closed the share sheet */ }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6">
      <Link to="/" className="text-sm font-bold text-blue-700 hover:underline">← {t('Back to the marketplace')}</Link>

      <div className="mt-3 overflow-hidden rounded-2xl border-[1.5px] border-slate-900 bg-white">
        <div style={{ background: theme.strip }} className="flex items-center gap-2 px-4 py-2 text-sm font-extrabold text-white">
          <PlatformIcon platform={listing.platform} mono className="h-4 w-4" />
          {listing.platform === 'website' ? t('Websites & Apps') : meta.label}
        </div>
        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{listing.title}</h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-base font-bold text-blue-700">
                {displayHandle(listing.platform, listing.handle)}
                {listing.verified && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">✓ {t('Verified')}</span>}
                {href && <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-sm font-semibold hover:underline">{t('Open on {platform}', { platform: listing.platform === 'website' ? t('Websites & Apps') : meta.label })} ↗</a>}
              </p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-extrabold tabular-nums">{formatETB(listing.priceETB)}</p><UsdHint etb={listing.priceETB} />
              {isOwn && <p className="text-xs font-semibold text-slate-500">{t('You receive')}</p>}
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {site ? (
              <>
                <Fact label={t('Visits / month')} value={formatCompact(site.monthlyVisits)} />
                <Fact label={t('Monthly pageviews')} value={formatCompact(site.monthlyPageviews)} />
                <Fact label={t('Revenue / month')} value={site.monthlyRevenueETB > 0 ? `${formatCompact(site.monthlyRevenueETB)} ETB` : t('None')} />
                <Fact label={t('Domain age')} value={formatAge(site.domainAgeMonths)} />
              </>
            ) : (
              <>
                <Fact label={t(meta.audienceLabel)} value={formatCompact(listing.subscribers)} />
                {/* tm-allplat */}
{listing.avgViews === 0 ? (
                  (listing.totalLikes ?? 0) > 0 && <Fact label={t('Total likes')} value={formatCompact(listing.totalLikes ?? 0)} />
                ) : (
                  <>
                    {listing.platform !== 'tiktok' && (<Fact label={t(meta.viewsLabel)} value={formatCompact(listing.avgViews)} />)}
                    {listing.platform !== 'tiktok' && listing.platform !== 'youtube' && (<Fact label={t('Engagement')} value={`${listing.engagementRate.toFixed(1)}%`} />)}
                  </>
                )}
                {listing.platform !== 'tiktok' && listing.platform !== 'youtube' && (<Fact label={t('Age')} value={formatAge(listing.ageMonths)} />)}
                {listing.platform === 'instagram' && (listing.avgLikes ?? 0) > 0 && <Fact label={t('Avg likes (stated by seller)')} value={formatCompact(listing.avgLikes ?? 0)} />}
                {listing.platform === 'tiktok' && listing.avgViews > 0 && (listing.totalLikes ?? 0) > 0 && <Fact label={t('Total likes')} value={formatCompact(listing.totalLikes ?? 0)} />}
              </>
            )}
          </dl>
          {site && (
            <p className="mt-3 text-sm text-slate-700">
              {SITE_TYPE_LABEL[site.siteType]} · {site.techStack.join(', ')}
              {site.hostingProvider && ` · Hosting: ${site.hostingProvider}`}
              {site.domainRegistrar && ` · Registrar: ${site.domainRegistrar}`}
              {site.revenueCurrency === 'USD' && site.monthlyRevenue > 0 && ` · ${formatMoney(site.monthlyRevenue, 'USD')} ${t('entered')}`}
            </p>
          )}

          <ListingGallery listingId={listing._id} count={listing.galleryCount ?? 0} canEdit={(isOwn || user?.role === 'admin') && (listing.status === 'pending' || listing.status === 'active')} onChange={(n) => setListing({ ...listing, galleryCount: n })} />
          <h2 className="mt-6 text-lg font-extrabold">{t('About this listing')}</h2>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{listing.description || t('The seller did not add a description.')}</p>
          {site?.hostingNotes && <p className="mt-2 text-sm text-slate-700"><strong>{t('Handover notes')}:</strong> {site.hostingNotes}</p>}

          <h2 className="mt-6 text-lg font-extrabold">{t('Transfer methods')}</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {listing.transferMethods.map((m) => (
              <li key={m}><strong>{TRANSFER_META[m].label}.</strong> <span className="text-slate-600">{TRANSFER_META[m].hint}</span></li>
            ))}
          </ul>

          {isOwn && (listing.status === 'pending' || listing.status === 'active') && <OwnerPriceEdit listingId={listing._id} current={listing.priceETB} onSaved={(net) => setListing({ ...listing, priceETB: net })} />}
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canBuy}
              onClick={() => (user ? setBuying(true) : needLogin())}
              style={canBuy ? { background: theme.action } : undefined}
              className="rounded-xl px-6 py-3 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isOwn ? t('Your listing') : listing.status === 'active' ? t('Buy with escrow') : listing.status === 'escrow' ? t('In sale') : t('Unavailable')}
            </button>
            {!isOwn && (
              <button type="button" onClick={() => (user ? void toggle(listing._id) : needLogin())} aria-pressed={saved.has(listing._id)} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold hover:bg-slate-50">
                {saved.has(listing._id) ? `♥ ${t('Saved')}` : `♡ ${t('Save listing')}`}
              </button>
            )}
            <button type="button" onClick={share} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold hover:bg-slate-50">{copied ? t('Link copied') : t('Share')}</button>
            <a href={telegramShare(shareLink(listing._id, window.location.href), listing.title)} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold hover:bg-slate-50">{t('Share on Telegram')}</a> {/* tm-share */}
            {!isOwn && <Link to={`/support?listing=${listing._id}`} className="px-2 py-3 text-xs font-semibold text-slate-500 hover:text-[var(--blue-text)] hover:underline">{t('Ask support about this listing')}</Link>}
            {!isOwn && <button type="button" onClick={() => (user ? setReporting(true) : needLogin())} className="px-2 py-3 text-xs font-semibold text-slate-500 hover:text-red-700 hover:underline">{t('Report this listing')}</button>}
          </div>
          <p className="mt-3 text-xs text-slate-500">{t('Your payment is held in escrow and released to the seller only after you confirm.')}</p>
        </div>
      </div>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6" aria-labelledby="seller-h">
        <h2 id="seller-h" className="text-lg font-extrabold">{t('About the seller')}</h2>
        <p className="mt-1 text-sm">
          <Link to={`/seller/${sellerId}`} className="font-bold text-blue-700 hover:underline">{sellerObj?.name ?? info?.seller.name}</Link>
          {info?.seller.verified && <span className="ml-2 text-xs font-bold text-emerald-700">✓ {t('ID verified')}</span>}
        </p>
        {info && (
          <p className="mt-1 text-sm text-slate-600">
            {info.seller.completedSales} {t('sales')}
            {info.seller.memberSince && ` · ${t('since')} ${formatDate(info.seller.memberSince)}`}
            {info.average != null && <span className="ml-2 font-bold text-amber-600">★ {info.average.toFixed(1)} ({info.count})</span>}
          </p>
        )}
        {info && info.reviews.length > 0 && (
          <ul className="mt-3 space-y-2">
            {info.reviews.slice(0, 3).map((r, i) => (
              <li key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <span className="font-bold text-amber-600">{'★'.repeat(r.rating)}</span> <span className="text-xs text-slate-500">{r.by}</span>
                {r.comment && <p className="text-slate-700">{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
        <Link to={`/seller/${sellerId}`} className="mt-3 inline-block text-sm font-bold text-blue-700 hover:underline">{t('See all listings and reviews')}</Link>
      </section>

      {buying && <EscrowCheckoutModal listing={listing} onClose={() => setBuying(false)} />}
      {reporting && <ReportModal listing={listing} onClose={() => setReporting(false)} />}
    </main>
  );
}
