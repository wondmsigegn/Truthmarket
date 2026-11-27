import express, { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Listing } from '../models/Listing';
import { requireAuth } from '../middleware/auth';
import { MAX_SCREENSHOT_BYTES, decodeJpegDataUrl } from '../services/photo';
import { ApiError, asyncHandler } from '../utils/http';

const router = Router();
// The screenshot arrives as a data URL, so this router has its own larger JSON limit. It is mounted before the global parser.
router.use(express.json({ limit: '400kb' }));

const upload = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? 'anonymous',
  message: { error: 'Too many uploads. Try again later.' },
});

const body = z.object({ data: z.string().max(360_000) });

/** POST /api/listing-screenshots/:id { data } - the seller adds the dashboard screenshot to their own listing. */
router.post('/:id', requireAuth, upload, asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const buf = decodeJpegDataUrl(body.parse(req.body).data, MAX_SCREENSHOT_BYTES);
  if (!buf) throw new ApiError(400, 'The screenshot must be a JPEG under 250 KB. Try another picture.');
  const r = await Listing.updateOne({ _id: id, seller: req.user!.id, status: { $in: ['pending', 'active'] } }, { $set: { screenshot: buf, hasScreenshot: true } });
  if (!(r.matchedCount ?? r.modifiedCount)) throw new ApiError(404, 'Listing not found');
  res.json({ ok: true });
}));

/** GET /api/listing-screenshots/:id - the owner and administrators only. */
router.get('/:id', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const l = await Listing.findById(id).select('+screenshot seller');
  const shot = (l as unknown as { screenshot?: Buffer } | null)?.screenshot;
  if (!l || !shot || (String(l.seller) !== req.user!.id && req.user!.role !== 'admin')) throw new ApiError(404, 'Screenshot not found');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ image: `data:image/jpeg;base64,${Buffer.from(shot).toString('base64')}` });
}));

export default router;
