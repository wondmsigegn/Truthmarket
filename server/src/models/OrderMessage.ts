import { InferSchemaType, Schema, model } from 'mongoose';

/** One message in the private conversation of an order (buyer, seller, and the support team when there is a dispute). Kept as evidence. */
const messageSchema = new Schema(
  {
    order: { type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, index: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** Who wrote it, fixed at write time so the history stays correct even if roles change. */
    from: { type: String, enum: ['buyer', 'seller', 'support'], required: true },
    text: { type: String, trim: true, required: true, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
messageSchema.index({ order: 1, createdAt: 1 });

export type OrderMessageDoc = InferSchemaType<typeof messageSchema>;
export const OrderMessage = model('OrderMessage', messageSchema);
