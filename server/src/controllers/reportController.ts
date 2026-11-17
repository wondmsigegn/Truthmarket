import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder, OPEN_ORDER_STATUSES } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { REPORT_REASONS, Report } from '../models/Report';
import { config } from '../config';
import { audit } from '../services/audit';
import { sendTelegramToAdmins } from '../services/notify';
import { ApiError, asyncHandler } from '../utils/http';

/** POST /api/reports { listingId, reason, note? } - any logged-in user except the seller; one report per person per listing. */
export const createReport = asyncHandler(async (req: Request, res: Response) => {
  const b = z.object({ listingId: z.string(), reason: z.enum(REPORT_REASONS), note: z.string().trim().max(500).optional() }).parse(req.body);
  if (!isValidObjectId(b.listingId)) throw new ApiError(400, 'Invalid listing id');
  const listing = await Listing.findById(b.listingId).select('seller status title').lean();
  if (!listing || listing.status === 'rejected') throw new ApiError(404, 'Listing not found');
  if (String(listing.seller) === req.user!.id) throw new ApiError(400, 'You cannot report your own listing');
  try {
    await Report.create({ listing: b.listingId, reporter: req.user!.id, reason: b.reason, note: b.note ?? '' });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new ApiError(409, 'You already reported this listing. Thank you, we are looking at it.');
    throw e;
  }
  // Enough different people: take it off sale until an admin decides (never while an order is open: that order has its own process).
  const open = await Report.countDocuments({ listing: b.listingId, status: 'open' });
  let hidden = false;
  if (open >= config.reports.autoHideAt && listing.status === 'active') {
    const busy = await EscrowOrder.exists({ listing: b.listingId, status: { $in: OPEN_ORDER_STATUSES } });
    if (!busy) {
      const r = await Listing.updateOne({ _id: b.listingId, status: 'active' }, { $set: { status: 'pending' } });
      hidden = (r.modifiedCount ?? 0) === 1;
    }
  }
  void sendTelegramToAdmins(`🚩 Listing report (${open} open): "${listing.title}" ${hidden ? '— taken off sale until reviewed' : ''}`).catch(() => undefined);
  res.status(201).json({ ok: true });
});

/** GET /api/admin/reports?status=open - newest first, grouped per listing in the client. */
export const adminListReports = asyncHandler(async (req: Request, res: Response) => {
  const status = z.enum(['open', 'dismissed', 'actioned']).default('open').parse(req.query.status ?? 'open');
  const rows = await Report.find({ status }).sort({ createdAt: -1 }).limit(200).populate('listing', 'title platform handle status priceETB').populate('reporter', 'name').lean();
  res.json({
    items: rows.map((r) => {
      const l = r.listing as unknown as { _id: unknown; title: string; platform: string; handle: string; status: string; priceETB: number } | null;
      const u = r.reporter as unknown as { name?: string } | null;
      return {
        id: String(r._id), reason: r.reason, note: r.note, status: r.status, createdAt: r.createdAt, reporter: u?.name ?? 'user',
        listing: l ? { id: String(l._id), title: l.title, platform: l.platform, handle: l.handle, status: l.status, priceETB: l.priceETB } : null,
      };
    }),
  });
});

/**
 * POST /api/admin/reports/:id/resolve { action: 'dismiss' | 'remove' }
 * dismiss: this report was unfounded. An automatically hidden listing stays in the approval queue; the admin puts it back on sale with "Approve" there.
 * remove: the listing is rejected (blocked while an escrow order is open) and every open report on it is closed as actioned.
 */
export const adminResolveReport = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid report id');
  const b = z.object({ action: z.enum(['dismiss', 'remove']) }).parse(req.body);
  const report = await Report.findById(id).select('listing status').lean();
  if (!report) throw new ApiError(404, 'Report not found');
  if (report.status !== 'open') throw new ApiError(409, 'This report was already decided');
  const now = new Date();
  if (b.action === 'remove') {
    const busy = await EscrowOrder.exists({ listing: report.listing, status: { $in: OPEN_ORDER_STATUSES } });
    if (busy) throw new ApiError(409, 'This listing has an open escrow order. Resolve the order first.');
    await Listing.updateOne({ _id: report.listing, status: { $in: ['pending', 'active'] } }, { $set: { status: 'rejected', rejectionReason: 'Removed after reports from buyers' } });
    await Report.updateMany({ listing: report.listing, status: 'open' }, { $set: { status: 'actioned', decidedBy: req.user!.id, decidedAt: now } });
  } else {
    await Report.updateOne({ _id: id, status: 'open' }, { $set: { status: 'dismissed', decidedBy: req.user!.id, decidedAt: now } });
  }
  await audit(req, { action: `report.${b.action}`, targetType: 'listing', targetId: report.listing });
  res.json({ ok: true });
});
