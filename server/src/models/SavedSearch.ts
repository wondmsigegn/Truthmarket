import { Schema, model } from 'mongoose';

/** tm-savedsearch: a buyer's saved alert. Any field left empty means "any". At most 5 per user (enforced in the controller). */
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    platform: { type: String, maxlength: 20 },
    /** tm-alertplatforms: several platforms in one alert (empty = any). The older single `platform` still works. */
    platforms: { type: [String], default: [] },
    category: { type: String, maxlength: 60 },
    minSubscribers: { type: Number, min: 0 },
    maxPriceETB: { type: Number, min: 0 },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

export const SavedSearch = model('SavedSearch', schema);
