import { InferSchemaType, Schema, model } from 'mongoose';

export const REPORT_REASONS = ['fake_metrics', 'not_owner', 'scam', 'stolen', 'illegal', 'other'] as const;
export const REPORT_STATUSES = ['open', 'dismissed', 'actioned'] as const;

/** A buyer's report of a suspicious listing. One report per person per listing. */
const reportSchema = new Schema(
  {
    listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: REPORT_STATUSES, default: 'open' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: Date,
  },
  { timestamps: true },
);
reportSchema.index({ listing: 1, reporter: 1 }, { unique: true });
reportSchema.index({ status: 1, createdAt: -1 });

export type ReportDoc = InferSchemaType<typeof reportSchema>;
export const Report = model('Report', reportSchema);
