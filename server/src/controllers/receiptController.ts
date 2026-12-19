import { Request, Response } from 'express';
import { Types, isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { PaymentReceipt } from '../models/PaymentReceipt';
import { audit } from '../services/audit';
import { deleteImage, loadImage, sniffImage, storeImage } from '../services/kycCrypto';
import { sendTelegramToAdmins } from '../services/notify';
import { manualPayOn, normalizeRef } from '../services/manualPay';
import { ApiError, asyncHandler } from '../utils/http';

const MAX_PER_ORDER = 3;
const MIN_BYTES = 2 * 1024;
const MAX_BYTES = 4 * 1024 * 1024;
/** Orders whose payment was not confirmed (or that were cancelled / need a refund). A confirmed Chapa payment needs no receipt. */
const ALLOWED = ['PENDING_PAYMENT', 'CANCELLED', 'REFUND_REQUIRED'];

const body = z.object({
  orderId: z.string(),
  imageDataUrl: z.string().max(6_000_000),
  reference: z.string().trim().max(60).optional(),
  note: z.string().trim().max(300).optional(),
  payerName: z.string().trim().max(80).optional(),
  payerPhone: z.string().trim().max(20).optional(),
  telegram: z.string().trim().max(60).optional(),
});

function parseReceipt(dataUrl: string): { bytes: Buffer; mime: 'image/jpeg' | 'image/png' } {
  const m = /^data:image\/(?:jpeg|jpg|png);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) throw new ApiError(400, 'Upload a JPEG or PNG screenshot of the receipt');
  const bytes = Buffer.from(m[1], 'base64');
  if (bytes.length < MIN_BYTES) throw new ApiError(400, 'The screenshot is too small to read. Send the whole receipt.');
  if (bytes.length > MAX_BYTES) throw new ApiError(413, 'The screenshot is too large. The limit is 4 MB.');
  const mime = sniffImage(bytes); // the real type from the first bytes; what the browser claims is ignored
  if (!mime) throw new ApiError(400, 'This file is not a real JPEG or PNG image');
  return { bytes, mime };
}

const meta = (r: { _id: unknown; reference?: string; note?: string; payerName?: string; payerPhone?: string; telegram?: string; bytes: number; createdAt?: Date }) => ({
  id: String(r._id), reference: r.reference ?? '', note: r.note ?? '', bytes: r.bytes, at: r.createdAt ?? null, payerName: r.payerName ?? '', payerPhone: r.payerPhone ?? '', telegram: r.telegram ?? '',
});

/** POST /api/receipts { orderId, imageDataUrl, reference?, note? } - only the buyer of that order; at most 3 per order. */
export const uploadReceipt = asyncHandler(async (req: Request, res: Response) => {
  const b = body.parse(req.body);
  if (!isValidObjectId(b.orderId)) throw new ApiError(400, 'Invalid order id');
  const order = await EscrowOrder.findById(b.orderId).select('buyer status txRef totalETB priceETB expiresAt').lean();
  if (!order || String(order.buyer) !== req.user!.id) throw new ApiError(404, 'Order not found');
  if (!ALLOWED.includes(order.status)) throw new ApiError(409, 'This order is already paid, so no receipt is needed. If something is wrong, open a dispute.');
  if ((await PaymentReceipt.countDocuments({ order: b.orderId })) >= MAX_PER_ORDER) throw new ApiError(409, `You can send up to ${MAX_PER_ORDER} receipts for one order`);

  if (manualPayOn()) {
    // Bank transfer: the transaction number is required and can be used for one order only.
    const ref = normalizeRef(b.reference ?? '');
    if (ref.length < 4) throw new ApiError(400, 'Type the transaction number from your bank or Telebirr message');
    if (await PaymentReceipt.exists({ reference: ref, order: { $ne: new Types.ObjectId(b.orderId) } })) throw new ApiError(409, 'This transaction number was already used for another order');
    b.reference = ref;
    const name = (b.payerName ?? '').replace(/\s+/g, ' ').trim();
    if (name.length < 3) throw new ApiError(400, 'Type the name of the person who sent the money');
    const digits = (b.payerPhone ?? '').replace(/[\s\-+()]/g, '');
    const pm = /^(?:251|0)?([79]\d{8})$/.exec(digits);
    if (!pm) throw new ApiError(400, 'Type the phone number you paid from, like 09xxxxxxxx');
    const tg = (b.telegram ?? '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '');
    if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(tg)) throw new ApiError(400, 'Type your Telegram username, like @name (5 to 32 letters, numbers or _)');
    b.payerName = name;
    b.payerPhone = '0' + pm[1];
    b.telegram = tg;
  }
  const { bytes, mime } = parseReceipt(b.imageDataUrl);
  const file = await storeImage(bytes, req.user!.id);
  let doc;
  try {
    doc = await PaymentReceipt.create({ order: b.orderId, buyer: req.user!.id, file, mime, bytes: bytes.length, reference: b.reference ?? '', note: b.note ?? '', payerName: b.payerName ?? '', payerPhone: b.payerPhone ?? '', telegram: b.telegram ?? '' });
  } catch (e) {
    await deleteImage(file); // no orphan file when the record could not be saved
    throw e;
  }
  const adminLink = (process.env.CLIENT_ORIGIN ?? '').split(',')[0]?.trim();
  void sendTelegramToAdmins(`🧾 Payment receipt received for order ${order.txRef} (${order.totalETB || order.priceETB} ETB, status ${order.status}). ${manualPayOn() ? 'Check your bank app, then confirm it in Admin > Receipts.' + (adminLink ? ' ' + adminLink + '/admin/receipts' : '') : 'Compare it with the Chapa dashboard.'}`).catch(() => undefined);
  if (manualPayOn() && order.status === 'PENDING_PAYMENT') {
    // The order must not expire while an administrator is checking the bank.
    const holdUntil = new Date(Date.now() + 72 * 3600 * 1000);
    if (!order.expiresAt || new Date(order.expiresAt).getTime() < holdUntil.getTime()) {
      await EscrowOrder.updateOne({ _id: b.orderId, status: 'PENDING_PAYMENT' }, { $set: { expiresAt: holdUntil } });
    }
  }
  res.status(201).json({ receipt: meta(doc) });
});

/** GET /api/receipts/order/:orderId - the buyer's own list (or an admin's). Details only, never the file name. */
export const listForOrder = asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  if (!isValidObjectId(orderId)) throw new ApiError(400, 'Invalid order id');
  const order = await EscrowOrder.findById(orderId).select('buyer').lean();
  if (!order || (String(order.buyer) !== req.user!.id && req.user!.role !== 'admin')) throw new ApiError(404, 'Order not found');
  const rows = await PaymentReceipt.find({ order: orderId }).sort({ createdAt: -1 }).lean();
  res.json({ items: rows.map(meta) });
});

/** GET /api/receipts/:id/image - the screenshot, for its buyer or an admin. Never cached; an admin opening it is written to the audit log. */
export const receiptImage = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid receipt id');
  const r = await PaymentReceipt.findById(id).select('+file buyer mime order').lean();
  if (!r || (String(r.buyer) !== req.user!.id && req.user!.role !== 'admin')) throw new ApiError(404, 'Receipt not found');
  const bytes = await loadImage(r.file, String(r.buyer));
  if (req.user!.role === 'admin') await audit(req, { action: 'receipt.view', targetType: 'order', targetId: r.order });
  res.setHeader('Content-Type', r.mime);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'inline');
  res.send(bytes);
});

/** GET /api/admin/receipts - newest first, with the order they belong to. */
export const adminListReceipts = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await PaymentReceipt.find({}).sort({ createdAt: -1 }).limit(100).populate('buyer', 'name phone').populate('order', 'txRef status totalETB priceETB').lean();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    items: rows.map((r) => {
      const o = r.order as unknown as { _id: unknown; txRef?: string; status?: string; totalETB?: number; priceETB?: number } | null;
      const u = r.buyer as unknown as { name?: string; phone?: string } | null;
      return { ...meta(r), order: o ? { id: String(o._id), txRef: o.txRef, status: o.status, totalETB: o.totalETB || o.priceETB } : null, buyer: u ? { name: u.name, phone: u.phone } : null };
    }),
  });
});
