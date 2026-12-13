import { InferSchemaType, Schema, model } from 'mongoose';

export const ROLES = ['user', 'admin'] as const;

/**
 * none -> (submit ID) -> otp_pending -> (code from SMS) -> pending_review -> (admin) -> verified
 * rejected: an admin said no, the user may submit again. flagged: blocked automatically (phone mismatch, duplicate
 * identity, too many wrong codes) and only an admin can clear it.
 */
export const KYC_STATUSES = ['none', 'otp_pending', 'pending_review', 'verified', 'rejected', 'flagged'] as const;
export type KycStatus = (typeof KYC_STATUSES)[number];

const kycSchema = new Schema(
  {
    status: { type: String, enum: KYC_STATUSES, default: 'none' },
    fullNameOnId: { type: String, trim: true, maxlength: 120 },
    /** AES-256-GCM encrypted. Never returned by default and never sent to the browser except to an admin reviewing it. */
    idNumberEnc: { type: String, select: false },
    /** HMAC of the ID number, only used to spot the same ID on two accounts. The number cannot be read back from it. */
    idNumberHash: { type: String, select: false },
    idLast4: { type: String, maxlength: 4 },
    /** The phone number linked to the National ID, normalised to 09xxxxxxxx. Must equal the account phone. */
    idPhone: { type: String, maxlength: 20 },
    /** The ID photo itself is an encrypted file on disk; only its name and type are kept here. */
    image: {
      type: new Schema({ file: String, mime: String, bytes: Number }, { _id: false }),
      select: false,
    },
    otp: {
      hash: { type: String, select: false },
      salt: { type: String, select: false },
      expiresAt: Date,
      attempts: { type: Number, default: 0 },
      lastSentAt: Date,
      windowStart: Date,
      sendCount: { type: Number, default: 0 },
      verifiedAt: Date,
    },
    flags: {
      type: [new Schema({ code: String, note: String, at: Date }, { _id: false })],
      default: [],
    },
    submittedAt: Date,
    reviewedAt: Date,
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    rejectionReason: { type: String, maxlength: 300 },
    /** Who looked at or changed what (newest 50). */
    audit: {
      type: [new Schema({ action: String, by: Schema.Types.ObjectId, note: String, at: Date }, { _id: false })],
      default: [],
    },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'user' },
    /** True only while the National ID check is fully passed. Seller actions need it. */
    isVerified: { type: Boolean, default: false },
    /** Public "Verified seller" badge. Always kept equal to isVerified. */
    verifiedSeller: { type: Boolean, default: false },
    /** Set by an admin (POST /admin/users/:id/suspend): the account cannot log in and every login token stops working. */
    suspended: { type: Boolean, default: false },
    suspendedAt: { type: Date },
    suspendedReason: { type: String, maxlength: 200 },
    kyc: { type: kycSchema, default: () => ({}) },
    /** One-time code for a withdrawal, sent to the account phone. Hashed, 5 minute life, never returned. */
    payoutOtp: {
      type: new Schema({ hash: String, salt: String, expiresAt: Date, attempts: { type: Number, default: 0 }, lastSentAt: Date }, { _id: false }),
      select: false,
    },
    /** Short lock held while a withdrawal is being checked, so two parallel requests cannot spend the same balance. */
    /** Failed password attempts in a row, and the time until which logging in is paused after too many. */
    /** Two-step login. `twoFactorEnabled` is readable everywhere; the secret and recovery hashes are never selected unless asked for. */
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactor: {
      type: new Schema({ secretEnc: String, pendingSecretEnc: String, lastStep: { type: Number, default: 0 }, recoveryHashes: { type: [String], default: [] } }, { _id: false }),
      select: false,
    },
    /** Running totals of the ratings buyers gave this seller (set only by the review API). */
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    /** Password reset by SMS code (hashed, 10 minute life) and the moment the password last changed (older login tokens stop working). */
    passwordReset: {
      type: new Schema({ hash: String, salt: String, expiresAt: Date, attempts: { type: Number, default: 0 }, lastSentAt: Date }, { _id: false }),
      select: false,
    },
    passwordChangedAt: { type: Date },
    /** "Sign out everywhere": login tokens issued before this moment stop working. */
    tokensValidAfter: { type: Date },
    /** Public trust numbers: finished sales (set only when an order completes). */
    completedSales: { type: Number, default: 0 },
    /** Saved listings (newest last, at most 200). */
    favorites: { type: [Schema.Types.ObjectId], default: [] },
    /** Fingerprints of payout destinations this seller has used before (a new one holds the first withdrawal). */
    payoutAccountsSeen: { type: [new Schema({ fp: String, at: Date }, { _id: false })], default: [], select: false },
    loginFailures: { type: Number, default: 0, select: false },
    loginLockUntil: { type: Date, select: false },
    payoutLockUntil: { type: Date, select: false },
    /** Telegram bot (tm-tgbot): the chat this account gets alerts in, and a short-lived connect code (hashed). */
    /** tm-google: the Google account id (the token's `sub`) of a person who signed up with Google. */
    googleSub: { type: String, maxlength: 40, index: true, sparse: true }, // not unique: the email is already unique, and one Google account has one email
    telegramUsername: { type: String, trim: true, maxlength: 33 },
    telegramChatId: { type: String, maxlength: 30, index: true, sparse: true },
    telegramLink: { type: new Schema({ hash: String, expiresAt: Date }, { _id: false }), select: false },
  },
  { timestamps: true },
);

userSchema.index({ role: 1 });
userSchema.index({ phone: 1 });
userSchema.index({ 'kyc.status': 1, 'kyc.submittedAt': 1 });
userSchema.index({ 'kyc.idNumberHash': 1 }, { sparse: true });

export type UserAttrs = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
