import { Request, Response } from 'express';
import { z } from 'zod';
import { LedgerEntry } from '../models/LedgerEntry';
import { OwnerWithdrawal } from '../models/OwnerWithdrawal';
import { User } from '../models/User';
import { audit } from '../services/audit';
import { ApiError, asyncHandler } from '../utils/http';

const body = z.object({
  amountETB: z.number().int().min(1).max(100_000_000),
  reference: z.string().trim().min(4).max(80),
  note: z.string().trim().max(200).optional(),
});

/** Earned = commissions + buyer fees of COMPLETED sales (the combined revenue row). Refunds before completion never earned anything. */
async function figures() {
  const [earnedRows, withdrawnRows] = await Promise.all([
    LedgerEntry.aggregate<{ total: number }>([{ $match: { type: 'trustmedia_revenue' } }, { $group: { _id: null, total: { $sum: '$amountETB' } } }]),
    OwnerWithdrawal.aggregate<{ total: number }>([{ $match: { voidedAt: { $exists: false } } }, { $group: { _id: null, total: { $sum: '$amountETB' } } }]),
  ]);
  const earnedETB = earnedRows[0]?.total ?? 0;
  const withdrawnETB = withdrawnRows[0]?.total ?? 0;
  return { earnedETB, withdrawnETB, availableETB: Math.max(0, earnedETB - withdrawnETB) };
}

/** GET /api/admin/revenue/owner - earned profit, what was already taken out, what is left, and the history. Admin only. */
export const ownerEarnings = asyncHandler(async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const rows = await OwnerWithdrawal.find().sort({ createdAt: -1 }).limit(30).lean();
  const names = new Map((await User.find({ _id: { $in: rows.map((r) => r.admin) } }).select('name').lean()).map((u) => [String(u._id), u.name] as const));
  res.json({
    ...(await figures()),
    items: rows.map((r) => ({ id: String(r._id), amountETB: r.amountETB, reference: r.reference, note: r.note ?? '', at: r.createdAt, voided: !!r.voidedAt, voidReason: r.voidReason ?? '', by: names.get(String(r.admin)) ?? 'Admin' })),
  });
});

/** POST /api/admin/revenue/owner { amountETB, reference, note? } - record that the owner sent this much of the EARNED profit to themselves. */
export const recordOwnerWithdrawal = asyncHandler(async (req: Request, res: Response) => {
  const b = body.parse(req.body);
  const f = await figures();
  if (b.amountETB > f.availableETB) throw new ApiError(409, `Only ${f.availableETB} ETB of earned profit is available.`);
  const row = await OwnerWithdrawal.create({ admin: req.user!.id, amountETB: b.amountETB, reference: b.reference, note: b.note });
  await audit(req, { action: 'owner.withdrawal', targetType: 'revenue', targetId: row._id, summary: `${b.amountETB} ETB of earned profit recorded as withdrawn (ref ${b.reference})` });
  res.status(201).json({ ok: true, ...(await figures()) });
});

/** POST /api/admin/revenue/owner/:id/void { reason } - cancel a record made by mistake or as a test. It stays in the history and in the audit log. */
export const voidOwnerWithdrawal = asyncHandler(async (req: Request, res: Response) => {
  const { reason } = z.object({ reason: z.string().trim().min(3).max(200) }).parse(req.body); // tm-ownerundo
  const row = await OwnerWithdrawal.findOneAndUpdate({ _id: req.params.id, voidedAt: { $exists: false } }, { $set: { voidedAt: new Date(), voidReason: reason } });
  if (!row) throw new ApiError(404, 'Record not found or already cancelled');
  await audit(req, { action: 'owner.withdrawal.void', targetType: 'revenue', targetId: row._id, summary: `cancelled ${row.amountETB} ETB record (ref ${row.reference}): ${reason}` });
  res.json({ ok: true, ...(await figures()) });
});
