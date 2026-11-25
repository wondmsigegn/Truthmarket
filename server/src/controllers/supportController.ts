import { Request, Response } from 'express';
import { isValidObjectId, Types } from 'mongoose';
import { z } from 'zod';
import { Notification } from '../models/Notification';
import { SupportMessage } from '../models/SupportMessage';
import { User } from '../models/User';
import { sendTelegramToAdmins } from '../services/notify';
import { ApiError, asyncHandler } from '../utils/http';

const MAX_PER_USER = 500;
const body = z.object({ text: z.string().trim().min(1).max(1000) });

const view = (m: { _id: unknown; from: string; text: string; createdAt?: Date }, mine: string) => ({
  id: String(m._id), from: m.from, mine: m.from === mine, text: m.text, at: m.createdAt ?? null,
});

async function lastN(userId: string) {
  const rows = await SupportMessage.find({ user: userId }).sort({ createdAt: -1 }).limit(200).lean();
  return rows.reverse();
}

/** GET /api/support/chat - the caller's own conversation with the team. Marks the team's replies as read. */
export const myChat = asyncHandler(async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const rows = await lastN(uid);
  await SupportMessage.updateMany({ user: uid, from: 'admin', readByUser: false }, { $set: { readByUser: true } });
  res.json({ items: rows.map((m) => view(m, 'user')) });
});

/** GET /api/support/unread - how many team replies the caller has not read yet. */
export const myUnread = asyncHandler(async (req: Request, res: Response) => {
  res.json({ unread: await SupportMessage.countDocuments({ user: req.user!.id, from: 'admin', readByUser: false }) });
});

/** POST /api/support/chat { text } - the caller writes to the team. */
export const sendMine = asyncHandler(async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const { text } = body.parse(req.body);
  if ((await SupportMessage.countDocuments({ user: uid })) >= MAX_PER_USER) throw new ApiError(409, 'This conversation is full. Please use Telegram.');
  const last = await SupportMessage.findOne({ user: uid }).sort({ createdAt: -1 }).select('from createdAt').lean();
  const m = await SupportMessage.create({ user: uid, sender: uid, from: 'user', text, readByUser: true });
  // Ping the team on Telegram at most once per 10 minutes of silence, so a long chat does not flood the admin chat.
  const quiet = !last || last.from === 'admin' || Date.now() - new Date(last.createdAt as Date).getTime() > 10 * 60_000;
  if (quiet) {
    const who = await User.findById(uid).select('name').lean();
    void sendTelegramToAdmins(`💬 New support message from ${who?.name ?? 'a user'}. Open Admin > Support.`);
  }
  res.status(201).json({ message: view(m, 'user') });
});

/** GET /api/admin/support/threads - one row per user, unread first. Admin only (guarded in adminRoutes). */
export const adminThreads = asyncHandler(async (_req: Request, res: Response) => {
  const rows = await SupportMessage.aggregate([
    { $sort: { createdAt: -1 } },
    { $group: {
        _id: '$user',
        lastText: { $first: '$text' },
        lastFrom: { $first: '$from' },
        lastAt: { $first: '$createdAt' },
        unread: { $sum: { $cond: [{ $and: [{ $eq: ['$from', 'user'] }, { $eq: ['$readByAdmin', false] }] }, 1, 0] } },
    } },
    { $sort: { unread: -1, lastAt: -1 } },
    { $limit: 100 },
  ]);
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) } }).select('name email').lean();
  const byId = new Map(users.map((u) => [String(u._id), u] as const));
  res.json({
    items: rows.map((r) => ({
      userId: String(r._id), name: byId.get(String(r._id))?.name ?? 'User', email: byId.get(String(r._id))?.email ?? '',
      lastText: String(r.lastText).slice(0, 120), lastFrom: r.lastFrom, lastAt: r.lastAt, unread: r.unread,
    })),
  });
});

function userIdOf(req: Request): string {
  const id = String(req.params.userId);
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid user id');
  return id;
}

/** GET /api/admin/support/threads/:userId - one conversation. Marks the user's messages as read. */
export const adminThread = asyncHandler(async (req: Request, res: Response) => {
  const id = userIdOf(req);
  const rows = await lastN(id);
  await SupportMessage.updateMany({ user: new Types.ObjectId(id), from: 'user', readByAdmin: false }, { $set: { readByAdmin: true } });
  const u = await User.findById(id).select('name email').lean();
  res.json({ user: u ? { name: u.name, email: u.email } : null, items: rows.map((m) => view(m, 'admin')) });
});

/** POST /api/admin/support/threads/:userId { text } - the team answers; the user gets a bell notification. */
export const adminReply = asyncHandler(async (req: Request, res: Response) => {
  const id = userIdOf(req);
  const { text } = body.parse(req.body);
  if (!(await User.exists({ _id: id }))) throw new ApiError(404, 'User not found');
  const m = await SupportMessage.create({ user: id, sender: req.user!.id, from: 'admin', text, readByAdmin: true });
  await Notification.create({ user: id, am: 'ከድጋፍ ቡድን አዲስ መልስ መጥቷል።', en: 'You have a new reply from support.', link: '/support' }).catch(() => undefined);
  res.status(201).json({ message: view(m, 'admin') });
});
