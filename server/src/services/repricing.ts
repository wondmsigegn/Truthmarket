import { Listing } from '../models/Listing';
import { grossForNet } from './money';

/**
 * tm-reprice: when the seller commission rate changes, every OPEN listing (pending or active) that stores what its seller asked to receive
 * gets its internal price re-derived from that amount, so the seller still receives exactly what he typed. The price a buyer pays then
 * follows the new rates. Listings already in escrow or sold are never touched (their order copied the old rates).
 * Returns how many listings changed. Safe to run again: a listing already at the right price is skipped.
 */
export async function repriceListings(sellerCommissionRate: number): Promise<number> {
  const rows = await Listing.find({ status: { $in: ['pending', 'active'] }, sellerNetETB: { $gte: 1 } }).select('priceETB sellerNetETB').lean();
  const ops = [];
  for (const l of rows) {
    const gross = grossForNet(l.sellerNetETB as number, sellerCommissionRate);
    if (gross !== l.priceETB) {
      ops.push({ updateOne: { filter: { _id: l._id, status: { $in: ['pending', 'active'] }, priceETB: l.priceETB }, update: { $set: { priceETB: gross } } } });
    }
  }
  if (!ops.length) return 0;
  const r = await Listing.bulkWrite(ops as never);
  return r.modifiedCount;
}
