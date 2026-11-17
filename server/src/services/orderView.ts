type Ref = { _id?: unknown } | string | { toString(): string } | null | undefined;
const idOf = (r: Ref): string => String(r && typeof r === 'object' && '_id' in r ? (r as { _id?: unknown })._id : r);

/**
 * What each person may see of an order. Money fields are split by role on the server:
 *  - the buyer sees one amount: the total they pay (no fee or commission lines, no rates);
 *  - the seller sees one amount: what they receive (no commission, no buyer total, no rates);
 *  - an admin sees everything.
 * Internal bookkeeping flags are admin-only.
 */
export function orderView<T extends Record<string, unknown>>(order: T, viewer: { id: string; role: string }): Record<string, unknown> {
  if (viewer.role === 'admin') return order;
  const out: Record<string, unknown> = { ...order };
  for (const k of ['ledgerPosted', 'ledgerVersion', 'paidETB', 'chapaReference', 'adminReviewReason']) delete out[k];
  // Provider ids and references stay server-side; the buyer sees the refund status and note only.
  const rf = order.refund as { status?: string; note?: string } | undefined;
  if (rf) out.refund = { status: rf.status, note: rf.note };
  const isSeller = idOf(order.seller as Ref) === viewer.id;
  const price = (order.priceETB as number | undefined) ?? 0;
  if (isSeller) {
    // The seller sees ONE figure: what they receive. Before the payment is confirmed it is derived from the rate copied onto the order.
    const rate = (order.commissionRate as number | undefined) ?? 0;
    const net = ((order.sellerEscrowETB as number | undefined) || 0) || price - Math.round((price * Math.round(rate * 10_000)) / 10_000);
    for (const k of ['buyerFeeRate', 'buyerFeeETB', 'buyerFeeFlat', 'totalETB', 'commissionRate', 'commissionETB', 'sellerEscrowETB', 'refund']) delete out[k];
    out.priceETB = net;
    out.sellerNetETB = net;
  } else {
    // The buyer sees ONE figure: the total they pay (listing price and service charge are not shown separately).
    const total = (order.totalETB as number | undefined) || price;
    for (const k of ['commissionRate', 'commissionETB', 'sellerEscrowETB', 'buyerFeeRate', 'buyerFeeETB', 'buyerFeeFlat']) delete out[k];
    out.priceETB = total;
    out.totalETB = total;
  }
  return out;
}
