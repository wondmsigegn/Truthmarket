import { Schema, model } from 'mongoose';

/** In-app notification (the bell). Written alongside the SMS for each order event; text is stored in both languages. */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    am: { type: String, required: true, maxlength: 400 },
    en: { type: String, required: true, maxlength: 400 },
    link: { type: String, maxlength: 80, default: '/orders' },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false },
);
schema.index({ user: 1, createdAt: -1 });
// Old notifications clean themselves up after 90 days.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

export const Notification = model('Notification', schema);
