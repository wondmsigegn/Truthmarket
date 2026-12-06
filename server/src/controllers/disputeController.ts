import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { DISPUTE_REASONS, Dispute } from '../models/Dispute';
import { EscrowOrder } from '../models/EscrowOrder';
import { User } from '../models/User';
import { audit } from '../services/audit';
import { decodeJpegDataUrl } from '../services/photo'; // tm-evidencephotos
import { addMessage, openDispute, resolveDispute } from '../services/disputeService';
import { ApiError, asyncHandler } from '../utils/http';

const link = z.string().trim().max(300).refine((u) => {
  try {
    const p = new URL(u).protocol;
    return p === 'https:' || p === 'http:';
  } catch {
    return false;
  }
}, 'Evidence links must start with http:// or https://');

const openBody = z.object({
  orderId: z.string(),
  reason: z.enum(DISPUTE_REASONS),
  description: z.string().trim().min(20, 'Describe the problem in at least 20 characters').max(1000),
  evidenceLinks: z.array(link).max(5).optional(),
});

function view(d: {
  _id: unknown; order: unknown; reason: string; description: string; evidenceLinks?: string[]; evidenceCount?: number; status: string;
  messages?: { by: unknown; role: string; text: string; at: Date }[]; resolutionNote?: string | null; resolvedAt?: Date | null; createdAt?: Date;
}) {
  return {
    id: String(d._id),
    orderId: String(d.order),
    reason: d.reason,
    description: d.description,
    evidenceLinks: d.evidenceLinks ?? [],
    photoCount: d.evidenceCount ?? 0,
    status: d.status,
    messages: (d.messages ?? []).map((m) => ({ role: m.role, text: m.text, at: m.at })),
    resolutionNote: d.resolutionNote ?? null,
    resolvedAt: d.resolvedAt ?? null,
    createdAt: d.createdAt ?? null,
  };
}

export const create = asyncHandler(async (req: Request, res: Response) => {
  const b = openBody.parse(req.body);
  if (!isValidObjectId(b.orderId)) throw new ApiError(400, 'Invalid order id');
  const d = await openDispute(b.orderId, req.user!.id, { reason: b.reason, description: b.description, evidenceLinks: b.evidenceLinks });
  res.status(201).json({ dispute: view(d.toObject ? d.toObject() : d) });
});

/** The buyer, the seller or an admin of that order can read it. Anyone else gets a 404 (no hint that it exists). */
export const forOrder = asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  if (!isValidObjectId(orderId)) throw new ApiError(400, 'Invalid order id');
  const order = await EscrowOrder.findById(orderId).select('buyer seller').lean();
  const uid = req.user!.id;
  if (!order || (String(order.buyer) !== uid && String(order.seller) !== uid && req.user!.role !== 'admin')) throw new ApiError(404, 'Dispute not found');
  const d = await Dispute.findOne({ order: orderId }).lean();
  res.json({ dispute: d ? view(d) : null });
});

export const message = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid dispute id');
  const { text } = z.object({ text: z.string().trim().min(1).max(1000) }).parse(req.body);
  const d = await addMessage(id, req.user!.id, req.user!.role === 'admin', text);
  res.json({ dispute: view(d!) });
});

// ---- administrator ----

export const adminList = asyncHandler(async (req: Request, res: Response) => {
  const status = z.enum(['open', 'resolved']).default('open').parse(req.query.status ?? 'open');
  const rows = await Dispute.find(status === 'open' ? { status: 'open' } : { status: { $ne: 'open' } }).sort({ createdAt: -1 }).limit(100).lean();
  const orders = await EscrowOrder.find({ _id: { $in: rows.map((r) => r.order) } }).populate('listing', 'title handle').lean();
  const byId = new Map(orders.map((o) => [String(o._id), o]));
  const people = await User.find({ _id: { $in: orders.flatMap((o) => [o.buyer, o.seller]) } }).select('name phone').lean();
  const p = new Map(people.map((u) => [String(u._id), u]));
  res.json({
    items: rows.map((d) => {
      const o = byId.get(String(d.order));
      const l = o?.listing as unknown as { title?: string; handle?: string } | null;
      return {
        ...view(d),
        order: o ? { status: o.status, priceETB: o.priceETB, totalETB: o.totalETB || o.priceETB, listing: l?.handle ?? l?.title ?? '' } : null,
        buyer: o ? { name: p.get(String(o.buyer))?.name ?? '', phone: p.get(String(o.buyer))?.phone ?? '' } : null,
        seller: o ? { name: p.get(String(o.seller))?.name ?? '', phone: p.get(String(o.seller))?.phone ?? '' } : null,
      };
    }),
  });
});

export const adminResolve = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid dispute id');
  const b = z.object({ decision: z.enum(['refund', 'release']), note: z.string().trim().min(10, 'Write a short reason (at least 10 characters)').max(500) }).parse(req.body);
  const d = await resolveDispute(id, req.user!.id, b.decision, b.note);
  await audit(req, { action: `dispute.${b.decision}`, targetType: 'dispute', targetId: id, summary: b.note });
  res.json({ dispute: view(d!) });
});

// ---- tm-evidencephotos ----
const MAX_EVIDENCE = 4;
const MAX_EVIDENCE_BYTES = 70_000; // the request body limit is 100 KB, so one picture per request

/** The buyer, the seller or an admin of that order. Anyone else gets a 404 (no hint that the dispute exists). */
async function participantDispute(req: Request) {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid dispute id');
  const d = await Dispute.findById(id).select('order status').lean();
  if (!d) throw new ApiError(404, 'Dispute not found');
  const order = await EscrowOrder.findById(d.order).select('buyer seller').lean();
  const uid = req.user!.id;
  const isAdmin = req.user!.role === 'admin';
  const role = !order ? null : String(order.buyer) === uid ? 'buyer' : String(order.seller) === uid ? 'seller' : isAdmin ? 'admin' : null;
  if (!role) throw new ApiError(404, 'Dispute not found');
  return { d, role, uid };
}

/** POST /api/disputes/:id/evidence { photoData } - one small JPEG, only while the dispute is open, at most 4 per dispute. */
export const addEvidence = asyncHandler(async (req: Request, res: Response) => {
  const { d, role, uid } = await participantDispute(req);
  if (d.status !== 'open') throw new ApiError(409, 'This dispute is already decided');
  const buf = decodeJpegDataUrl(req.body?.photoData, MAX_EVIDENCE_BYTES);
  if (!buf) throw new ApiError(400, 'The picture must be a small JPEG. Try another picture.');
  const r = await Dispute.updateOne(
    { _id: d._id, status: 'open', $or: [{ evidenceCount: { $exists: false } }, { evidenceCount: { $lt: MAX_EVIDENCE } }] },
    { $push: { evidencePhotos: { by: uid, role, data: buf, at: new Date() } }, $inc: { evidenceCount: 1 } },
  );
  if ((r.matchedCount ?? 0) !== 1) throw new ApiError(409, `Up to ${MAX_EVIDENCE} pictures per dispute`);
  res.status(201).json({ ok: true });
});

/** GET /api/disputes/:id/evidence - the pictures as data URLs (private: only the two sides and admins). */
export const getEvidence = asyncHandler(async (req: Request, res: Response) => {
  const { d } = await participantDispute(req);
  const full = await Dispute.findById(d._id).select('+evidencePhotos');
  const list = ((full as unknown as { evidencePhotos?: { role: string; data: Buffer }[] } | null)?.evidencePhotos ?? []);
  res.set({ 'Cache-Control': 'private, no-store' });
  res.json({ photos: list.map((p) => ({ role: p.role, src: 'data:image/jpeg;base64,' + Buffer.from(p.data).toString('base64') })) });
});
