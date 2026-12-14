import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { audit } from '../services/audit';
import { ApiError, asyncHandler } from '../utils/http';

/*
 * Admin refund management. The DECISION to refund is made elsewhere (Refund buyer on an order, or a dispute ruling) and sets the order
 * to REFUNDED. This page shows where the MONEY stands: what still needs a decision, what still has to be sent back to the buyer, and what is done.
 * Nothing here moves money. "Mark as returned" is an administrator's written statement that they sent it (audited), and it is refused
 * while the payment provider's own automatic refund is in flight, so the buyer can never be paid twice.
 */
const FILTERS = {
  decide: { status: 'REFUND_REQUIRED' },
  return: { status: 'REFUNDED', 'refund.status': { $ne: 'refunded' } },
  done: { status: 'REFUNDED', 'refund.status': 'refunded' },
} as const;

/** GET /api/admin/refunds?tab=decide|return|done */
export const listRefunds = asyncHandler(async (req: Request, res: Response) => {
  const tab = (['decide', 'return', 'done'] as const).find((t) => t === req.query.tab) ?? 'return';
  const [decide, ret, done, rows] = await Promise.all([
    EscrowOrder.countDocuments(FILTERS.decide),
    EscrowOrder.countDocuments(FILTERS.return),
    EscrowOrder.countDocuments(FILTERS.done),
    EscrowOrder.find(FILTERS[tab]).sort({ updatedAt: -1 }).limit(50)
      .populate('listing', 'title handle platform').populate('buyer', 'name phone').lean(),
  ]);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    counts: { decide, return: ret, done },
    items: rows.map((o) => ({
      id: String(o._id),
      listing: o.listing as unknown as { title?: string; handle?: string; platform?: string } | null,
      buyer: o.buyer as unknown as { name?: string; phone?: string } | null,
      status: o.status,
      amountETB: o.paidETB || o.totalETB || o.priceETB,
      totalETB: o.totalETB,
      paidETB: o.paidETB,
      refund: o.refund ? { status: o.refund.status, note: o.refund.note, at: o.refund.at } : null,
      updatedAt: (o as unknown as { updatedAt?: Date }).updatedAt,
    })),
  });
});

const returnedSchema = z.object({ note: z.string().trim().min(5, 'Write a short note (at least 5 characters), for example how and when you sent it').max(250) });

/** POST /api/admin/refunds/:id/returned  { note } */
export const markRefundReturned = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid order id');
  const { note } = returnedSchema.parse(req.body);
  const upd = await EscrowOrder.findOneAndUpdate(
    { _id: id, status: 'REFUNDED', 'refund.status': { $nin: ['refunded', 'requesting', 'queued'] } },
    { $set: { 'refund.status': 'refunded', 'refund.note': `Returned by hand: ${note}`.slice(0, 300), 'refund.at': new Date() } },
    { returnDocument: 'after' },
  );
  if (!upd) throw new ApiError(409, 'This refund is already marked as returned, or the payment provider is still handling it. Nothing was changed.');
  await audit(req, { action: 'refund.returned', targetType: 'order', targetId: id, summary: `Marked as returned by hand: ${note}` });
  res.json({ ok: true });
});
