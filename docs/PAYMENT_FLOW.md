# PAYMENT_FLOW

_Generated from the source code on 2026-12-02. Contains no secret values._

Provider: Chapa (currently TEST mode). A live Chapa key is refused unless ENABLE_LIVE_PAYMENTS=true (see config.ts).

## Steps
1. Buyer starts checkout -> server creates an order and a unique transaction reference (tx_ref) and asks Chapa for a hosted checkout URL.
2. Buyer pays on Chapa's page.
3. Chapa calls the webhook (`/api/webhook/chapa`) and/or the buyer returns to `/checkout/return`.
4. The SERVER verifies the payment with Chapa (never trusts the browser) and matches reference, amount and currency before marking the order funded.
5. Seller hands over; buyer inspects; admin-controlled release / refund.

## Functions found
- `server/src/services/chapa.ts`: initializeTransaction, verifyTransaction, verifyWebhookSignature, listBanks, resolveBankCode, initiateTransfer, verifyTransfer, initiateRefund, verifyRefund
- `server/src/services/escrowService.ts`: buyerFeeFor, splitAmount, settlePayment, autoReleaseBlocker, queueForAdminReview, completeOrder, refundOrder, cancelUnpaid, runSweep, upgradeLedger, startSweeper, inspectionEnd, startAutoRefund, reconcileRefunds
- `server/src/controllers/escrowController.ts`: -
- `server/src/controllers/webhookController.ts`: chapaWebhook, chapaCallback, chapaTransferApproval

## TO VERIFY
- Real webhook delivery from Chapa (return-page verify settles orders today).
- Reconciliation of Chapa transactions against orders.
