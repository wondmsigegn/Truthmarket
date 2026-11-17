import { InferSchemaType, Schema, model } from 'mongoose';

/** A buyer's rating of a seller. One per order, and only the buyer of a COMPLETED order can write it, so reviews cannot be faked. */
const reviewSchema = new Schema(
  {
    order: { type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, unique: true },
    listing: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    seller: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, maxlength: 500, default: '' },
  },
  { timestamps: true },
);
reviewSchema.index({ seller: 1, createdAt: -1 });

export type ReviewDoc = InferSchemaType<typeof reviewSchema>;
export const Review = model('Review', reviewSchema);
