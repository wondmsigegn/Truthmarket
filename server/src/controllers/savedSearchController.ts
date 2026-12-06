import type { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { asyncHandler } from '../utils/http';
import { ApiError } from '../utils/http';
import { SavedSearch } from '../models/SavedSearch';
import { PLATFORMS } from '../models/Listing'; // tm-alertplatforms

const MAX_ALERTS = 5;
const num = z.preprocess((v) => (v === '' || v === undefined || v === null ? undefined : Number(v)), z.number().int().min(0).max(1_000_000_000).optional());
const text = (n: number) => z.preprocess((v) => (v === '' || v === null ? undefined : v), z.string().trim().max(n).optional());
const createSchema = z.object({
  platform: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.string().regex(/^[a-z_]{1,20}$/).optional()),
  platforms: z.preprocess((v) => (typeof v === 'string' && v ? v.split(',') : undefined), z.array(z.enum(PLATFORMS)).max(6).optional()).transform((a) => (a ? [...new Set(a)] : undefined)), // tm-alertplatforms
  category: text(60),
  minSubscribers: num,
  maxPriceETB: num,
});

/** GET /api/saved-searches - my alerts. */
export const listSavedSearches = asyncHandler(async (req: Request, res: Response) => {
  const items = await SavedSearch.find({ user: req.user!.id }).sort({ createdAt: -1 }).limit(MAX_ALERTS).lean();
  res.json({ items });
});

/** POST /api/saved-searches?platform=&category=&minSubscribers=&maxPriceETB= - at least one filter, at most 5 alerts per user. */
export const createSavedSearch = asyncHandler(async (req: Request, res: Response) => {
  const b = createSchema.parse(req.query);
  if (!b.platform && !(b.platforms && b.platforms.length) && !b.category && b.minSubscribers === undefined && b.maxPriceETB === undefined) {
    throw new ApiError(400, 'Choose at least one filter first');
  }
  if ((await SavedSearch.countDocuments({ user: req.user!.id })) >= MAX_ALERTS) {
    throw new ApiError(409, `You can keep up to ${MAX_ALERTS} alerts. Remove one first.`);
  }
  const doc = await SavedSearch.create({ user: req.user!.id, ...b });
  res.status(201).json({ item: doc });
});

/** DELETE /api/saved-searches/:id - only my own. */
export const deleteSavedSearch = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid id');
  await SavedSearch.deleteOne({ _id: id, user: req.user!.id });
  res.json({ ok: true });
});
