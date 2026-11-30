import { Schema, model } from 'mongoose';

/** In-app notification (the bell). Written alongside the SMS for each order event; text is stored in both languages. */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    am: { type: String, required: true, maxlength: 400 },
    en: { type: String, required: true, maxlength: 400 },
    link: { type: String, maxlength: 80, default: '/orders' },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);
schema.index({ user: 1, createdAt: -1 });
// Old notifications clean themselves up after 90 days.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

// tm-tgbot: every NEW bell message is also sent to the user's Telegram (only if they connected it). Never blocks the save.
schema.pre('save', function () { this.$locals.wasNew = this.isNew; });
schema.post('save', function (doc) {
  if (process.env.NODE_ENV === 'test' || !doc.$locals.wasNew) return;
  void import('../services/telegramBot').then((m) => m.pushNotification(String(doc.user), doc.am, doc.en, doc.link ?? '/orders')).catch(() => undefined);
});

export const Notification = model('Notification', schema);
