import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { Listing } from '../models/Listing';
import { User } from '../models/User';
import { ApiError, asyncHandler } from '../utils/http';

const MAX_FAVORITES = 200;

/** GET /api/favorites -> { ids } (the heart buttons need only the ids; the "Saved" view uses GET /api/listings?saved=true). */
export const listFavorites = asyncHandler(async (req: Request, res: Response) => {
  const me = await User.findById(req.user!.id).select('favorites').lean();
  res.json({ ids: (me?.favorites ?? []).map(String) });
});

/** PUT /api/favorites/:id - idempotent. */
export const addFavorite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const exists = await Listing.exists({ _id: id, status: { $in: ['active', 'escrow', 'sold'] } });
  if (!exists) throw new ApiError(404, 'Listing not found');
  const me = await User.findById(req.user!.id).select('favorites').lean();
  const have = (me?.favorites ?? []).map(String);
  if (!have.includes(id) && have.length >= MAX_FAVORITES) throw new ApiError(409, `You can save up to ${MAX_FAVORITES} listings`);
  await User.updateOne({ _id: req.user!.id }, { $addToSet: { favorites: id } });
  res.json({ ok: true });
});

/** DELETE /api/favorites/:id - idempotent. */
export const removeFavorite = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  await User.updateOne({ _id: req.user!.id }, { $pull: { favorites: id } });
  res.json({ ok: true });
});
