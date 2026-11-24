import { EscrowOrder } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { SiteVisit } from '../models/SiteVisit';
import { User } from '../models/User';
import { TIME_ZONE, revenueReport } from './revenueService';

const MONTHS = 6;

/** The last N month keys (YYYY-MM) in Ethiopian time, oldest first. */
function monthKeys(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' });
  const parts = fmt.formatToParts(now);
  let y = Number(parts.find((p) => p.type === 'year')!.value);
  let mo = Number(parts.find((p) => p.type === 'month')!.value);
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-${String(mo).padStart(2, '0')}`);
    mo -= 1;
    if (mo === 0) { mo = 12; y -= 1; }
  }
  return out;
}

const bucket = (field: string) => ({ $dateToString: { format: '%Y-%m', date: field, timezone: TIME_ZONE } });
type Row = { _id: string; n: number; total?: number };
const toMap = (rows: Row[]) => new Map(rows.map((r) => [r._id, r]));

/** Real numbers only: every figure is counted or summed from the database. Nothing here is estimated. */
export async function adminAnalytics() {
  const months = monthKeys(MONTHS);
  const [y, mo] = months[0].split('-').map(Number);
  const since = new Date(`${y}-${String(mo).padStart(2, '0')}-01T00:00:00+03:00`);

  const [users, listings, sold, revenue, listingStatus, listingPlatform, orderStatus, visits, firstVisit] = await Promise.all([
    User.aggregate<Row>([{ $match: { createdAt: { $gte: since }, role: { $ne: 'admin' } } }, { $group: { _id: bucket('$createdAt'), n: { $sum: 1 } } }]),
    Listing.aggregate<Row>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: bucket('$createdAt'), n: { $sum: 1 } } }]),
    EscrowOrder.aggregate<Row>([{ $match: { status: 'COMPLETED', completedAt: { $gte: since } } }, { $group: { _id: bucket('$completedAt'), n: { $sum: 1 }, total: { $sum: '$priceETB' } } }]),
    revenueReport('monthly', since),
    Listing.aggregate<Row>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Listing.aggregate<Row>([{ $group: { _id: '$platform', n: { $sum: 1 } } }]),
    EscrowOrder.aggregate<Row>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    SiteVisit.aggregate<Row>([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $substr: ['$day', 0, 7] }, n: { $sum: 1 } } }]),
    SiteVisit.findOne().sort({ day: 1 }).select('day').lean<{ day: string }>(),
  ]);

  const u = toMap(users), l = toMap(listings), s = toMap(sold), v = toMap(visits);
  const rev = new Map(revenue.map((r) => [r.period, r]));
  return {
    months: months.map((month) => ({
      month,
      newUsers: u.get(month)?.n ?? 0,
      listingsCreated: l.get(month)?.n ?? 0,
      accountsSold: s.get(month)?.n ?? 0,
      salesETB: s.get(month)?.total ?? 0,
      profitETB: rev.get(month)?.revenueETB ?? 0,
      refundedETB: rev.get(month)?.refundedETB ?? 0,
      visitors: v.get(month)?.n ?? 0,
    })),
    listingStatus: listingStatus.map((r) => ({ key: r._id, count: r.n })),
    listingPlatform: listingPlatform.map((r) => ({ key: r._id, count: r.n })),
    orderStatus: orderStatus.map((r) => ({ key: r._id, count: r.n })),
    trackingSince: firstVisit?.day ?? null,
    generatedAt: new Date().toISOString(),
  };
}
