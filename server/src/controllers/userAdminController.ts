import { Request, Response } from 'express';
import { FilterQuery, isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { KYC_STATUSES, User, UserAttrs } from '../models/User';
import { audit } from '../services/audit';
import { ApiError, asyncHandler } from '../utils/http';

/* Admin user management: find accounts, see their status, suspend or re-activate them. Every change is written to the audit log. */

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listQuery = z.object({
  search: z.string().trim().max(60).optional(),
  status: z.enum(['all', 'active', 'suspended']).default('all'),
  role: z.enum(['user', 'admin']).optional(),
  kyc: z.enum(KYC_STATUSES).optional(),
  sort: z.enum(['newest', 'oldest', 'name']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

/** GET /api/admin/users - one page of accounts (never any secret: no password hash, no ID number, no tokens). */
export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const q = listQuery.parse(req.query);
  const filter: FilterQuery<UserAttrs> = {};
  if (q.status === 'suspended') filter.suspended = true;
  if (q.status === 'active') filter.suspended = { $ne: true };
  if (q.role) filter.role = q.role;
  if (q.kyc) filter['kyc.status'] = q.kyc;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const sort: Record<string, 1 | -1> = q.sort === 'oldest' ? { createdAt: 1 } : q.sort === 'name' ? { name: 1 } : { createdAt: -1 };

  const [rows, total, all, suspended, verified] = await Promise.all([
    User.find(filter)
      .select('name email phone role kyc.status isVerified suspended suspendedAt suspendedReason completedSales createdAt')
      .sort(sort)
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
    User.countDocuments(filter),
    User.countDocuments({}),
    User.countDocuments({ suspended: true }),
    User.countDocuments({ isVerified: true }),
  ]);

  const ids = rows.map((u) => u._id);
  const [listingCounts, orderCounts] = await Promise.all([
    Listing.aggregate<{ _id: unknown; n: number }>([{ $match: { seller: { $in: ids } } }, { $group: { _id: '$seller', n: { $sum: 1 } } }]),
    EscrowOrder.aggregate<{ _id: unknown; n: number }>([{ $match: { buyer: { $in: ids } } }, { $group: { _id: '$buyer', n: { $sum: 1 } } }]),
  ]);
  const lc = new Map(listingCounts.map((r) => [String(r._id), r.n]));
  const oc = new Map(orderCounts.map((r) => [String(r._id), r.n]));

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    items: rows.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      kycStatus: u.kyc?.status ?? 'none',
      verified: !!u.isVerified,
      suspended: !!u.suspended,
      suspendedAt: u.suspendedAt ?? null,
      suspendedReason: u.suspendedReason ?? null,
      completedSales: u.completedSales ?? 0,
      listings: lc.get(String(u._id)) ?? 0,
      orders: oc.get(String(u._id)) ?? 0,
      createdAt: u.createdAt,
    })),
    total,
    page: q.page,
    pages: Math.max(1, Math.ceil(total / q.limit)),
    summary: { total: all, suspended, verified },
  });
});

const reasonBody = z.object({ reason: z.string().trim().max(200).optional() });

/**
 * POST /api/admin/users/:id/suspend { reason? }
 * The account cannot log in and every login token stops working at once. Live and waiting listings come off sale.
 * Open escrow orders are NOT touched (disputes and refunds handle those). An admin account cannot be suspended.
 */
export const suspendUser = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid user id');
  if (id === req.user!.id) throw new ApiError(400, 'You cannot suspend your own account');
  const { reason } = reasonBody.parse(req.body ?? {});
  const u = await User.findById(id).select('name role suspended').lean();
  if (!u) throw new ApiError(404, 'User not found');
  if (u.role === 'admin') throw new ApiError(400, 'An admin account cannot be suspended here');
  if (u.suspended) throw new ApiError(409, 'This account is already suspended');
  const now = new Date();
  await User.updateOne({ _id: id }, { $set: { suspended: true, suspendedAt: now, suspendedReason: reason || 'Suspended by an admin', tokensValidAfter: now } });
  const r = await Listing.updateMany(
    { seller: id, status: { $in: ['active', 'pending'] } },
    { $set: { status: 'rejected', rejectionReason: 'The seller account is suspended', featured: false }, $unset: { featuredAt: 1 } },
  );
  const hidden = (r as { modifiedCount?: number }).modifiedCount ?? 0;
  await audit(req, { action: 'user.suspend', targetType: 'user', targetId: id, summary: `${u.name}: ${reason || 'no reason given'} (${hidden} listing(s) taken off sale)` });
  res.json({ ok: true, hidden });
});

/** POST /api/admin/users/:id/activate - lets the person log in again. Their listings stay rejected until an admin re-opens them. */
export const activateUser = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid user id');
  const u = await User.findById(id).select('name suspended').lean();
  if (!u) throw new ApiError(404, 'User not found');
  if (!u.suspended) throw new ApiError(409, 'This account is not suspended');
  await User.updateOne({ _id: id }, { $set: { suspended: false }, $unset: { suspendedAt: 1, suspendedReason: 1 } });
  await audit(req, { action: 'user.activate', targetType: 'user', targetId: id, summary: `${u.name} can log in again` });
  res.json({ ok: true });
});
