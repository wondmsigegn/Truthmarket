import { Request } from 'express';
import { AuditLog } from '../models/AuditLog';

export interface AuditInput {
  action: string;
  targetType?: string;
  targetId?: unknown;
  summary?: string;
}

/**
 * Writes one audit row. Best effort by design: an audit failure is logged loudly but never blocks the action it describes
 * (a refund must not fail because the log write did). Secrets, ID numbers and card data never belong in `summary`.
 */
export async function audit(req: Pick<Request, 'user' | 'ip'> | { actorId: string; role?: string }, input: AuditInput): Promise<void> {
  try {
    const actor = ('actorId' in req ? req.actorId : req.user?.id) || undefined; // empty = done by the system itself
    const role = 'actorId' in req ? req.role : req.user?.role;
    await AuditLog.create({
      actor,
      actorRole: role,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId === undefined ? undefined : String(input.targetId),
      summary: input.summary?.slice(0, 400),
      ip: 'ip' in req ? req.ip : undefined,
    });
  } catch (e) {
    console.error('AUDIT WRITE FAILED', input.action, (e as Error).message);
  }
}
