import { Request, Response } from 'express';
import { Notification } from '../models/Notification';
import { asyncHandler } from '../utils/http';

/** GET /api/notifications  The caller's latest 30 and how many are unread. The user id always comes from the login token. */
export const list = asyncHandler(async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const [rows, unread] = await Promise.all([
    Notification.find({ user: uid }).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ user: uid, read: false }),
  ]);
  res.json({ unread, items: rows.map((n) => ({ id: String(n._id), am: n.am, en: n.en, link: n.link, read: n.read, at: n.createdAt })) });
});

/** POST /api/notifications/read  Marks the caller's notifications as read. */
export const markRead = asyncHandler(async (req: Request, res: Response) => {
  await Notification.updateMany({ user: req.user!.id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
});
