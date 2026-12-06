import { InferSchemaType, Schema, model } from 'mongoose';

export const DISPUTE_REASONS = ['not_transferred', 'wrong_details', 'account_locked', 'recovered_by_seller', 'other'] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];

const messageSchema = new Schema(
  {
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['buyer', 'seller', 'admin'], required: true },
    text: { type: String, required: true, maxlength: 1000 },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** One dispute per order. While it is open the order is DISPUTED and the money stays locked; only an administrator can decide it. */
const disputeSchema = new Schema(
  {
    order: { type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, unique: true },
    opener: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, enum: DISPUTE_REASONS, required: true },
    description: { type: String, required: true, maxlength: 1000 },
    /** Links to screenshots or videos hosted elsewhere (Telegram, Drive, Imgur). http(s) only; files are not stored here. */
    evidenceLinks: { type: [String], default: [] },
    /** tm-evidencephotos: up to 4 small JPEG screenshots. Private: only read through the dispute endpoint by the two sides and admins. */
    evidenceCount: { type: Number, default: 0 },
    evidencePhotos: {
      type: [new Schema({ by: { type: Schema.Types.ObjectId, ref: 'User' }, role: { type: String, enum: ['buyer', 'seller', 'admin'] }, data: { type: Buffer }, at: { type: Date, default: Date.now } }, { _id: false })],
      default: [],
      select: false,
    },
    messages: { type: [messageSchema], default: [] },
    status: { type: String, enum: ['open', 'resolved_refund', 'resolved_release'], default: 'open' },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
    resolutionNote: { type: String, maxlength: 500 },
  },
  { timestamps: true },
);
disputeSchema.index({ status: 1, createdAt: -1 });

export type DisputeDoc = InferSchemaType<typeof disputeSchema>;
export const Dispute = model('Dispute', disputeSchema);
