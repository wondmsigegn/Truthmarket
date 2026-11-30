import { Request, Response } from 'express';
import { isValidObjectId, Types } from 'mongoose';
import { z } from 'zod';
import { EscrowOrder } from '../models/EscrowOrder';
import { Listing } from '../models/Listing';
import { Notification } from '../models/Notification';
import { SupportMessage } from '../models/SupportMessage';
import { User } from '../models/User';
import { audit } from '../services/audit';
import { sendTelegramToAdmins } from '../services/notify';
import { forwardSupportToAdmins } from '../services/telegramBot'; // tm-tgreply
import { sendSms } from '../services/sms';
import { ApiError, asyncHandler } from '../utils/http';

/* tm-support2: every message can say what it is about (a listing or the user's own order); the admin sees who wrote and whether the reply was seen. */

const MAX_PER_USER = 500;
const objectId = z.string().refine(isValidObjectId, 'Invalid id');
const userBody = z.object({ text: z.string().trim().min(1).max(1000), listing: objectId.optional(), order: objectId.optional() });
const adminBody = z.object({ text: z.string().trim().min(1).max(1000), sms: z.boolean().optional() });

interface Row {
  _id: unknown; from: string; text: string; createdAt?: Date; readByUser?: boolean; readByAdmin?: boolean;
  ctxKind?: string | null; ctxId?: unknown; ctxLabel?: string | null;
}

/** seen: shown only on the viewer's own bubbles. A team reply is "seen" once the user opened the chat; a user message once the team opened it. */
const view = (m: Row, mine: 'user' | 'admin') => ({
  id: String(m._id), from: m.from, mine: m.from === mine, text: m.text, at: m.createdAt ?? null,
  seen: m.from === mine ? (m.from === 'admin' ? !!m.readByUser : !!m.readByAdmin) : undefined,
  context: m.ctxKind && m.ctxLabel ? { kind: m.ctxKind, id: String(m.ctxId), label: m.ctxLabel } : null,
});

async function lastN(userId: string) {
  const rows = await SupportMessage.find({ user: userId }).sort({ createdAt: -1 }).limit(200).lean();
  return rows.reverse();
}

/** What the user says the message is about. A listing is public; an order counts only if the user is the buyer or the seller. Anything else is ignored. */
async function resolveContext(uid: string, b: { listing?: string; order?: string }): Promise<{ ctxKind?: 'listing' | 'order'; ctxId?: Types.ObjectId; ctxLabel?: string }> {
  if (b.order) {
    const o = await EscrowOrder.findOne({ _id: b.order, $or: [{ buyer: uid }, { seller: uid }] }).select('txRef listing').populate('listing', 'title').lean();
    if (o) {
      const title = (o.listing as unknown as { title?: string } | null)?.title;
      return { ctxKind: 'order', ctxId: o._id, ctxLabel: `Order ${String(o.txRef).slice(-8)}${title ? ` - ${title}` : ''}`.slice(0, 140) };
    }
  }
  if (b.listing) {
    const l = await Listing.findById(b.listing).select('title handle').lean();
    if (l) return { ctxKind: 'listing', ctxId: l._id, ctxLabel: `${l.title} (@${l.handle})`.slice(0, 140) };
  }
  return {};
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

/** POST /api/support/chat { text, listing?, order? } - the caller writes to the team. */
export const sendMine = asyncHandler(async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const b = userBody.parse(req.body);
  if ((await SupportMessage.countDocuments({ user: uid })) >= MAX_PER_USER) throw new ApiError(409, 'This conversation is full. Please use Telegram.');
  const last = await SupportMessage.findOne({ user: uid }).sort({ createdAt: -1 }).select('from createdAt').lean();
  const ctx = await resolveContext(uid, b);
  const m = await SupportMessage.create({ user: uid, sender: uid, from: 'user', text: b.text, readByUser: true, ...ctx });
  // Ping the team on Telegram at most once per 10 minutes of silence, so a long chat does not flood the admin chat.
  const quiet = true; // tm-tgforward: every message is forwarded to the team's Telegram, with its text
  if (quiet) {
    const who = await User.findById(uid).select('name').lean();
    void forwardSupportToAdmins(uid, who?.name ?? 'A user', ctx.ctxLabel, b.text).then((n) => (n ? undefined : sendTelegramToAdmins(`💬 ${who?.name ?? 'A user'}${ctx.ctxLabel ? ` (about ${ctx.ctxLabel})` : ''}:\n${b.text}`))).catch(() => undefined); // tm-tgreply
  }
  res.status(201).json({ message: view(m, 'user') });
});

/** GET /api/admin/support/threads - one row per user, unread first, with who they are and what they last wrote about. Admin only. */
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
  const ids = rows.map((r) => r._id);
  const [users, about] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('name email phone role isVerified').lean(),
    SupportMessage.aggregate<{ _id: unknown; kind: string; id: unknown; label: string }>([
      { $match: { user: { $in: ids }, ctxLabel: { $exists: true } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$user', kind: { $first: '$ctxKind' }, id: { $first: '$ctxId' }, label: { $first: '$ctxLabel' } } },
    ]),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), u] as const));
  const ab = new Map(about.map((a) => [String(a._id), a] as const));
  res.json({
    items: rows.map((r) => {
      const u = byId.get(String(r._id));
      const a = ab.get(String(r._id));
      return {
        userId: String(r._id), name: u?.name ?? 'User', email: u?.email ?? '', phone: u?.phone ?? '', verified: !!u?.isVerified, role: u?.role ?? 'user',
        lastText: String(r.lastText).slice(0, 120), lastFrom: r.lastFrom, lastAt: r.lastAt, unread: r.unread,
        about: a ? { kind: a.kind, id: String(a.id), label: a.label } : null,
      };
    }),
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
  const u = await User.findById(id).select('name email phone role isVerified').lean();
  res.json({ user: u ? { name: u.name, email: u.email, phone: u.phone, role: u.role, verified: !!u.isVerified } : null, items: rows.map((m) => view(m, 'admin')) });
});

/**
 * POST /api/admin/support/threads/:userId { text, sms? }
 * The team answers. The user always gets a bell notification and the reply waits in their chat (and shows "Seen" once opened).
 * With sms:true the user also gets a short text message, for someone who is not in the app. The text never contains the reply itself.
 */
export const adminReply = asyncHandler(async (req: Request, res: Response) => {
  const id = userIdOf(req);
  const { text, sms } = adminBody.parse(req.body);
  const target = await User.findById(id).select('phone').lean();
  if (!target) throw new ApiError(404, 'User not found');
  const m = await SupportMessage.create({ user: id, sender: req.user!.id, from: 'admin', text, readByAdmin: true });
  await Notification.create({ user: id, am: 'ከድጋፍ ቡድን አዲስ መልስ መጥቷል።', en: 'You have a new reply from support.', link: '/support' }).catch(() => undefined);
  let smsSent: boolean | undefined;
  if (sms) {
    try {
      await sendSms(target.phone, 'Truth Market: you have a new reply from support. Open the app and tap Chat with Admin.');
      smsSent = true;
    } catch {
      smsSent = false;
    }
  }
  await audit(req, { action: 'support.reply', targetType: 'user', targetId: id, summary: sms ? `reply (SMS ${smsSent ? 'sent' : 'failed'})` : 'reply' });
  res.status(201).json({ message: view(m, 'admin'), smsSent });
});
