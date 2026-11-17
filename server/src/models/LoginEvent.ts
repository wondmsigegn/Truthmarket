import { Schema, model } from 'mongoose';

/** Recent sign-in activity shown to the account owner. Kept 90 days, then removed by the database itself (TTL index). */
const loginEventSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  at: { type: Date, default: Date.now },
  kind: { type: String, enum: ['login', 'failed', 'password_reset', 'password_change', 'signout_all'], required: true },
  ip: { type: String, maxlength: 60 },
  /** Short device description made from the User-Agent (never the raw header). */
  device: { type: String, maxlength: 60 },
});
loginEventSchema.index({ user: 1, at: -1 });
loginEventSchema.index({ at: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

export const LoginEvent = model('LoginEvent', loginEventSchema);
