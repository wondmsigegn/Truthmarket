import { InferSchemaType, Schema, model } from 'mongoose';

/**
 * A buyer's screenshot of a bank / Telebirr receipt, sent when a payment looks stuck. It is evidence for an admin to compare with
 * the Chapa dashboard: it NEVER marks an order as paid (only Chapa's verified confirmation does). The image itself is an encrypted
 * file on disk; only its name is kept here, and that name is never sent to a browser.
 */
const receiptSchema = new Schema(
  {
    order: { type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, index: true },
    buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    file: { type: String, required: true, select: false },
    mime: { type: String, enum: ['image/jpeg', 'image/png'], required: true },
    bytes: { type: Number, required: true },
    /** Transaction number typed by the buyer (from the bank / Telebirr message). */
    reference: { type: String, trim: true, maxlength: 60, default: '' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    /** tm-payer: who sent the money, as typed by the buyer (bank-transfer mode). The administrator compares it with the bank message. */
    payerName: { type: String, trim: true, maxlength: 80, default: '' },
    payerPhone: { type: String, trim: true, maxlength: 20, default: '' },
    telegram: { type: String, trim: true, maxlength: 40, default: '' },
  },
  { timestamps: true },
);
receiptSchema.index({ createdAt: -1 });

export type ReceiptDoc = InferSchemaType<typeof receiptSchema>;
export const PaymentReceipt = model('PaymentReceipt', receiptSchema);
