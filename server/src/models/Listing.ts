import { InferSchemaType, Schema, Types, model } from 'mongoose';

export const PLATFORMS = ['telegram', 'tiktok', 'youtube', 'instagram', 'facebook', 'website'] as const;
export const CATEGORIES = [
  'news', 'entertainment', 'comedy', 'music', 'sports', 'education', 'technology',
  'business', 'lifestyle', 'fashion', 'food', 'travel', 'gaming', 'religion', 'other',
] as const;
export const STATUSES = ['pending', 'active', 'escrow', 'sold', 'rejected'] as const;
export const SOCIAL_TRANSFER_METHODS = ['ethio_sim', 'admin_rights', 'primary_email', 'bot_transfer'] as const;
export const WEBSITE_TRANSFER_METHODS = ['domain_transfer', 'hosting_account', 'source_code', 'database_export'] as const;
export const TRANSFER_METHODS = [...SOCIAL_TRANSFER_METHODS, ...WEBSITE_TRANSFER_METHODS] as const;
export const SITE_TYPES = ['content_site', 'ecommerce', 'web_app', 'saas', 'directory', 'portfolio', 'other'] as const;
export const REVENUE_CURRENCIES = ['ETB', 'USD'] as const;

export type Platform = (typeof PLATFORMS)[number];
export type TransferMethod = (typeof TRANSFER_METHODS)[number];
export type ListingStatus = (typeof STATUSES)[number];

/** Extra details that only websites and web apps have. Social listings leave this out. */
const websiteSchema = new Schema(
  {
    /** Normalised to https://domain (no path). */
    url: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    siteType: { type: String, enum: SITE_TYPES, required: true },
    techStack: {
      type: [{ type: String, trim: true, maxlength: 30 }],
      validate: { validator: (v: string[]) => v.length > 0 && v.length <= 12, message: 'Add 1 to 12 technologies' },
    },
    monthlyVisits: { type: Number, required: true, min: 0, validate: Number.isInteger },
    monthlyPageviews: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    /** What the seller typed, in the currency they chose. */
    monthlyRevenue: { type: Number, default: 0, min: 0 },
    revenueCurrency: { type: String, enum: REVENUE_CURRENCIES, default: 'ETB' },
    /** The same figure converted to ETB when the listing was created (USD_TO_ETB), used for sorting and pricing. */
    monthlyRevenueETB: { type: Number, default: 0, min: 0 },
    domainAgeMonths: { type: Number, default: 0, min: 0, max: 420 },
    domainRegistrar: { type: String, trim: true, maxlength: 60, default: '' },
    hostingProvider: { type: String, trim: true, maxlength: 60, default: '' },
    /** Free text: how the hosting, DNS and server access will be handed over. */
    hostingNotes: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false },
);

const listingSchema = new Schema(
  {
    seller: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    // Normalised: lower case, no leading "@".
    handle: { type: String, required: true, trim: true, lowercase: true, maxlength: 64 },
    category: { type: String, enum: CATEGORIES, required: true },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    // Social audience metrics. Websites leave these at 0 and use `website` instead.
    subscribers: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    avgViews: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    engagementRate: { type: Number, default: 0, min: 0, max: 100 },
    ageMonths: { type: Number, default: 0, min: 0, max: 240 },
    /** TikTok total likes. Read from the public profile when possible, otherwise typed by the seller. 0 means not given. */
    totalLikes: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    /** tm-avglikes: Instagram only. Average likes per post as STATED by the seller (cannot be read from Instagram). 0 = not given. */
    avgLikes: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    monetized: { type: Boolean, default: false },
    verified: { type: Boolean, default: false },
    /** Profile picture and numbers read from the platform itself (Telegram). Set only by the server, never by the seller. */
    avatarUrl: { type: String, trim: true, maxlength: 300 },
    metricsSource: { type: String, enum: ['seller', 'platform'], default: 'seller' },
    metricsFetchedAt: Date,
    /** A picture the seller uploaded (small JPEG). Never sent with the listing; served by GET /listings/:id/avatar. */
    hasPhoto: { type: Boolean, default: false },
    photo: { type: Buffer, select: false },
    /** Extra pictures (up to 5 small JPEGs). Never sent with the listing; served one by one by GET /listings/:id/gallery/:n. */
    galleryCount: { type: Number, default: 0, min: 0, max: 5 },
    gallery: { type: [Buffer], select: false, default: undefined },
    /** Private proof of ownership: a screenshot of the channel/account dashboard. Admin and owner only, via /api/listing-screenshots. */
    hasScreenshot: { type: Boolean, default: false },
    screenshot: { type: Buffer, select: false },
    priceETB: { type: Number, required: true, min: 100, max: 100_000_000, validate: Number.isInteger },
    /** What the seller asked to receive. priceETB is the internal gross price derived from it; only admins ever see priceETB. */
    sellerNetETB: { type: Number, min: 1, validate: Number.isInteger },
    website: { type: websiteSchema },
    transferMethods: {
      type: [{ type: String, enum: TRANSFER_METHODS }],
      validate: { validator: (v: string[]) => v.length > 0, message: 'Choose at least one transfer method' },
    },
    status: { type: String, enum: STATUSES, default: 'pending' },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    /** Ownership proof: the seller puts this code in the account bio / site, then says so; an admin checks it. Only the seller and admins can read the code. */
    proofCode: { type: String, select: false, maxlength: 20 },
    proofClaimedAt: Date,
    approvedAt: Date,
    soldAt: Date,
    /** tm-renew: when the seller last confirmed the listing is still for sale, and when the one reminder was sent. */
    renewedAt: Date,
    staleNoticeAt: Date,
    /** Set by an admin only. Featured active listings are shown first in the marketplace with a gold badge. */
    featured: { type: Boolean, default: false },
    featuredAt: Date,
    /** tm-analytics: how many times visitors opened this listing. Never sent with the listing; only the owner sees it via /listings/mine/stats. */
    views: { type: Number, default: 0, min: 0, select: false },
  },
  { timestamps: true },
);

// Full text search (handle weighs most, then title, then description).
listingSchema.index(
  { handle: 'text', title: 'text', description: 'text', 'website.techStack': 'text' },
  { weights: { handle: 10, title: 5, 'website.techStack': 3, description: 1 }, name: 'listing_text' },
);
// Marketplace filters: platform + price range, category, newest, biggest.
listingSchema.index({ status: 1, platform: 1, priceETB: 1 });
listingSchema.index({ status: 1, category: 1, createdAt: -1 });
listingSchema.index({ status: 1, createdAt: -1 });
listingSchema.index({ status: 1, subscribers: -1 });
listingSchema.index({ status: 1, engagementRate: -1 });
// Website filters and sorting.
listingSchema.index({ status: 1, platform: 1, 'website.monthlyVisits': -1 });
listingSchema.index({ status: 1, platform: 1, 'website.monthlyRevenueETB': -1 });
listingSchema.index({ status: 1, 'website.siteType': 1 });
listingSchema.index({ status: 1, featured: -1, createdAt: -1 });
// Seller dashboards and duplicate checks.
listingSchema.index({ seller: 1, status: 1 });
listingSchema.index({ platform: 1, handle: 1 });

export type ListingAttrs = InferSchemaType<typeof listingSchema> & { _id: Types.ObjectId };
export const Listing = model('Listing', listingSchema);
