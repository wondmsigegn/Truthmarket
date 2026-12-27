import { Schema, model } from 'mongoose';

/**
 * One row = one anonymous visitor on one day (Ethiopian time). `v` is a one-way hash of IP + browser + day + a server secret,
 * so the raw IP is never stored and the same person cannot be followed from one day to the next. Rows expire after 400 days.
 */
const siteVisitSchema = new Schema({
  day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  v: { type: String, required: true, maxlength: 64 },
  /** tm-returning: true when that day's visitor had been to the site before (browser flag only, no id). */
  ret: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
siteVisitSchema.index({ day: 1, v: 1 }, { unique: true });
siteVisitSchema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 86_400 });

export const SiteVisit = model('SiteVisit', siteVisitSchema);
