import { notifySavedSearches } from '../services/searchAlerts'; // tm-savedsearch
import { notifyPriceDrop } from '../services/priceWatch';
import { randomInt } from 'crypto';
import { Request, Response } from 'express';
import { QueryFilter, isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder, OPEN_ORDER_STATUSES } from '../models/EscrowOrder';
import { config } from '../config';
import {
  CATEGORIES, Listing, ListingAttrs, PLATFORMS, REVENUE_CURRENCIES, SITE_TYPES, SOCIAL_TRANSFER_METHODS,
  STATUSES, TRANSFER_METHODS, WEBSITE_TRANSFER_METHODS,
} from '../models/Listing';
import { User } from '../models/User';
import { grossBoundsFromBuyerTotal, grossForNet } from '../services/money';
import { shapeListingPrice } from '../services/pricing';
import { audit } from '../services/audit';
import { sendTelegramToAdmins } from '../services/notify';
import { downloadAvatar, fetchSocialProfile, isFacebookShare, resolveFacebookShare, fetchTelegramChannel, fetchTiktokProfile, fetchYoutubeChannel, parseListingLink } from '../services/platformLookup';
import { decodeJpegDataUrl, faviconUrl } from '../services/photo';
import { getRates } from '../services/settings';
import { ApiError, asyncHandler } from '../utils/http';

const listQuery = z.object({
  platform: z.enum(PLATFORMS).optional(),
  category: z.enum(CATEGORIES).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minSubscribers: z.coerce.number().min(0).optional(),
  // Website filters
  siteType: z.enum(SITE_TYPES).optional(),
  tech: z.string().trim().min(1).max(30).optional(),
  minTraffic: z.coerce.number().min(0).optional(),
  verified: z.enum(['true', 'false']).optional(),
  featured: z.enum(['true', 'false']).optional(),
  monetized: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(100).optional(),
  status: z.enum(STATUSES).optional(),
  mine: z.enum(['true', 'false']).optional(),
  saved: z.enum(['true', 'false']).optional(),
  seller: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  sort: z.enum(['newest', 'priceAsc', 'priceDesc', 'subscribers', 'engagement', 'traffic', 'revenue']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

/** "https://www.Example.com/shop?x=1" or "example.com" -> { url: "https://example.com", domain: "example.com" } */
function parseSiteUrl(input: string): { url: string; domain: string } | null {
  try {
    const u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const domain = u.hostname.toLowerCase().replace(/^www\./, '');
    // A real domain name only: no localhost, no IP addresses.
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) return null;
    return { url: `https://${domain}`, domain };
  } catch {
    return null;
  }
}

const websiteSchema = z.object({
  url: z.string().trim().min(3).max(200),
  siteType: z.enum(SITE_TYPES),
  techStack: z.array(z.string().trim().min(1).max(30)).min(1, 'Add at least one technology').max(12),
  monthlyVisits: z.number().int().min(0).max(2_000_000_000),
  monthlyPageviews: z.number().int().min(0).max(20_000_000_000).default(0),
  monthlyRevenue: z.number().min(0).max(1_000_000_000).default(0),
  revenueCurrency: z.enum(REVENUE_CURRENCIES).default('ETB'),
  domainAgeMonths: z.number().int().min(0).max(420).default(0),
  domainRegistrar: z.string().trim().max(60).default(''),
  hostingProvider: z.string().trim().max(60).default(''),
  hostingNotes: z.string().trim().max(500).default(''),
});

const createSchema = z
  .object({
    platform: z.enum(PLATFORMS),
    title: z.string().trim().min(3).max(120),
    // Optional for websites: it is taken from the site address.
    handle: z.string().trim().max(64).optional(),
    category: z.enum(CATEGORIES),
    description: z.string().trim().max(2000).default(''),
    // The seller's Telegram username, so buyers and support can reach them.
    telegramUsername: z.string().trim().regex(/^@?[A-Za-z0-9_]{5,32}$/, 'Enter a valid Telegram username, for example @yourname').optional(),
    // Social metrics (required for social platforms, ignored for websites)
    subscribers: z.number().int().min(0).max(2_000_000_000).optional(),
    avgViews: z.number().int().min(0).max(2_000_000_000).optional(),
    engagementRate: z.number().min(0).max(100).optional(),
    ageMonths: z.number().int().min(0).max(240).default(0),
    totalLikes: z.number().int().min(0).max(100_000_000_000).optional(),
    avgLikes: z.number().int().min(0).max(1_000_000_000).optional(), // tm-avglikes
    monetized: z.boolean().default(false),
    website: websiteSchema.optional(),
    priceETB: z.number().int().min(100).max(100_000_000),
    transferMethods: z.array(z.enum(TRANSFER_METHODS)).min(1).max(TRANSFER_METHODS.length),
    // Optional picture from the seller: a small JPEG as a data URL (the app shrinks it to 256x256 first).
    photoData: z.string().max(90_000).optional(),
  })
  .superRefine((b, ctx) => {
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
    const allowed: readonly string[] = b.platform === 'website' ? WEBSITE_TRANSFER_METHODS : SOCIAL_TRANSFER_METHODS;
    if (b.transferMethods.some((m) => !allowed.includes(m))) {
      issue(['transferMethods'], b.platform === 'website' ? 'Pick website handover methods only' : 'Pick account transfer methods only');
    }
    if (b.platform === 'website') {
      if (!b.website) return issue(['website'], 'Website details are required');
      if (!parseSiteUrl(b.website.url)) issue(['website', 'url'], 'Enter a valid domain such as example.com');
    } else {
      if (!b.handle || b.handle.length < 2) issue(['handle'], 'Enter the account username');
      if (b.subscribers === undefined) issue(['subscribers'], 'Audience size is required');
      if (b.avgViews === undefined && b.platform !== 'instagram') issue(['avgViews'], 'Average views are required'); // tm-igreach (Instagram reach is not public)
      if (b.engagementRate === undefined) issue(['engagementRate'], 'Engagement rate is required');
    }
  });

/** Turns a validated request into the document to store (website vs social fields, normalised handle). */
function buildListingDoc(body: z.infer<typeof createSchema>) {
  if (body.platform === 'website') {
    const site = parseSiteUrl(body.website!.url)!;
    const w = body.website!;
    const revenueETB = w.revenueCurrency === 'USD' ? w.monthlyRevenue * config.usdToEtb : w.monthlyRevenue;
    const seen = new Set<string>();
    const techStack = w.techStack.filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    return {
      ...body,
      handle: site.domain,
      subscribers: 0,
      avgViews: 0,
      totalLikes: 0,
      engagementRate: 0,
      monetized: revenueETB > 0,
      website: { ...w, url: site.url, techStack, monthlyRevenueETB: Math.round(revenueETB) },
    };
  }
  return { ...body, handle: body.handle!.replace(/^@/, '').toLowerCase(), website: undefined };
}

const statusSchema = z.object({
  status: z.enum(STATUSES),
  verified: z.boolean().optional(),
  rejectionReason: z.string().trim().max(300).optional(),
});

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PUBLIC_SELLER_FIELDS = 'name verifiedSeller ratingSum ratingCount completedSales createdAt';

const PROOF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const newProofCode = () => 'TM-' + Array.from({ length: 6 }, () => PROOF_ALPHABET[randomInt(PROOF_ALPHABET.length)]).join('');

/** The ownership code is for the seller and admins only: removed here even if the database layer ever returned it. */
function hideProof<T extends object>(item: T, keep: boolean): T {
  if (keep || !('proofCode' in item)) return item;
  const { proofCode: _p, ...rest } = item as T & { proofCode?: unknown };
  void _p;
  return rest as T;
}

/** Public seller card: rating totals become an average and a count, the raw sum is not exposed. */
function withRating<T extends { seller?: unknown }>(item: T): T {
  const s = item.seller as { ratingSum?: number; ratingCount?: number } | null;
  if (!s || typeof s !== 'object') return item;
  const { ratingSum = 0, ratingCount = 0, ...rest } = s as Record<string, unknown> & { ratingSum?: number; ratingCount?: number };
  return { ...item, seller: { ...rest, ratingCount, ratingAverage: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : null } };
}

/**
 * GET /api/listings
 * Public visitors only ever see `active` listings. Admins may filter by any status,
 * and a logged in user may pass mine=true to see all of their own listings.
 */
export const getListings = asyncHandler(async (req: Request, res: Response) => {
  const q = listQuery.parse(req.query);
  const filter: QueryFilter<ListingAttrs> = {};
  const rates = await getRates();

  if (q.mine === 'true') {
    if (!req.user) throw new ApiError(401, 'Please log in to see your listings');
    filter.seller = req.user.id;
    if (q.status) filter.status = q.status;
  } else if (req.user?.role === 'admin') {
    // The admin dashboard always asks for a status. The public marketplace (no status) shows live listings only, even to an admin.
    filter.status = q.status ?? 'active';
  } else {
    filter.status = { $in: ['active', 'escrow'] };
  }

  if (q.saved === 'true') {
    if (!req.user) throw new ApiError(401, 'Please log in to see your saved listings');
    const me = await User.findById(req.user.id).select('favorites').lean();
    filter._id = { $in: me?.favorites ?? [] };
  }
  if (q.seller && q.mine !== 'true') filter.seller = q.seller; // a seller's public page (still only active listings for visitors)
  if (q.platform) filter.platform = q.platform;
  if (q.category) filter.category = q.category;
  if (q.verified) filter.verified = q.verified === 'true';
  if (q.featured) filter.featured = q.featured === 'true';
  if (q.monetized) filter.monetized = q.monetized === 'true';
  if (q.minSubscribers !== undefined) filter.subscribers = { $gte: q.minSubscribers };
  if (q.siteType) filter['website.siteType'] = q.siteType;
  if (q.tech) filter['website.techStack'] = new RegExp(`^${escapeRegex(q.tech)}$`, 'i');
  if (q.minTraffic !== undefined) filter['website.monthlyVisits'] = { $gte: q.minTraffic };
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    // The price a visitor sees is the all-in buyer total, so the bounds are converted back to the stored (gross) price.
    const g = grossBoundsFromBuyerTotal(rates, { min: q.minPrice, max: q.maxPrice });
    filter.priceETB = { ...(g.gte !== undefined ? { $gte: g.gte } : {}), ...(g.lte !== undefined ? { $lte: g.lte } : {}) };
  }
  if (q.search) {
    // Weighted full text search. If it finds nothing, a prefix match on handle/title is tried below
    // (so partial typing like "tech" still finds "techethdaily").
    filter.$text = { $search: q.search };
  }

  const sortMap = {
    newest: { createdAt: -1 },
    priceAsc: { priceETB: 1 },
    priceDesc: { priceETB: -1 },
    subscribers: { subscribers: -1 },
    engagement: { engagementRate: -1 },
    traffic: { 'website.monthlyVisits': -1 },
    revenue: { 'website.monthlyRevenueETB': -1 },
  } as const;
  // Featured listings come first in the default (newest) view; any other sort the visitor chooses is respected as is.
  const featuredFirst = q.sort === 'newest' && !q.search && q.mine !== 'true' && q.saved !== 'true';
  const sort: Record<string, 1 | -1 | { $meta: 'textScore' }> = featuredFirst ? { featured: -1, createdAt: -1 } : { ...sortMap[q.sort] };
  if (q.search && q.sort === 'newest') {
    delete sort.createdAt;
    sort.score = { $meta: 'textScore' };
    sort.createdAt = -1;
  }

  const run = async (f: QueryFilter<ListingAttrs>) => {
    const projection = f.$text ? { score: { $meta: 'textScore' } } : {};
    const withProof = req.user?.role === 'admin'; // admins see the ownership code next to the listing
    const [items, total] = await Promise.all([
      Listing.find(f, projection)
        .select(withProof ? '+proofCode' : '')
        .sort(sort)
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .populate('seller', PUBLIC_SELLER_FIELDS)
        .lean(),
      Listing.countDocuments(f),
    ]);
    return { items, total };
  };

  let result = await run(filter);

  // Fallback for partial words: if the text search found nothing, match the handle or title prefix.
  if (q.search && result.total === 0) {
    const { $text: _ignored, ...rest } = filter;
    void _ignored;
    const rx = new RegExp('^' + escapeRegex(q.search.replace(/^@/, '')), 'i');
    sort.createdAt = -1;
    delete sort.score;
    result = await run({ ...rest, $or: [{ handle: rx }, { title: rx }] });
  }

  res.json({
    items: result.items.map((i) => shapeListingPrice(hideProof(withRating(i), req.user?.role === 'admin'), rates, req.user)),
    total: result.total,
    page: q.page,
    pages: Math.max(1, Math.ceil(result.total / q.limit)),
  });
});

/** GET /api/listings/stats (admin) - counts per status for the moderation dashboard. */
export const getStats = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await Listing.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const stats: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of rows) stats[r._id] = r.count;
  res.json({ stats });
});

/* tm-analytics: simple view counter. Owner, admins and bots are not counted; one count per visitor per listing per hour (kept in memory, resets on restart). */
const recentViews = new Map<string, number>();
function countView(req: Request, id: string, sellerId: string, status: string): void {
  try {
    if (status !== 'active') return;
    if (req.user && (req.user.role === 'admin' || req.user.id === sellerId)) return;
    if (/bot|crawl|spider|preview|facebookexternalhit/i.test(String(req.headers['user-agent'] ?? ''))) return;
    const now = Date.now();
    const key = `${req.ip}|${id}`;
    const last = recentViews.get(key);
    if (last && now - last < 3_600_000) return;
    if (recentViews.size > 5000) recentViews.clear();
    recentViews.set(key, now);
    void Promise.resolve(Listing.updateOne({ _id: id }, { $inc: { views: 1 } })).catch(() => undefined);
  } catch { /* counting must never break the page */ }
}

/** GET /api/listings/mine/stats - the signed-in seller's OWN numbers: views, saves (a count only, never who), status and earnings. */
export const getMyStats = asyncHandler(async (req: Request, res: Response) => {
  const rows = await Listing.find({ seller: req.user!.id })
    .select('+views title platform handle status sellerNetETB createdAt soldAt')
    .sort({ createdAt: -1 }).limit(200).lean();
  const ids = rows.map((l) => l._id);
  const favRows = ids.length
    ? await User.aggregate<{ _id: unknown; n: number }>([
        { $match: { favorites: { $in: ids } } },
        { $unwind: '$favorites' },
        { $match: { favorites: { $in: ids } } },
        { $group: { _id: '$favorites', n: { $sum: 1 } } },
      ])
    : [];
  const favs = new Map(favRows.map((f) => [String(f._id), f.n]));
  const items = rows.map((l) => ({
    id: String(l._id), title: l.title, platform: l.platform, handle: l.handle, status: l.status,
    views: (l as unknown as { views?: number }).views ?? 0,
    favorites: favs.get(String(l._id)) ?? 0,
    receiveETB: l.sellerNetETB ?? 0,
    createdAt: l.createdAt, soldAt: l.soldAt ?? null,
  }));
  const byStatus: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const i of items) byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
  res.json({
    items,
    totals: {
      listings: items.length,
      views: items.reduce((a, i) => a + i.views, 0),
      favorites: items.reduce((a, i) => a + i.favorites, 0),
      sold: byStatus.sold ?? 0,
      earnedETB: items.filter((i) => i.status === 'sold').reduce((a, i) => a + i.receiveETB, 0),
      byStatus,
    },
  });
});

export const getListing = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const listing = await Listing.findById(id).populate('seller', PUBLIC_SELLER_FIELDS).lean();
  if (!listing) throw new ApiError(404, 'Listing not found');
  const sellerId = String((listing.seller as unknown as { _id: unknown })._id);
  const canSee = listing.status === 'active' || listing.status === 'escrow' || req.user?.role === 'admin' || req.user?.id === sellerId;
  if (!canSee) throw new ApiError(404, 'Listing not found');
  countView(req, id, sellerId, String(listing.status)); // tm-analytics
  res.json({ listing: shapeListingPrice(hideProof(withRating(listing), req.user?.role === 'admin'), await getRates(), req.user) });
});

/** POST /api/listings/lookup - reads a pasted profile link: platform and username, and for public Telegram channels the numbers and picture. */
export const lookupLink = asyncHandler(async (req: Request, res: Response) => {
  const { url } = z.object({ url: z.string().trim().min(3).max(300) }).parse(req.body);
  let rawUrl = url;
  const shared = isFacebookShare(url);
  if (shared) rawUrl = (await resolveFacebookShare(url)) ?? url;
  const link = parseListingLink(rawUrl);
  if (!link && shared) throw new ApiError(422, 'This is a Facebook share link and we could not open it. Open the page in your browser, copy its address (it looks like facebook.com/PageName), and paste that here.');
  if (!link) throw new ApiError(400, 'Paste the link to your Telegram, YouTube, Instagram, TikTok or Facebook page. For a website, choose Website below and type its address.');
  if (link.platform === 'youtube') {
    const yt = await fetchYoutubeChannel(link.handle);
    if (yt.kind === 'ok') {
      res.json({ ...link, handle: yt.handle ?? link.handle, found: true, title: yt.title, avatarUrl: yt.avatarUrl, subscribers: yt.subscribers, avgViews: yt.avgViews, ageMonths: yt.ageMonths });
      return;
    }
    if (yt.kind === 'not_found') throw new ApiError(422, 'This YouTube channel was not found. Check the link.');
    res.json({ ...link, found: false, note: yt.kind === 'error' ? 'unreachable' : 'manual_numbers' });
    return;
  }
  if (link.platform === 'tiktok') {
    const tt = await fetchTiktokProfile(link.handle);
    if (tt.kind === 'ok') {
      res.json({ ...link, found: true, title: tt.title, avatarUrl: tt.avatarUrl, avatarData: await downloadAvatar(tt.avatarUrl), subscribers: tt.followers, totalLikes: tt.totalLikes });
      return;
    }
    res.json({ ...link, found: false, note: 'manual_numbers' });
    return;
  }
  if (link.platform === 'instagram' || link.platform === 'facebook') {
    const sp = await fetchSocialProfile(link.platform, link.handle);
    if (sp.kind === 'ok') {
      res.json({ ...link, found: true, title: sp.title, avatarUrl: sp.avatarUrl, avatarData: await downloadAvatar(sp.avatarUrl), subscribers: sp.followers, totalLikes: sp.totalLikes });
      return;
    }
    res.json({ ...link, found: false, note: 'manual_numbers' });
    return;
  }
  if (link.platform !== 'telegram') {
    res.json({ ...link, found: false, note: 'manual_numbers' });
    return;
  }
  const tg = await fetchTelegramChannel(link.handle);
  if (tg.kind === 'ok') {
    const engagementRate = tg.avgViews !== undefined ? Math.min(100, Math.round((tg.avgViews / Math.max(1, tg.subscribers)) * 1000) / 10) : undefined;
    res.json({ ...link, found: true, title: tg.title, avatarUrl: tg.avatarUrl, subscribers: tg.subscribers, avgViews: tg.avgViews, engagementRate });
    return;
  }
  if (tg.kind === 'not_channel') throw new ApiError(422, 'This Telegram link is not a public channel or group (it may be private, a bot, or a person).');
  res.json({ ...link, found: false, note: 'unreachable' });
});

/** GET /api/listings/:id/avatar - the picture the seller uploaded. Public, but only for listings that are live. */
export const getAvatar = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const l = await Listing.findById(id).select('+photo status');
  const photo = (l as unknown as { photo?: Buffer } | null)?.photo;
  if (!l || l.status !== 'active' || !photo) throw new ApiError(404, 'Picture not found');
  res.set({
    'Content-Type': 'image/jpeg',
    'X-Content-Type-Options': 'nosniff',
    // The site and the API are on different addresses, so the picture must be allowed to load across them.
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'public, max-age=300',
  });
  res.send(Buffer.from(photo));
});

/** POST /api/listings - always created as `pending`; an admin must approve it. */
export const createListing = asyncHandler(async (req: Request, res: Response) => {
  const { photoData, telegramUsername, ...parsedBody } = createSchema.parse(req.body);
  if (telegramUsername) {
    await User.updateOne({ _id: req.user!.id }, { $set: { telegramUsername: telegramUsername.replace(/^@/, '') } } as never);
  }
  const body = buildListingDoc(parsedBody);
  let photoBuf: Buffer | null = null;
  if (photoData) {
    photoBuf = decodeJpegDataUrl(photoData);
    if (!photoBuf) throw new ApiError(400, 'The picture must be a small JPEG. Try another picture.');
  }
  // For Telegram the numbers and the picture are read from the public channel page, not taken from what the seller typed.
  const lookedUp: { avatarUrl?: string; metricsSource?: 'platform'; metricsFetchedAt?: Date; photo?: Buffer; hasPhoto?: boolean } = {};
  if (body.platform === 'telegram') {
    const tg = await fetchTelegramChannel(body.handle);
    if (tg.kind === 'ok') {
      body.subscribers = tg.subscribers;
      if (tg.avgViews !== undefined) {
        body.avgViews = tg.avgViews;
        body.engagementRate = Math.min(100, Math.round((tg.avgViews / Math.max(1, tg.subscribers)) * 1000) / 10);
      }
      Object.assign(lookedUp, { avatarUrl: tg.avatarUrl, metricsSource: 'platform', metricsFetchedAt: new Date() });
    }
  }
  // For YouTube the numbers and picture come from the official YouTube API (when the key is set), not from what the seller typed.
  if (body.platform === 'youtube' && parsedBody.handle) {
    const yt = await fetchYoutubeChannel(parsedBody.handle.replace(/^@/, ''));
    if (yt.kind === 'ok') {
      body.subscribers = yt.subscribers;
      // Engagement is not read for YouTube: lifetime views / subscribers is not a real engagement rate, so the seller states it.
      if (yt.avgViews !== undefined) body.avgViews = yt.avgViews;
      body.ageMonths = yt.ageMonths;
      if (yt.handle) body.handle = yt.handle;
      Object.assign(lookedUp, { avatarUrl: yt.avatarUrl, metricsSource: 'platform', metricsFetchedAt: new Date() });
    }
  }
  // For TikTok the followers and total likes are read from the public profile when TikTok allows it; otherwise the seller's numbers stay.
  if (body.platform === 'tiktok') {
    const tt = await fetchTiktokProfile(body.handle);
    if (tt.kind === 'ok') {
      body.subscribers = tt.followers;
      body.totalLikes = tt.totalLikes;
      Object.assign(lookedUp, { avatarUrl: tt.avatarUrl, metricsSource: 'platform', metricsFetchedAt: new Date() });
    }
  }
  // For Instagram and Facebook the followers are read from the public page when it allows it; otherwise the seller's number stays.
  if (body.platform === 'instagram' || body.platform === 'facebook') {
    const sp = await fetchSocialProfile(body.platform, body.handle);
    if (sp.kind === 'ok') {
      if (sp.followers !== undefined) body.subscribers = sp.followers;
      if (sp.totalLikes !== undefined) body.totalLikes = sp.totalLikes;
      Object.assign(lookedUp, { avatarUrl: sp.avatarUrl, metricsSource: 'platform', metricsFetchedAt: new Date() });
    }
  }
  // A website without its own picture gets the site's logo (favicon) from a public icon service. We only store the address.
  if (body.platform === 'website') {
    const icon = faviconUrl(body.handle);
    if (icon) lookedUp.avatarUrl = icon;
  }
  if (lookedUp.avatarUrl && lookedUp.avatarUrl.length > 300) delete lookedUp.avatarUrl; // tm-avatarlen: the database keeps at most 300 characters
  if (photoBuf) Object.assign(lookedUp, { photo: photoBuf, hasPhoto: true });
  // The seller types the amount they want to RECEIVE. The listed (gross) price is derived from it with the current seller rate.
  const rates = await getRates();
  const sellerNetETB = body.priceETB;
  body.priceETB = grossForNet(sellerNetETB, rates.sellerCommissionRate);
  const duplicate = await Listing.exists({
    platform: body.platform,
    handle: body.handle,
    status: { $in: ['pending', 'active', 'escrow'] },
  });
  if (duplicate) throw new ApiError(409, body.platform === 'website' ? 'This website is already listed' : 'This account is already listed');
  const today = await Listing.countDocuments({ seller: req.user!.id, createdAt: { $gte: new Date(Date.now() - 24 * 3600_000) } });
  if (today >= config.listingDailyLimit) throw new ApiError(429, `You can add up to ${config.listingDailyLimit} listings per day. Try again tomorrow.`);
  const listing = await Listing.create({
    ...body,
    ...lookedUp,
    seller: req.user!.id,
    status: config.listingAutoApprove ? 'active' : 'pending',
    ...(config.listingAutoApprove ? { approvedAt: new Date() } : {}),
    verified: false,
    sellerNetETB,
    proofCode: newProofCode(),
  });
  if (config.listingAutoApprove) {
    void sendTelegramToAdmins(`🆕 New listing is live (auto-approved): ${body.platform} ${body.handle}, ${body.priceETB} ETB.`).catch(() => undefined);
  }
  if (config.listingAutoApprove) void notifySavedSearches(listing).catch(() => undefined); // tm-savedsearch
  const { proofCode, photo: _photo, ...publicDoc } = (typeof listing.toObject === 'function' ? listing.toObject() : listing) as Record<string, unknown>;
  res.status(201).json({ listing: shapeListingPrice(publicDoc as unknown as { priceETB: number; sellerNetETB?: number; seller?: unknown }, rates, req.user), proofCode });
});

/** GET /api/listings/:id/proof - the ownership code, for the seller and admins only. */
export const getProof = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const l = await Listing.findById(id).select('+proofCode seller platform handle proofClaimedAt verified').lean();
  if (!l || (String(l.seller) !== req.user!.id && req.user!.role !== 'admin')) throw new ApiError(404, 'Listing not found');
  res.json({ code: l.proofCode ?? null, claimedAt: l.proofClaimedAt ?? null, verified: !!l.verified });
});

/** POST /api/listings/:id/proof-claimed - the seller says the code is in place; the admin checks it before approving. */
export const claimProof = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const r = await Listing.updateOne({ _id: id, seller: req.user!.id, status: { $in: ['pending', 'active'] } }, { $set: { proofClaimedAt: new Date() } });
  if (!(r.modifiedCount ?? r.matchedCount)) throw new ApiError(404, 'Listing not found');
  res.json({ ok: true });
});

/**
 * PATCH /api/listings/:id/status (admin)
 * Moves a listing between pending, active, escrow, sold and rejected.
 * A listing with an open escrow order is locked: its order decides the status.
 */
export const updateListingStatus = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const body = statusSchema.parse(req.body);

  const current = await Listing.findById(id);
  if (!current) throw new ApiError(404, 'Listing not found');

  if (body.status !== current.status) {
    const open = await EscrowOrder.exists({ listing: id, status: { $in: OPEN_ORDER_STATUSES } });
    if (open) throw new ApiError(409, 'This listing has an open escrow order. Resolve the order first.');
  }

  const prevStatus = current.status;
  current.status = body.status;
  if (body.status !== 'active' && current.featured) {
    current.featured = false; // a listing that is no longer on sale cannot stay featured
    current.featuredAt = undefined;
  }
  if (body.verified !== undefined) current.verified = body.verified;
  if (body.status === 'active' && !current.approvedAt) current.approvedAt = new Date();
  if (body.status === 'sold') current.soldAt = new Date();
  if (body.status === 'rejected') current.rejectionReason = body.rejectionReason ?? 'Rejected by moderator';
  else current.rejectionReason = undefined;
  await current.save();
  if (prevStatus === 'pending' && body.status === 'active') void notifySavedSearches(current).catch(() => undefined); // tm-savedsearch
  await audit(req, { action: 'listing.status', targetType: 'listing', targetId: id, summary: `${current.title}: ${prevStatus} -> ${body.status}${body.verified !== undefined ? (body.verified ? ' (verified)' : ' (badge removed)') : ''}` });

  res.json({ listing: current });
});

const featuredSchema = z.object({ featured: z.boolean() });
const MAX_FEATURED = 6;

/** PATCH /api/listings/:id/featured (admin) { featured } - only an active listing can be featured; at most 6 at a time so the row stays meaningful. */
export const setFeatured = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const { featured } = featuredSchema.parse(req.body);
  const current = await Listing.findById(id);
  if (!current) throw new ApiError(404, 'Listing not found');
  if (featured) {
    if (current.status !== 'active') throw new ApiError(409, 'Only an active listing can be featured');
    if (!current.featured && (await Listing.countDocuments({ featured: true, status: 'active' })) >= MAX_FEATURED) {
      throw new ApiError(409, `At most ${MAX_FEATURED} listings can be featured at once. Remove one first.`);
    }
  }
  current.featured = featured;
  current.featuredAt = featured ? new Date() : undefined;
  await current.save();
  await audit(req, { action: featured ? 'listing.feature' : 'listing.unfeature', targetType: 'listing', targetId: String(current._id), summary: current.title });
  res.json({ listing: current });
});

/** DELETE /api/listings/:id (admin) - inventory removal, blocked while an escrow order is open. */
export const deleteListing = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const open = await EscrowOrder.exists({ listing: id, status: { $in: OPEN_ORDER_STATUSES } });
  if (open) throw new ApiError(409, 'This listing has an open escrow order');
  const removed = await Listing.findByIdAndDelete(id);
  if (!removed) throw new ApiError(404, 'Listing not found');
  await audit(req, { action: 'listing.delete', targetType: 'listing', targetId: id, summary: `${removed.title} (${removed.platform}) deleted` });
  res.status(204).end();
});

const priceBody = z.object({ priceETB: z.number().int().min(100).max(100_000_000) });

/** PATCH /api/listings/:id/price { priceETB } - the seller changes what they want to RECEIVE, only while the listing waits for approval. */
export const updateListingPrice = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const { priceETB: net } = priceBody.parse(req.body);
  const l = await Listing.findById(id).select('seller status title priceETB').lean(); // tm-pricewatch
  if (!l || String(l.seller) !== req.user!.id) throw new ApiError(404, 'Listing not found'); // a stranger learns nothing
  if (l.status !== 'pending' && l.status !== 'active') throw new ApiError(409, 'The price is locked while a sale is in progress and after the listing is sold.');
  const rates = await getRates();
  const gross = grossForNet(net, rates.sellerCommissionRate);
  const r = await Listing.updateOne({ _id: id, status: { $in: ['pending', 'active'] } }, { $set: { priceETB: gross, sellerNetETB: net } });
  if ((r.modifiedCount ?? 0) !== 1 && (r.matchedCount ?? 0) !== 1) throw new ApiError(409, 'The listing changed. Reload and try again.');
  if (l.status === 'active') void notifyPriceDrop(id, Number(l.priceETB ?? 0), gross);
  await audit(req, { action: 'listing.price', targetType: 'listing', targetId: id, summary: `${l.title}: seller now receives ${net} ETB` });
  res.json({ priceETB: net });
});

const editSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().max(2000).optional(),
    category: z.enum(CATEGORIES).optional(),
    sellerReceivesETB: z.number().int().min(100).max(100_000_000).optional(),
    subscribers: z.number().int().min(0).max(1_000_000_000).optional(),
    totalLikes: z.number().int().min(0).max(100_000_000_000).optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'Nothing to change');

/** PATCH /api/listings/:id/details (admin) - fix a listing's title, description, category or price (what the seller receives). Logged. */
export const adminEditListing = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const body = editSchema.parse(req.body);
  const l = await Listing.findById(id);
  if (!l) throw new ApiError(404, 'Listing not found');
  if (l.status === 'escrow' || l.status === 'sold') throw new ApiError(409, 'A listing that is in escrow or sold cannot be edited.');
  if (await EscrowOrder.exists({ listing: id, status: { $in: OPEN_ORDER_STATUSES } })) throw new ApiError(409, 'This listing has an open escrow order. Resolve the order first.');
  const changed: string[] = [];
  let dropFrom = 0;
  if (body.title !== undefined && body.title !== l.title) { l.title = body.title; changed.push('title'); }
  if (body.description !== undefined && body.description !== l.description) { l.description = body.description; changed.push('description'); }
  if (body.category !== undefined && body.category !== l.category) { l.category = body.category; changed.push('category'); }
  if (l.platform !== 'website') {
    if (body.subscribers !== undefined && body.subscribers !== l.subscribers) { l.subscribers = body.subscribers; changed.push('followers'); }
    if (body.totalLikes !== undefined && body.totalLikes !== (l.totalLikes ?? 0)) { l.totalLikes = body.totalLikes; changed.push('total likes'); }
    // A number typed by an admin was not read from the platform, so it must not keep the "read from the platform" mark.
    if ((changed.includes('followers') || changed.includes('total likes')) && l.metricsSource === 'platform') l.metricsSource = 'seller';
  }
  if (body.sellerReceivesETB !== undefined) {
    const gross = grossForNet(body.sellerReceivesETB, (await getRates()).sellerCommissionRate);
    if (gross !== l.priceETB) { dropFrom = l.priceETB; l.priceETB = gross; l.sellerNetETB = body.sellerReceivesETB; changed.push('price'); }
  }
  if (changed.length) {
    await l.save();
    if (dropFrom > 0 && l.status === 'active') void notifyPriceDrop(id, dropFrom, l.priceETB);
    await audit(req, { action: 'listing.edit', targetType: 'listing', targetId: id, summary: `${l.title}: changed ${changed.join(', ')}` });
  }
  res.json({ ok: true, changed });
});

/** POST /api/listings/:id/renew - tm-renew: the seller confirms the listing is still for sale (restarts the 60-day reminder clock). Changes nothing else. */
export const renewListing = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const r = await Listing.updateOne({ _id: id, seller: req.user!.id, status: 'active' }, { $set: { renewedAt: new Date() }, $unset: { staleNoticeAt: 1 } });
  if ((r.matchedCount ?? 0) !== 1) throw new ApiError(404, 'Listing not found'); // a stranger learns nothing
  res.json({ ok: true });
});
