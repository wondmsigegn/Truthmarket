# DATABASE_SCHEMA

_Generated from the source code on 2026-12-02. Contains no secret values._

MongoDB (Mongoose). Field lists are read from each model file; check the file for exact types.

## AuditLog

File: `server/src/models/AuditLog.ts`

| Field | Definition (start) |
|---|---|
| `at` | `{ type: Date, default: Date.now, index: true }` |
| `actor` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `actorRole` | `{ type: String, maxlength: 10 }` |
| `action` | `{ type: String, required: true, maxlength: 60, index: true }` |
| `targetType` | `{ type: String, maxlength: 30 }` |
| `targetId` | `{ type: String, maxlength: 60 }` |
| `summary` | `{ type: String, maxlength: 400 }` |
| `ip` | `{ type: String, maxlength: 60 }` |

Indexes:
- `{ targetType: 1, targetId: 1, at: -1 }`

## Dispute

File: `server/src/models/Dispute.ts`

| Field | Definition (start) |
|---|---|
| `by` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `role` | `{ type: String, enum: ['buyer', 'seller', 'admin'], required: true }` |
| `text` | `{ type: String, required: true, maxlength: 1000 }` |
| `at` | `{ type: Date, default: Date.now }` |

Indexes:
- `{ status: 1, createdAt: -1 }`

Enums:
- `['buyer', 'seller', 'admin']`
- `['open', 'resolved_refund', 'resolved_release']`

## EscrowOrder

File: `server/src/models/EscrowOrder.ts`

| Field | Definition (start) |
|---|---|
| `status` | `{ type: String, enum: ORDER_STATUSES, required: true }` |
| `at` | `{ type: Date, default: Date.now }` |
| `by` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `source` | `{ type: String, maxlength: 20 }` |
| `note` | `{ type: String, maxlength: 200 }` |

Indexes:
- `{ buyer: 1, createdAt: -1 }`
- `{ seller: 1, createdAt: -1 }`
- `{ listing: 1, status: 1 }`
- `{ status: 1, createdAt: -1 }`
- `{ status: 1, expiresAt: 1 }`
- `{ status: 1, inspectionEndsAt: 1 }`
- `{ status: 1, ledgerPosted: 1 }`
- `{ status: 1, ledgerVersion: 1 }`

Enums:
- `['requesting', 'queued', 'refunded', 'reversed', 'manual']`

## LedgerEntry

File: `server/src/models/LedgerEntry.ts`

| Field | Definition (start) |
|---|---|
| `order` | `{ type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true }` |
| `listing` | `{ type: Schema.Types.ObjectId, ref: 'Listing' }` |
| `seller` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `type` | `{ type: String, enum: LEDGER_TYPES, required: true }` |
| `account` | `{ type: String, enum: LEDGER_ACCOUNTS, required: true }` |
| `direction` | `{ type: String, enum: ['credit', 'debit'], required: true }` |
| `amountETB` | `{ type: Number, required: true, min: 0 }` |
| `status` | `{ type: String, enum: ['posted', 'pending', 'locked', 'released', 'ref` |
| `settledAt` | `Date` |

Indexes:
- `{ order: 1, type: 1 }, { unique: true }`
- `{ account: 1, status: 1 }`
- `{ seller: 1, status: 1 }`
- `{ type: 1, status: 1, settledAt: 1 }`
- `{ type: 1, createdAt: 1 }`

Enums:
- `['credit', 'debit']`
- `['posted', 'pending', 'locked', 'released', 'refunded', 'reversed']`

## Listing

File: `server/src/models/Listing.ts`

| Field | Definition (start) |
|---|---|
| `url` | `{ type: String, required: true, trim: true, lowercase: true, maxlength` |
| `siteType` | `{ type: String, enum: SITE_TYPES, required: true }` |
| `techStack` | `{` |
| `monthlyVisits` | `{ type: Number, required: true, min: 0, validate: Number.isInteger }` |
| `monthlyPageviews` | `{ type: Number, default: 0, min: 0, validate: Number.isInteger }` |
| `monthlyRevenue` | `{ type: Number, default: 0, min: 0 }` |
| `revenueCurrency` | `{ type: String, enum: REVENUE_CURRENCIES, default: 'ETB' }` |
| `monthlyRevenueETB` | `{ type: Number, default: 0, min: 0 }` |
| `domainAgeMonths` | `{ type: Number, default: 0, min: 0, max: 420 }` |
| `domainRegistrar` | `{ type: String, trim: true, maxlength: 60, default: '' }` |
| `hostingProvider` | `{ type: String, trim: true, maxlength: 60, default: '' }` |
| `hostingNotes` | `{ type: String, trim: true, maxlength: 500, default: '' }` |

Indexes:
- `{ handle: 'text', title: 'text', description: 'text', 'website.techStack': 'text' },
  { weights: { handle: 10`
- `{ status: 1, platform: 1, priceETB: 1 }`
- `{ status: 1, category: 1, createdAt: -1 }`
- `{ status: 1, createdAt: -1 }`
- `{ status: 1, subscribers: -1 }`
- `{ status: 1, engagementRate: -1 }`
- `{ status: 1, platform: 1, 'website.monthlyVisits': -1 }`
- `{ status: 1, platform: 1, 'website.monthlyRevenueETB': -1 }`
- `{ status: 1, 'website.siteType': 1 }`
- `{ status: 1, featured: -1, createdAt: -1 }`
- `{ seller: 1, status: 1 }`
- `{ platform: 1, handle: 1 }`

Enums:
- `['seller', 'platform']`

## LoginEvent

File: `server/src/models/LoginEvent.ts`

| Field | Definition (start) |
|---|---|
| `user` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `at` | `{ type: Date, default: Date.now }` |
| `kind` | `{ type: String, enum: ['login', 'failed', 'password_reset', 'password_` |
| `ip` | `{ type: String, maxlength: 60 }` |
| `device` | `{ type: String, maxlength: 60 }` |

Indexes:
- `{ user: 1, at: -1 }`
- `{ at: 1 }, { expireAfterSeconds: 90 * 24 * 3600 }`

Enums:
- `['login', 'failed', 'password_reset', 'password_change', 'signout_all']`

## Notification

File: `server/src/models/Notification.ts`

| Field | Definition (start) |
|---|---|
| `user` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true, index: tru` |
| `am` | `{ type: String, required: true, maxlength: 400 }` |
| `en` | `{ type: String, required: true, maxlength: 400 }` |
| `link` | `{ type: String, maxlength: 80, default: '/orders' }` |
| `read` | `{ type: Boolean, default: false }` |
| `createdAt` | `{ type: Date, default: Date.now }` |

Indexes:
- `{ user: 1, createdAt: -1 }`
- `{ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 }`

## OrderMessage

File: `server/src/models/OrderMessage.ts`

| Field | Definition (start) |
|---|---|
| `order` | `{ type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, ind` |
| `sender` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `from` | `{ type: String, enum: ['buyer', 'seller', 'support'], required: true }` |
| `text` | `{ type: String, trim: true, required: true, maxlength: 1000 }` |

Indexes:
- `{ order: 1, createdAt: 1 }`

Enums:
- `['buyer', 'seller', 'support']`

## OwnerWithdrawal

File: `server/src/models/OwnerWithdrawal.ts`

| Field | Definition (start) |
|---|---|
| `admin` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `amountETB` | `{ type: Number, required: true, min: 1, validate: Number.isInteger }` |
| `reference` | `{ type: String, required: true, trim: true, minlength: 4, maxlength: 8` |
| `note` | `{ type: String, trim: true, maxlength: 200 }` |
| `voidedAt` | `{ type: Date }` |
| `voidReason` | `{ type: String, trim: true, maxlength: 200 }` |

Indexes:
- `{ createdAt: -1 }`

## PaymentReceipt

File: `server/src/models/PaymentReceipt.ts`

| Field | Definition (start) |
|---|---|
| `order` | `{ type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, ind` |
| `buyer` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `file` | `{ type: String, required: true, select: false }` |
| `mime` | `{ type: String, enum: ['image/jpeg', 'image/png'], required: true }` |
| `bytes` | `{ type: Number, required: true }` |
| `reference` | `{ type: String, trim: true, maxlength: 60, default: '' }` |
| `note` | `{ type: String, trim: true, maxlength: 300, default: '' }` |

Indexes:
- `{ createdAt: -1 }`

Enums:
- `['image/jpeg', 'image/png']`

## PayoutEntry

File: `server/src/models/PayoutEntry.ts`

| Field | Definition (start) |
|---|---|
| `withdrawal` | `{ type: Schema.Types.ObjectId, ref: 'Withdrawal', required: true }` |
| `user` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `type` | `{ type: String, enum: PAYOUT_ENTRY_TYPES, required: true }` |
| `amountETB` | `{ type: Number, required: true, min: 1 }` |
| `reference` | `{ type: String, maxlength: 80 }` |
| `by` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |

Indexes:
- `{ withdrawal: 1, type: 1 }, { unique: true }`
- `{ type: 1, createdAt: 1 }`
- `{ user: 1, createdAt: -1 }`

## PlatformSettings

File: `server/src/models/PlatformSettings.ts`

| Field | Definition (start) |
|---|---|
| `_id` | `{ type: String, default: PLATFORM_SETTINGS_ID }` |
| `sellerCommissionBps` | `{ type: Number, required: true, min: 0, max: 5000 }` |
| `buyerFeeBps` | `{ type: Number, required: true, min: 0, max: 5000 }` |
| `updatedBy` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `history` | `{` |

## Report

File: `server/src/models/Report.ts`

| Field | Definition (start) |
|---|---|
| `listing` | `{ type: Schema.Types.ObjectId, ref: 'Listing', required: true }` |
| `reporter` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `reason` | `{ type: String, enum: REPORT_REASONS, required: true }` |
| `note` | `{ type: String, trim: true, maxlength: 500, default: '' }` |
| `status` | `{ type: String, enum: REPORT_STATUSES, default: 'open' }` |
| `decidedBy` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `decidedAt` | `Date` |

Indexes:
- `{ listing: 1, reporter: 1 }, { unique: true }`
- `{ status: 1, createdAt: -1 }`

## Review

File: `server/src/models/Review.ts`

| Field | Definition (start) |
|---|---|
| `order` | `{ type: Schema.Types.ObjectId, ref: 'EscrowOrder', required: true, uni` |
| `listing` | `{ type: Schema.Types.ObjectId, ref: 'Listing', required: true }` |
| `seller` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true, index: tru` |
| `buyer` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `rating` | `{ type: Number, required: true, min: 1, max: 5 }` |
| `comment` | `{ type: String, maxlength: 500, default: '' }` |

Indexes:
- `{ seller: 1, createdAt: -1 }`

## SiteVisit

File: `server/src/models/SiteVisit.ts`

| Field | Definition (start) |
|---|---|
| `day` | `{ type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }` |
| `v` | `{ type: String, required: true, maxlength: 64 }` |
| `createdAt` | `{ type: Date, default: Date.now }` |

Indexes:
- `{ day: 1, v: 1 }, { unique: true }`
- `{ createdAt: 1 }, { expireAfterSeconds: 400 * 86_400 }`

## SupportMessage

File: `server/src/models/SupportMessage.ts`

| Field | Definition (start) |
|---|---|
| `user` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true, index: tru` |
| `sender` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `from` | `{ type: String, enum: ['user', 'admin'], required: true }` |
| `text` | `{ type: String, trim: true, required: true, maxlength: 1000 }` |
| `readByAdmin` | `{ type: Boolean, default: false }` |
| `readByUser` | `{ type: Boolean, default: false }` |
| `ctxKind` | `{ type: String, enum: ['listing', 'order'] }` |
| `ctxId` | `{ type: Schema.Types.ObjectId }` |
| `ctxLabel` | `{ type: String, maxlength: 140 }` |

Indexes:
- `{ user: 1, createdAt: 1 }`

Enums:
- `['user', 'admin']`
- `['listing', 'order']`

## User

File: `server/src/models/User.ts`

| Field | Definition (start) |
|---|---|
| `status` | `{ type: String, enum: KYC_STATUSES, default: 'none' }` |
| `fullNameOnId` | `{ type: String, trim: true, maxlength: 120 }` |
| `idNumberEnc` | `{ type: String, select: false }` |
| `idNumberHash` | `{ type: String, select: false }` |
| `idLast4` | `{ type: String, maxlength: 4 }` |
| `idPhone` | `{ type: String, maxlength: 20 }` |
| `image` | `{` |
| `otp` | `{` |
| `flags` | `{` |
| `submittedAt` | `Date` |
| `reviewedAt` | `Date` |
| `reviewedBy` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `rejectionReason` | `{ type: String, maxlength: 300 }` |
| `audit` | `{` |

Indexes:
- `{ role: 1 }`
- `{ phone: 1 }`
- `{ 'kyc.status': 1, 'kyc.submittedAt': 1 }`
- `{ 'kyc.idNumberHash': 1 }, { sparse: true }`

## Withdrawal

File: `server/src/models/Withdrawal.ts`

| Field | Definition (start) |
|---|---|
| `user` | `{ type: Schema.Types.ObjectId, ref: 'User', required: true }` |
| `amountETB` | `{ type: Number, required: true, min: 1 }` |
| `method` | `{ type: String, enum: PAYOUT_METHODS, required: true }` |
| `accountName` | `{ type: String, required: true, trim: true, maxlength: 80 }` |
| `accountEnc` | `{ type: String, required: true, select: false }` |
| `accountLast4` | `{ type: String, required: true, maxlength: 4 }` |
| `status` | `{ type: String, enum: WITHDRAWAL_STATUSES, default: 'requested' }` |
| `paymentReference` | `{ type: String, maxlength: 80 }` |
| `rejectionReason` | `{ type: String, maxlength: 300 }` |
| `autoRef` | `{ type: String, maxlength: 60, index: { unique: true, sparse: true } }` |
| `autoStartedAt` | `Date` |
| `autoNote` | `{ type: String, maxlength: 300 }` |
| `holdUntil` | `Date` |
| `holdChecked` | `Boolean` |
| `decidedBy` | `{ type: Schema.Types.ObjectId, ref: 'User' }` |
| `decidedAt` | `Date` |

Indexes:
- `{ user: 1, createdAt: -1 }`
- `{ status: 1, createdAt: 1 }`

