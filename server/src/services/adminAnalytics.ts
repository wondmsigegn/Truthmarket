import { EscrowOrder } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { SiteVisit } from '../models/SiteVisit';
import { User } from '../models/User';
import { TIME_ZONE, revenueReport } from './revenueService';

/* tm-range: 7 days / 30 days (one point per day) or 6 / 12 months (one point per month), in Ethiopian time. */
export const RANGES = { '7d': { days: 7 }, '30d': { days: 30 }, '6m': { months: 6 }, '12m': { months: 12 } } as const;
export type Range = keyof typeof RANGES;
export const parseRange = (v: unknown): Range => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(RANGES, v) ? (v as Range) : '6m');

function ymd(d: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { y: Number(get('year')), m: Number(get('month')), d: Number(get('day')) };
}

/** The last N day keys (YYYY-MM-DD) in Ethiopian time, oldest first. */
function dayKeys(n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = ymd(new Date(Date.now() - i * 86_400_000));
    out.push(`${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`);
  }
  return out;
}

/** The last N month keys (YYYY-MM) in Ethiopian time, oldest first. */
function monthKeys(n: number): string[] {
  const out: string[] = [];
  const p = ymd(new Date());
  let y = p.y;
  let mo = p.m;
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-${String(mo).padStart(2, '0')}`);
    mo -= 1;
    if (mo === 0) { mo = 12; y -= 1; }
  }
  return out;
}

type Row = { _id: string; n: number; total?: number };
const toMap = (rows: Row[]) => new Map(rows.map((r) => [r._id, r]));

/** Real numbers only: every figure is counted or summed from the database. Nothing here is estimated. */
export async function adminAnalytics(range: Range = '6m') {
  const spec = RANGES[range];
  const daily = 'days' in spec;
  const keys = daily ? dayKeys(spec.days) : monthKeys(spec.months);
  const since = new Date(daily ? `${keys[0]}T00:00:00+03:00` : `${keys[0]}-01T00:00:00+03:00`);
  const bucket = (field: string) => ({ $dateToString: { format: daily ? '%Y-%m-%d' : '%Y-%m', date: field, timezone: TIME_ZONE } });

  const [users, listings, sold, revenue, listingStatus, listingPlatform, orderStatus, visits, firstVisit, returningVisits] = await Promise.all([
    User.aggregate<Row>([{ $match: { createdAt: { $gte: since }, role: { $ne: 'admin' } } }, { $group: { _id: bucket('$createdAt'), n: { $sum: 1 } } }]),
    Listing.aggregate<Row>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: bucket('$createdAt'), n: { $sum: 1 } } }]),
    EscrowOrder.aggregate<Row>([{ $match: { status: 'COMPLETED', completedAt: { $gte: since } } }, { $group: { _id: bucket('$completedAt'), n: { $sum: 1 }, total: { $sum: '$priceETB' } } }]),
    revenueReport(daily ? 'daily' : 'monthly', since),
    Listing.aggregate<Row>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Listing.aggregate<Row>([{ $group: { _id: '$platform', n: { $sum: 1 } } }]),
    EscrowOrder.aggregate<Row>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    SiteVisit.aggregate<Row>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: daily ? '$day' : { $substr: ['$day', 0, 7] }, n: { $sum: 1 } } }]),
    SiteVisit.findOne().sort({ day: 1 }).select('day').lean<{ day: string }>(),
    SiteVisit.aggregate<Row>([{ $match: { createdAt: { $gte: since }, ret: true } }, { $group: { _id: daily ? '$day' : { $substr: ['$day', 0, 7] }, n: { $sum: 1 } } }]), // tm-returning
  ]);

  const u = toMap(users), l = toMap(listings), s = toMap(sold), v = toMap(visits), rv = toMap(returningVisits);
  const rev = new Map(revenue.map((r) => [r.period, r]));
  return {
    range,
    granularity: daily ? 'day' : 'month',
    months: keys.map((month) => ({
      month,
      newUsers: u.get(month)?.n ?? 0,
      listingsCreated: l.get(month)?.n ?? 0,
      accountsSold: s.get(month)?.n ?? 0,
      salesETB: s.get(month)?.total ?? 0,
      profitETB: rev.get(month)?.revenueETB ?? 0,
      refundedETB: rev.get(month)?.refundedETB ?? 0,
      visitors: v.get(month)?.n ?? 0,
        returningVisitors: rv.get(month)?.n ?? 0,
    })),
    listingStatus: listingStatus.map((r) => ({ key: r._id, count: r.n })),
    listingPlatform: listingPlatform.map((r) => ({ key: r._id, count: r.n })),
    orderStatus: orderStatus.map((r) => ({ key: r._id, count: r.n })),
    trackingSince: firstVisit?.day ?? null,
    generatedAt: new Date().toISOString(),
  };
}
