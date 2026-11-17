import { Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { Listing } from '../models/Listing';
import { User } from '../models/User';
import { audit } from '../services/audit';
import { flagUser } from '../services/kycService';
import { ApiError, asyncHandler } from '../utils/http';

/**
 * POST /api/admin/sellers/:id/suspend
 * The kill switch for auto-approval: blocks the seller (they cannot list or hand over) and takes every live listing
 * of theirs off sale at once. Open escrow orders are NOT touched; disputes handle those.
 */
export const suspendSeller = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid user id');
  const u = await User.findById(id).select('role').lean();
  if (!u) throw new ApiError(404, 'User not found');
  if (u.role === 'admin') throw new ApiError(400, 'An admin account cannot be suspended here');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  await flagUser(id, 'admin_suspended', reason || 'Suspended by an admin');
  const r = await Listing.updateMany({ seller: id, status: 'active' }, { $set: { status: 'rejected' } });
  await audit(req, { action: 'seller.suspend', targetType: 'user', targetId: id, summary: reason || undefined });
  res.json({ ok: true, hidden: (r as { modifiedCount?: number }).modifiedCount ?? 0 });
});
