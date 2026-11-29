import { Schema, model } from 'mongoose';

/** One message in the support conversation between a user and the Truth Market team. One thread per user. */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    from: { type: String, enum: ['user', 'admin'], required: true },
    text: { type: String, trim: true, required: true, maxlength: 1000 },
    readByAdmin: { type: Boolean, default: false },
    readByUser: { type: Boolean, default: false },
    /** What the user was writing about (a listing or one of their own orders), when they opened the chat from there. */
    ctxKind: { type: String, enum: ['listing', 'order'] },
    ctxId: { type: Schema.Types.ObjectId },
    ctxLabel: { type: String, maxlength: 140 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ user: 1, createdAt: 1 });

export const SupportMessage = model('SupportMessage', schema);
