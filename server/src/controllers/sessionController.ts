import { Request, Response } from 'express';
import { LoginEvent } from '../models/LoginEvent';
import { User } from '../models/User';
import { signToken } from '../middleware/auth';
import { audit } from '../services/audit';
import { recordActivity } from '../services/loginActivity';
import { asyncHandler } from '../utils/http';

/** GET /api/auth/activity - the owner's last 20 sign-in events. */
export const activity = asyncHandler(async (req: Request, res: Response) => {
  const rows = await LoginEvent.find({ user: req.user!.id }).sort({ at: -1 }).limit(20).lean();
  res.json({ items: rows.map((r) => ({ id: String(r._id), at: r.at, kind: r.kind, ip: r.ip ?? null, device: r.device ?? null })) });
});

/** POST /api/auth/signout-all - ends every login (this device gets a fresh one). */
export const signOutEverywhere = asyncHandler(async (req: Request, res: Response) => {
  await User.updateOne({ _id: req.user!.id }, { $set: { tokensValidAfter: new Date() } });
  await recordActivity(req, req.user!.id, 'signout_all');
  await audit(req, { action: 'auth.signout_all', targetType: 'user', targetId: req.user!.id });
  res.json({ ok: true, token: signToken(req.user!.id) });
});
