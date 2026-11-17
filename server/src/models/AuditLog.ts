import { InferSchemaType, Schema, model } from 'mongoose';

/**
 * Append-only record of sensitive actions: who did what, to what, and when.
 * Rows are only ever inserted (there is no update or delete code path), and the admin API is read-only.
 */
const auditSchema = new Schema(
  {
    at: { type: Date, default: Date.now, index: true },
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: { type: String, maxlength: 10 },
    /** e.g. commission.update, kyc.approve, order.refund, dispute.resolve, withdrawal.paid, auth.2fa.enable */
    action: { type: String, required: true, maxlength: 60, index: true },
    targetType: { type: String, maxlength: 30 },
    targetId: { type: String, maxlength: 60 },
    summary: { type: String, maxlength: 400 },
    ip: { type: String, maxlength: 60 },
  },
  { timestamps: false },
);
auditSchema.index({ targetType: 1, targetId: 1, at: -1 });

export type AuditAttrs = InferSchemaType<typeof auditSchema>;
export const AuditLog = model('AuditLog', auditSchema);
