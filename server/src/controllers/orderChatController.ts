import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { OrderMessage } from '../models/OrderMessage';
import { Notification } from '../models/Notification';
import { ApiError, asyncHandler } from '../utils/http';
import { findOffPlatform } from '../utils/offPlatform';

const MAX_PER_ORDER = 300;
/** Writing is open only while the deal is live. After it ends the conversation stays readable as a record. */
const WRITABLE = ['FUNDS_HELD_IN_ESCROW', 'TRANSFERRED', 'DISPUTED'];
const READABLE = [...WRITABLE, 'COMPLETED', 'REFUNDED', 'REFUND_REQUIRED'];

const body = z.object({ text: z.string().trim().min(1).max(1000) });

async function access(req: Request) {
  const id = String(req.params.orderId);
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid order id');
  const o = await EscrowOrder.findById(id).select('buyer seller status').lean();
  const uid = req.user!.id;
  const side = !o ? null : String(o.buyer) === uid ? 'buyer' : String(o.seller) === uid ? 'seller' : req.user!.role === 'admin' ? 'support' : null;
  if (!o || !side) throw new ApiError(404, 'Order not found'); // a stranger learns nothing, not even that the order exists
  return { o, side, id } as const;
}

const view = (m: { _id: unknown; from: string; text: string; createdAt?: Date }, mine: string) => ({ id: String(m._id), from: m.from, mine: m.from === mine, text: m.text, at: m.createdAt ?? null });

/** GET /api/orders/:orderId/chat - the buyer, the seller and admins. */
export const listChat = asyncHandler(async (req: Request, res: Response) => {
  const { o, side, id } = await access(req);
  if (!READABLE.includes(o.status)) return res.json({ items: [], canWrite: false });
  const rows = await OrderMessage.find({ order: id }).sort({ createdAt: 1 }).limit(MAX_PER_ORDER).lean();
  const canWrite = WRITABLE.includes(o.status) && (side !== 'support' || o.status === 'DISPUTED');
  res.json({ items: rows.map((m) => view(m, side)), canWrite });
});

/** POST /api/orders/:orderId/chat { text } - buyer or seller while the deal is live; support only inside a dispute. */
export const sendChat = asyncHandler(async (req: Request, res: Response) => {
  const { o, side, id } = await access(req);
  const { text } = body.parse(req.body);
  if (!WRITABLE.includes(o.status)) throw new ApiError(409, 'This conversation is closed. It opens once the payment is confirmed.');
  if (side === 'support' && o.status !== 'DISPUTED') throw new ApiError(403, 'Support can write only inside a dispute');
  if ((await OrderMessage.countDocuments({ order: id })) >= MAX_PER_ORDER) throw new ApiError(409, 'This conversation is full. Contact support.');
  if (findOffPlatform(text)) throw new ApiError(422, 'For your safety, phone numbers, account numbers, links and e-mail addresses are not allowed in messages. Keep the whole deal on Truth Market: paying outside removes your protection.');
  const m = await OrderMessage.create({ order: id, sender: req.user!.id, from: side, text });
  // chat.notify: tell the other side (bell on the app). One unread bell per order is enough, so a long chat does not spam.
  const am = 'በትዕዛዝዎ ውስጥ አዲስ መልእክት መጥቷል።';
  const en = 'You have a new message about your order.';
  const to = side === 'buyer' ? [o.seller] : side === 'seller' ? [o.buyer] : [o.buyer, o.seller];
  for (const user of to) {
    const pending = await Notification.exists({ user, read: false, en, link: '/orders' }).catch(() => null);
    if (!pending) await Notification.create({ user, am, en, link: '/orders' }).catch(() => undefined);
  }
  res.status(201).json({ message: view(m, side) });
});
