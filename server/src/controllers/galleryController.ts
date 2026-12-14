import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { Listing } from '../models/Listing';
import { audit } from '../services/audit';
import { decodeJpegDataUrl } from '../services/photo';
import { ApiError, asyncHandler } from '../utils/http';

/* Extra listing pictures: up to 5 small JPEGs per listing, stored in the database next to the listing (they survive a redeploy). */
const MAX_PICTURES = 5;
const MAX_BYTES = 70_000; // the request body limit is 100 KB, so one picture per request

/** GET /api/listings/:id/gallery/:n - public for any listing that was not rejected. */
export const getGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const n = Number(req.params.n);
  if (!isValidObjectId(id) || !Number.isInteger(n) || n < 0 || n >= MAX_PICTURES) throw new ApiError(404, 'Picture not found');
  const l = await Listing.findById(id).select('+gallery status');
  const pic = (l as unknown as { gallery?: Buffer[] } | null)?.gallery?.[n];
  if (!l || l.status === 'rejected' || !pic) throw new ApiError(404, 'Picture not found');
  res.set({
    'Content-Type': 'image/jpeg',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'public, max-age=300',
  });
  res.send(Buffer.from(pic));
});

async function ownListing(req: Request) {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const l = await Listing.findById(id).select('seller status galleryCount').lean();
  if (!l) throw new ApiError(404, 'Listing not found');
  const isAdmin = req.user!.role === 'admin';
  if (String(l.seller) !== req.user!.id && !isAdmin) throw new ApiError(403, 'This is not your listing');
  if (l.status !== 'pending' && l.status !== 'active') throw new ApiError(409, 'Pictures can only be changed while the listing is waiting for approval or live');
  return { id, listing: l };
}

/** POST /api/listings/:id/gallery  { photoData: "data:image/jpeg;base64,..." } (owner or admin) */
export const addGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  const { id } = await ownListing(req);
  const buf = decodeJpegDataUrl(req.body?.photoData, MAX_BYTES);
  if (!buf) throw new ApiError(400, 'The picture must be a small JPEG. Try another picture.');
  const upd = await Listing.findOneAndUpdate(
    // tm-galleryfix: listings made before the gallery existed have no counter yet, and a missing field never matches $lt
    { _id: id, $or: [{ galleryCount: { $lt: MAX_PICTURES } }, { galleryCount: { $exists: false } }] },
    { $push: { gallery: buf }, $inc: { galleryCount: 1 } },
    { returnDocument: 'after', projection: { galleryCount: 1 } },
  ).lean();
  if (!upd) throw new ApiError(409, `A listing can have at most ${MAX_PICTURES} extra pictures`);
  await audit(req, { action: 'listing.gallery.add', targetType: 'listing', targetId: id });
  res.status(201).json({ galleryCount: upd.galleryCount });
});

/** DELETE /api/listings/:id/gallery/:n (owner or admin) */
export const removeGalleryPhoto = asyncHandler(async (req: Request, res: Response) => {
  const { id } = await ownListing(req);
  const n = Number(req.params.n);
  if (!Number.isInteger(n) || n < 0 || n >= MAX_PICTURES) throw new ApiError(404, 'Picture not found');
  const l = await Listing.findById(id).select('+gallery');
  const gallery = ((l as unknown as { gallery?: Buffer[] } | null)?.gallery ?? []).slice();
  if (!l || n >= gallery.length) throw new ApiError(404, 'Picture not found');
  gallery.splice(n, 1);
  await Listing.updateOne({ _id: id }, { $set: { gallery, galleryCount: gallery.length } });
  await audit(req, { action: 'listing.gallery.remove', targetType: 'listing', targetId: id });
  res.json({ galleryCount: gallery.length });
});
