import { computeBreakdown } from './money';
import type { Rates } from './settings';

type Viewer = { id?: string; role?: string } | undefined;
type Priced = { priceETB: number; sellerNetETB?: number | null; seller?: unknown };

const idOf = (r: unknown): string => String(r && typeof r === 'object' && '_id' in r ? (r as { _id?: unknown })._id : r);

/**
 * The listing price as THIS viewer sees it. The stored priceETB is the internal gross price. Nobody but an administrator ever receives it:
 *  - a buyer (or visitor) gets the single total they would pay, in priceETB;
 *  - the seller gets the amount they will receive, in priceETB;
 *  - an administrator gets the real gross price plus both figures.
 * No rate, no fee and no commission amount appears in any of these.
 */
export function shapeListingPrice<T extends Priced>(item: T, rates: Rates, viewer: Viewer): T {
  const b = computeBreakdown(item.priceETB, rates.sellerCommissionRate, rates.buyerFeeRate);
  if (viewer?.role === 'admin') return { ...item, buyerPriceETB: b.buyerTotalETB, sellerNetETB: item.sellerNetETB ?? b.sellerNetETB };
  const { sellerNetETB, ...rest } = item;
  const isOwner = !!viewer?.id && idOf(item.seller) === viewer.id;
  return { ...rest, priceETB: isOwner ? sellerNetETB ?? b.sellerNetETB : b.buyerTotalETB } as unknown as T;
}
