import { Listing } from '../models/Listing';
import { Notification } from '../models/Notification';
import { User } from '../models/User';

/**
 * tm-pricewatch: tell the people who saved a listing (the heart) that its price went DOWN.
 *  - only a decrease, only while the listing is active, never for the seller himself;
 *  - the message has no amount (nothing can be shown wrongly); it opens the listing;
 *  - at most one message per listing every 6 hours (in memory), at most 500 people per change;
 *  - best effort: it never throws and never blocks the price change. In-app bell (+ Telegram if the user connected it).
 */
const COOLDOWN_MS = 6 * 3_600_000;
const lastSent = new Map<string, number>();
const LINK_BASE = '/listing/';

export async function notifyPriceDrop(listingId: unknown, oldPrice: number, newPrice: number): Promise<void> {
  try {
    if (!(oldPrice > 0) || !(newPrice < oldPrice)) return;
    const id = String(listingId);
    const now = Date.now();
    if (now - (lastSent.get(id) ?? 0) < COOLDOWN_MS) return;
    const l = await Listing.findById(listingId).select('status handle seller').lean();
    if (!l || l.status !== 'active') return;
    lastSent.set(id, now);
    const people = await User.find(<never>{ favorites: listingId, _id: { $ne: l.seller } }).select('_id').limit(500).lean();
    const h = String(l.handle ?? '').slice(0, 60) || 'a listing';
    const link = LINK_BASE + id;
    for (const p of people) {
      try {
        await Notification.create({
          user: p._id,
          am: `የዋጋ ቅናሽ! ያስቀመጡት ${h} ዋጋው ቀንሷል። አሁን ይመልከቱ።`,
          en: `Price drop! The price of ${h}, a listing you saved, went down. See it now.`,
          link,
        });
      } catch (e) {
        console.error('Price drop notification failed', (e as Error).message);
      }
    }
  } catch (e) {
    console.error('notifyPriceDrop failed', (e as Error).message);
  }
}
