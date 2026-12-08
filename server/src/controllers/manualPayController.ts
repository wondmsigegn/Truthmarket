// tm-manualpay
import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { audit } from '../services/audit';
import { cancelUnpaid, settleManual } from '../services/escrowService';
import { manualInstructions, manualPayOn, normalizeRef } from '../services/manualPay';
import { ApiError, asyncHandler } from '../utils/http';

const confirmBody = z.object({ reference: z.string().trim().min(4).max(60), amountETB: z.number().positive() });

function adminOnly(req: Request) {
  if (req.user?.role !== 'admin') throw new ApiError(403, 'Administrators only');
}

/** GET /api/manual-pay/status - is manual payment mode on? (no secrets) */
export const manualStatus = (_req: Request, res: Response) => { res.json({ on: manualPayOn() }); };

/** GET /api/manual-pay/order/:id - only the buyer of a pending manual order: where to send the money, the exact amount and the payment code. */
export const manualOrderInfo = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!manualPayOn() || !isValidObjectId(id)) throw new ApiError(404, 'Not found');
  const o = await EscrowOrder.findById(id).select('buyer status paymentMethod txRef totalETB priceETB').lean();
  if (!o || String(o.buyer) !== req.user!.id || o.paymentMethod !== 'manual' || o.status !== 'PENDING_PAYMENT') throw new ApiError(404, 'Not found');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ instructions: manualInstructions(), totalETB: o.totalETB || o.priceETB, txRef: o.txRef });
});

/** POST /api/admin/manual-pay/:id/confirm { reference, amountETB } - the administrator saw the money in the bank. Exact amount, one use per transaction number. */
export const confirmManual = asyncHandler(async (req: Request, res: Response) => {
  adminOnly(req);
  const { id } = req.params;
  if (!manualPayOn()) throw new ApiError(409, 'Manual payment mode is off');
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid order id');
  const b = confirmBody.parse(req.body);
  const ref = normalizeRef(b.reference);
  if (ref.length < 4) throw new ApiError(400, 'Type the transaction number');
  const o = await EscrowOrder.findById(id).select('status paymentMethod totalETB priceETB').lean();
  if (!o) throw new ApiError(404, 'Order not found');
  if (o.paymentMethod !== 'manual') throw new ApiError(409, 'This order was not a manual payment order');
  if (o.status !== 'PENDING_PAYMENT') throw new ApiError(409, `This order is already ${o.status}`);
  const expected = o.totalETB || o.priceETB;
  if (Math.abs(b.amountETB - expected) > 0.009) {
    throw new ApiError(409, `The amount does not match. Expected exactly ${expected} ETB. If the buyer sent a different amount, reject the order and return the money by hand.`);
  }
  if (await EscrowOrder.exists({ chapaReference: `MANUAL:${ref}`, _id: { $ne: id } })) throw new ApiError(409, 'This transaction number was already used for another order');
  const done = await settleManual(id, req.user!.id, ref, b.amountETB);
  if (!done || done.status !== 'FUNDS_HELD_IN_ESCROW') throw new ApiError(409, 'The order could not be confirmed. Reload and check its status.');
  await audit(req, { action: 'payment.manual_confirm', targetType: 'order', targetId: id, summary: `ref ${ref}, ${b.amountETB} ETB` });
  res.json({ ok: true, status: done.status });
});

/** POST /api/admin/manual-pay/:id/reject - no money found: the order is cancelled and the listing goes back on sale. */
export const rejectManual = asyncHandler(async (req: Request, res: Response) => {
  adminOnly(req);
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid order id');
  const o = await EscrowOrder.findById(id).select('status paymentMethod').lean();
  if (!o || o.paymentMethod !== 'manual') throw new ApiError(404, 'Order not found');
  if (o.status !== 'PENDING_PAYMENT') throw new ApiError(409, `This order is already ${o.status}`);
  const done = await cancelUnpaid(id, 'admin', req.user!.id, 'Bank payment not found');
  if (!done) throw new ApiError(409, 'The order could not be cancelled. Reload and check its status.');
  await audit(req, { action: 'payment.manual_reject', targetType: 'order', targetId: id });
  res.json({ ok: true });
});
