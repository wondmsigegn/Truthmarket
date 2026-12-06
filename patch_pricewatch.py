from pathlib import Path
import re, sys
R = Path("/workspaces/Truthmarket")
ctl = R / "server/src/controllers/listingController.ts"
svc = R / "server/src/services/priceWatch.ts"
c = ctl.read_text(encoding="utf-8")
if "tm-pricewatch" in c or svc.exists():
    print("Already applied"); sys.exit(0)

# 1. find the listing page route used by the client, so the bell opens the right page
prefix = None
for f in (R / "client/src").rglob("*.tsx"):
    m = re.search(r"path=[\"']/(listings?)/:id[\"']", f.read_text(encoding="utf-8"))
    if m:
        prefix = m.group(1); break
link_base = ("/" + prefix + "/") if prefix else "/"
print("bell link:", link_base + ("<id>" if prefix else "(market home, no listing route found)"))

# 2. the service
svc.write_text('''import { Listing } from '../models/Listing';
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
const LINK_BASE = '__LINK_BASE__';

export async function notifyPriceDrop(listingId: unknown, oldPrice: number, newPrice: number): Promise<void> {
  try {
    if (!(oldPrice > 0) || !(newPrice < oldPrice)) return;
    const id = String(listingId);
    const now = Date.now();
    if (now - (lastSent.get(id) ?? 0) < COOLDOWN_MS) return;
    const l = await Listing.findById(listingId).select('status handle seller').lean();
    if (!l || l.status !== 'active') return;
    lastSent.set(id, now);
    const people = await User.find({ favorites: listingId, _id: { $ne: l.seller } }).select('_id').limit(500).lean();
    const h = String(l.handle ?? '').slice(0, 60) || 'a listing';
    const link = LINK_BASE === '/' ? '/' : LINK_BASE + id;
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
'''.replace('__LINK_BASE__', link_base), encoding="utf-8")

# 3. hook into the two places where a price can go down
def once(old, new):
    global c
    n = c.count(old)
    if n != 1:
        print("ANCHOR PROBLEM (%d):" % n, old[:80]); sys.exit(1)
    c = c.replace(old, new)

once("const l = await Listing.findById(id).select('seller status title').lean();",
     "const l = await Listing.findById(id).select('seller status title priceETB').lean(); // tm-pricewatch")
once("await audit(req, { action: 'listing.price', targetType: 'listing', targetId: id,",
     "if (l.status === 'active') void notifyPriceDrop(id, Number(l.priceETB ?? 0), gross);\n  await audit(req, { action: 'listing.price', targetType: 'listing', targetId: id,")
once("const changed: string[] = [];", "const changed: string[] = [];\n  let dropFrom = 0;")
once("if (gross !== l.priceETB) { l.priceETB = gross;", "if (gross !== l.priceETB) { dropFrom = l.priceETB; l.priceETB = gross;")
once("await audit(req, { action: 'listing.edit', targetType: 'listing', targetId: id,",
     "if (dropFrom > 0 && l.status === 'active') void notifyPriceDrop(id, dropFrom, l.priceETB);\n    await audit(req, { action: 'listing.edit', targetType: 'listing', targetId: id,")
c = "import { notifyPriceDrop } from '../services/priceWatch';\n" + c
ctl.write_text(c, encoding="utf-8")
print("OK: people who saved a listing are told (bell + Telegram) when its price goes down")
