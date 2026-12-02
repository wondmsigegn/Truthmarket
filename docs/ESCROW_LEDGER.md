# ESCROW_LEDGER

_Generated from the source code on 2026-12-02. Contains no secret values._

## Honest note
A database ledger is bookkeeping. It is NOT regulated escrow or custody. Do not tell customers their funds are held by a licensed escrow agent unless a bank/payment-provider arrangement exists and Ethiopian regulation is confirmed.

## Rules (owner's standing rules)
- Money is never released by elapsed time alone.
- AUTO_PAYOUTS and AUTO_REFUNDS stay off; admin authorises settlement and refunds.
- Seller receives exactly the net price typed; buyer price = net + commission rules.
- Commission changes never alter orders already funded.

## Ledger (`server/src/models/LedgerEntry.ts`)
- enum `['credit', 'debit']`
- enum `['posted', 'pending', 'locked', 'released', 'refunded', 'reversed']`

## Escrow order (`server/src/models/EscrowOrder.ts`)
- enum `['requesting', 'queued', 'refunded', 'reversed', 'manual']`

## Payout entry (`server/src/models/PayoutEntry.ts`)

## Safety mechanisms found in code
- Mongo transactions: server/src/services/atomic.ts
- idempotency: server/src/controllers/escrowController.ts, server/src/controllers/favoriteController.ts
- audit log: server/src/controllers/adminRevenueController.ts, server/src/controllers/authController.ts, server/src/controllers/disputeController.ts, server/src/controllers/escrowController.ts, server/src/controllers/galleryController.ts, server/src/controllers/kycController.ts, server/src/controllers/listingController.ts, server/src/controllers/ownerEarningsController.ts
- ledger entries: server/src/controllers/ownerEarningsController.ts, server/src/models/LedgerEntry.ts, server/src/services/escrowService.ts, server/src/services/ledger.ts, server/src/services/payoutService.ts, server/src/services/revenueService.ts

## TO VERIFY (not yet proven by tests)
- Every completed order's ledger entries sum to zero / balance.
- No duplicate funding, payout or refund under repeated webhooks.
