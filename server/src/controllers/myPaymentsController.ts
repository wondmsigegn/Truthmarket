// tm-mypaid
import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { EscrowOrder } from '../models/EscrowOrder';
import { asyncHandler } from '../utils/http';

/** Only payments that were CONFIRMED (by Chapa or by an administrator who saw the money) count. Pending, cancelled and refunded orders do not. */
const CONFIRMED = ['FUNDS_HELD_IN_ESCROW', 'TRANSFERRED', 'DISPUTED', 'COMPLETED'];

/** GET /api/my-payments - what the signed-in buyer has paid. Scoped to the caller's own id on the server. */
export const myPayments = asyncHandler(async (req: Request, res: Response) => {
  const rows = await EscrowOrder.find({ buyer: new Types.ObjectId(req.user!.id), status: { $in: CONFIRMED as never } })
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('listing', 'title handle domain')
    .lean();
  const items = rows.map((o) => {
    const l = o.listing as unknown as { title?: string; handle?: string; domain?: string } | null;
    return {
      id: String(o._id),
      date: o.createdAt,
      listing: l?.title ?? l?.handle ?? l?.domain ?? '',
      status: o.status,
      amountETB: o.paidETB && o.paidETB > 0 ? o.paidETB : o.totalETB || o.priceETB,
    };
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ totalETB: items.reduce((a, x) => a + x.amountETB, 0), count: items.length, items: items.slice(0, 5) });
});
