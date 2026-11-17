import { Request, Response } from 'express';
import { z } from 'zod';
import { AuditLog } from '../models/AuditLog';
import { asyncHandler } from '../utils/http';

const q = z.object({
  action: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  before: z.string().datetime().optional(),
});

/** GET /api/admin/audit  (admin only, read-only) newest first, optional action prefix filter, cursor by time. */
export const listAudit = asyncHandler(async (req: Request, res: Response) => {
  const p = q.parse(req.query);
  const filter: Record<string, unknown> = {};
  if (p.action) filter.action = { $regex: `^${p.action.replace(/[^a-zA-Z0-9._-]/g, '')}` };
  if (p.before) filter.at = { $lt: new Date(p.before) };
  const rows = await AuditLog.find(filter).sort({ at: -1 }).limit(p.limit).populate('actor', 'name email').lean();
  res.json({
    entries: rows.map((r) => {
      const a = r.actor as unknown as { _id?: unknown; name?: string; email?: string } | null;
      return {
        id: String(r._id),
        at: r.at,
        action: r.action,
        actor: a?._id ? { id: String(a._id), name: a.name ?? '', email: a.email ?? '' } : null,
        actorRole: r.actorRole ?? null,
        targetType: r.targetType ?? null,
        targetId: r.targetId ?? null,
        summary: r.summary ?? '',
        ip: r.ip ?? null,
      };
    }),
    next: rows.length === p.limit ? rows[rows.length - 1].at : null,
  });
});
