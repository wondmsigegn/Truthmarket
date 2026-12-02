import { Schema, model } from 'mongoose';

/**
 * A record that the owner took part of Truth Market's own EARNED profit out of the payment-provider balance.
 * It is bookkeeping only: this app never moves money. The money is sent by hand from the Chapa dashboard, then recorded here.
 * The owner's available profit is always (earned commissions + fees) - (sum of these records), never stored.
 */
const schema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountETB: { type: Number, required: true, min: 1, validate: Number.isInteger },
    /** Reference of the real transfer (Chapa / bank / Telebirr), so the record can be checked later. */
    reference: { type: String, required: true, trim: true, minlength: 4, maxlength: 80 },
    note: { type: String, trim: true, maxlength: 200 },
    /** tm-ownerundo: a cancelled record stays in the history but no longer counts. */
    voidedAt: { type: Date },
    voidReason: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ createdAt: -1 });

export const OwnerWithdrawal = model('OwnerWithdrawal', schema);
