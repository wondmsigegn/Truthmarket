import { Notification } from '../models/Notification';
import { SavedSearch } from '../models/SavedSearch';

/**
 * tm-savedsearch: a listing just went live -> tell the buyers whose saved alert matches it.
 *  - never the seller himself; one message per buyer per listing; at most 300 buyers;
 *  - the message has no price (nothing can be shown wrongly); it opens the listing;
 *  - the seller is never told who was notified;
 *  - best effort: it never throws and never blocks approval or creation.
 */
export async function notifySavedSearches(listing: unknown): Promise<void> {
  try {
    const l = listing as { _id?: unknown; seller?: unknown; platform?: string; category?: string; subscribers?: number; priceETB?: number; handle?: string };
    if (!l || !l._id) return;
    const subs = Number(l.subscribers ?? 0);
    const price = Number(l.priceETB ?? 0);
    const q = {
      user: { $ne: l.seller },
      $and: [
        { platform: { $in: [null, l.platform ?? null] } },
        { $or: [{ platforms: { $exists: false } }, { platforms: { $size: 0 } }, { platforms: l.platform ?? '' }] }, // tm-alertplatforms
        { category: { $in: [null, l.category ?? null] } },
        { $or: [{ minSubscribers: null }, { minSubscribers: { $lte: subs } }] },
        { $or: [{ maxPriceETB: null }, { maxPriceETB: { $gte: price } }] },
      ],
    };
    const rows = await SavedSearch.find(q as Record<string, unknown>).select('user').limit(300).lean();
    const users = new Set(rows.map((r) => String(r.user)));
    const h = String(l.handle ?? '').slice(0, 60) || 'a listing';
    const link = '/listing/' + String(l._id);
    for (const u of users) {
      try {
        await Notification.create({
          user: u,
          am: `አዲስ ዝርዝር ከፍለጋ ማንቂያዎ ጋር ይመሳሰላል፦ ${h}። ይመልከቱ።`,
          en: `A new listing matches your saved alert: ${h}. Take a look.`,
          link,
        });
      } catch (e) {
        console.error('Saved search notification failed', (e as Error).message);
      }
    }
  } catch (e) {
    console.error('notifySavedSearches failed', (e as Error).message);
  }
}
