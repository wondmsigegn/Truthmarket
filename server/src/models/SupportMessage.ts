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
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ user: 1, createdAt: 1 });

export const SupportMessage = model('SupportMessage', schema);
