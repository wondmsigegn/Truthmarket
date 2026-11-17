import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { Review } from '../models/Review';
import { User } from '../models/User';
import { ApiError, asyncHandler } from '../utils/http';

const body = z.object({
  orderId: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

/** POST /api/reviews  Only the buyer of a COMPLETED order, once. The seller's running totals are updated with $inc. */
export const createReview = asyncHandler(async (req: Request, res: Response) => {
  const b = body.parse(req.body);
  if (!isValidObjectId(b.orderId)) throw new ApiError(400, 'Invalid order id');
  const order = await EscrowOrder.findById(b.orderId).lean();
  if (!order || String(order.buyer) !== req.user!.id) throw new ApiError(404, 'Order not found');
  if (order.status !== 'COMPLETED') throw new ApiError(409, 'You can rate the seller after the sale is completed');
  try {
    await Review.create({ order: order._id, listing: order.listing, seller: order.seller, buyer: order.buyer, rating: b.rating, comment: b.comment ?? '' });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new ApiError(409, 'You already rated this order');
    throw e;
  }
  await User.updateOne({ _id: order.seller }, { $inc: { ratingSum: b.rating, ratingCount: 1 } });
  res.status(201).json({ ok: true });
});

/** GET /api/reviews/order/:orderId  Has the buyer rated this order yet? (buyer only) */
export const mine = asyncHandler(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  if (!isValidObjectId(orderId)) throw new ApiError(400, 'Invalid order id');
  const r = await Review.findOne({ order: orderId, buyer: req.user!.id }).lean();
  res.json({ review: r ? { rating: r.rating, comment: r.comment } : null });
});

/** GET /api/reviews/seller/:id  Public: the average, the count and the latest comments. Buyers show as "First L." only. */
export const forSeller = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid seller id');
  const seller = await User.findById(id).select('name ratingSum ratingCount completedSales verifiedSeller createdAt').lean();
  if (!seller) throw new ApiError(404, 'Seller not found');
  const rows = await Review.find({ seller: id }).sort({ createdAt: -1 }).limit(20).populate('buyer', 'name').lean();
  const count = seller.ratingCount ?? 0;
  res.json({
    seller: { name: seller.name, verified: !!seller.verifiedSeller, completedSales: seller.completedSales ?? 0, memberSince: (seller as unknown as { createdAt?: Date }).createdAt ?? null },
    average: count ? Math.round(((seller.ratingSum ?? 0) / count) * 10) / 10 : null,
    count,
    reviews: rows.map((r) => {
      const [first = '', last = ''] = String((r.buyer as unknown as { name?: string })?.name ?? '').trim().split(/\s+/);
      return { rating: r.rating, comment: r.comment, at: (r as unknown as { createdAt?: Date }).createdAt ?? null, by: `${first} ${last ? last[0] + '.' : ''}`.trim() };
    }),
  });
});
