# PROJECT_AUDIT (Phase 0, read-only)
Generated automatically. Contains no secret values.

## 1. Size

- server code files: 123
- client code files: 84
- test files: 19

## 2. package.json (name, scripts, dependencies)

### server/package.json
- scripts: build, dev, seed, start, test, test:integration, typecheck
- dependencies: bcryptjs, cors, dotenv, express, express-rate-limit, helmet, jsonwebtoken, mongoose, zod
- devDependencies: @types/bcryptjs, @types/cors, @types/express, @types/jsonwebtoken, @types/node, tsx, typescript
### client/package.json
- scripts: build, dev, preview, typecheck
- dependencies: react, react-dom, react-router-dom
- devDependencies: @tailwindcss/vite, @types/react, @types/react-dom, @vitejs/plugin-react, tailwindcss, typescript, vite

## 3. Database models (Mongoose)

- server/src/models/AuditLog.ts -> AuditLog (24 lines, ~3 index/unique hints)
- server/src/models/Dispute.ts -> Dispute (36 lines, ~2 index/unique hints)
- server/src/models/EscrowOrder.ts -> EscrowOrder (106 lines, ~9 index/unique hints)
- server/src/models/LedgerEntry.ts -> LedgerEntry (63 lines, ~6 index/unique hints)
- server/src/models/Listing.ts -> Listing (119 lines, ~12 index/unique hints)
- server/src/models/LoginEvent.ts -> LoginEvent (15 lines, ~2 index/unique hints)
- server/src/models/Notification.ts -> Notification (26 lines, ~3 index/unique hints)
- server/src/models/OrderMessage.ts -> OrderMessage (17 lines, ~2 index/unique hints)
- server/src/models/OwnerWithdrawal.ts -> OwnerWithdrawal (23 lines, ~1 index/unique hints)
- server/src/models/PaymentReceipt.ts -> PaymentReceipt (24 lines, ~2 index/unique hints)
- server/src/models/PayoutEntry.ts -> PayoutEntry (27 lines, ~4 index/unique hints)
- server/src/models/PlatformSettings.ts -> PlatformSettings (37 lines, ~0 index/unique hints)
- server/src/models/Report.ts -> Report (23 lines, ~3 index/unique hints)
- server/src/models/Review.ts -> Review (18 lines, ~3 index/unique hints)
- server/src/models/SiteVisit.ts -> SiteVisit (15 lines, ~3 index/unique hints)
- server/src/models/SupportMessage.ts -> SupportMessage (21 lines, ~2 index/unique hints)
- server/src/models/User.ts -> User (118 lines, ~6 index/unique hints)
- server/src/models/Withdrawal.ts -> Withdrawal (48 lines, ~3 index/unique hints)

## 4. Server routes

### server/src/routes/adminRoutes.ts
- GET /refunds
- POST /refunds/:id/returned
- GET /analytics
- GET /support/threads
- GET /support/threads/:userId
- POST /support/threads/:userId
- GET /revenue/summary
- GET /revenue/reports
- GET /revenue/transactions
- GET /revenue/export.csv
- GET /revenue/payables
- GET /revenue/owner
- POST /revenue/owner
- POST /revenue/owner/:id/void
- GET /audit
- GET /receipts
- GET /reports
- POST /reports/:id/resolve
- POST /sellers/:id/suspend
- GET /users
- POST /users/:id/suspend
- POST /users/:id/activate
- GET /disputes
- POST /disputes/:id/resolve
- GET /settings/status
- GET /settings/commission
- PUT /settings/commission
### server/src/routes/assistantRoutes.ts
- GET /status
- POST /
### server/src/routes/authRoutes.ts
- POST /register
- POST /login
- GET /me
- POST /forgot
- POST /reset
- POST /change-password
- GET /activity
- POST /signout-all
- POST /2fa/setup
- POST /2fa/enable
- POST /2fa/disable
### server/src/routes/disputeRoutes.ts
- POST /
- GET /order/:orderId
- POST /:id/messages
### server/src/routes/escrowRoutes.ts
- GET /
- POST /
- GET /verify/:txRef
- GET /:id
- POST /:id/:action
### server/src/routes/favoriteRoutes.ts
- GET /
- PUT /:id
- DELETE /:id
### server/src/routes/kycRoutes.ts
- GET /status
- POST /submit
- POST /otp/send
- POST /otp/verify
- GET /admin/queue
- GET /admin/:userId
- GET /admin/:userId/image
- POST /admin/:userId/decision
### server/src/routes/listingRoutes.ts
- GET /
- GET /stats
- GET /:id
- GET /:id/proof
- GET /:id/avatar
- GET /:id/gallery/:n
- POST /:id/gallery
- DELETE /:id/gallery/:n
- POST /:id/proof-claimed
- POST /lookup
- POST /
- PATCH /:id/status
- PATCH /:id/featured
- PATCH /:id/details
- PATCH /:id/price
- DELETE /:id
### server/src/routes/notificationRoutes.ts
- GET /
- POST /read
### server/src/routes/orderChatRoutes.ts
- GET /:orderId/chat
- POST /:orderId/chat
### server/src/routes/receiptRoutes.ts
- POST /
- GET /order/:orderId
- GET /:id/image
### server/src/routes/reportRoutes.ts
- POST /
### server/src/routes/reviewRoutes.ts
- GET /seller/:id
- POST /
- GET /order/:orderId
### server/src/routes/screenshotRoutes.ts
- POST /:id
- GET /:id
### server/src/routes/supportRoutes.ts
- GET /chat
- GET /unread
- POST /chat
### server/src/routes/telegramRoutes.ts
- POST /webhook
- GET /status
- POST /link-code
- DELETE /
### server/src/routes/visitRoutes.ts
- POST /
### server/src/routes/walletRoutes.ts
- GET /
- GET /earnings
- POST /withdraw/code
- POST /withdraw
- GET /admin/withdrawals
- POST /admin/withdrawals/:id/decision
### server/src/routes/webhookRoutes.ts
- POST /chapa
- POST /chapa-transfer-approval
- GET /chapa/callback
### server/src/server.ts
- mount /api
- mount /api
- mount /api/webhook
- mount /api/kyc
- mount /api/receipts
- mount /api/listing-screenshots
- mount /api/visit
- mount /api/auth
- mount /api/assistant
- mount /api/listings
- mount /api/reports
- mount /api/favorites
- mount /api/escrow
- mount /api/escrow
- mount /api/disputes
- mount /api/reviews
- mount /api/notifications
- mount /api/support
- mount /api/wallet
- mount /api/telegram
- mount /api/admin
- GET /api/ready
- GET /api/health
- GET /api/config
### server/test/access.test.ts
- mount /api/admin
### server/test/hiddenfees.test.ts
- mount /api/auth
- GET /api/config

## 5. Client routes / pages

### client/src/App.tsx
- /
- /login
- /register
- /forgot-password
- /terms
- /listing/:id
- /seller/:id
- /privacy
- /verify
- /sell
- /security
- /dashboard
- /account
- /wallet
- /orders
- /checkout/return
- /admin
- /admin/disputes
- /admin/payouts
- /admin/receipts
- /admin/reports
- /admin/audit
- /admin/users
- /admin/settings
- /admin/revenue
- /admin/support
- /admin/refunds
- /support
- /my-listings
- *
- page files (0): 

## 6. Environment variable NAMES used (no values)

ADMIN_2FA_REQUIRED, AFROMESSAGE_IDENTIFIER_ID, AFROMESSAGE_SENDER_NAME, AFROMESSAGE_TOKEN, ANTHROPIC_API_KEY, ASSISTANT_MODEL, AUTO_PAYOUTS, AUTO_REFUNDS, AUTO_RELEASE, AUTO_RELEASE_MAX_ETB, CHAPA_API_BASE, CHAPA_BANK_CODES, CHAPA_SECRET_KEY, CHAPA_TRANSFER_APPROVAL_SECRET, CHAPA_WEBHOOK_SECRET, CLIENT_ORIGIN, CLIENT_URL, EMAIL_FROM, EMAIL_PROVIDER, ENABLE_LIVE_PAYMENTS, GEMINI_API_KEY, GEMINI_MODEL, INSPECTION_HOURS, KYC_AUTO_APPROVE, KYC_ENCRYPTION_KEY, KYC_HASH_KEY, KYC_ID_PATTERN, KYC_STORAGE_DIR, LISTING_AUTO_APPROVE, MONGODB_URI, NODE_ENV, NOTIFY_SMS, PENDING_PAYMENT_MINUTES, PORT, PUBLIC_API_URL, PUBLIC_APP_URL, RENDER_EXTERNAL_URL, RESEND_API_KEY, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SENTRY_DSN, SMS_PROVIDER, TELEGRAM_ADMIN_CHAT_ID, TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, TELEGRAM_PUBLIC_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, TRUST_PROXY, TWOFA_ENC_KEY, YOUTUBE_API_KEY
- client: PROD, VITE_API_URL, VITE_TELEGRAM_URL
- .env.example: missing
- server/.env.example: present
- client/.env.example: present
- .gitignore ignores .env: yes

## 7. Security and payment signals (found in server code)

- helmet (secure headers): YES (1 files, e.g. server/src/server.ts)
- rate limiting: YES (13 files, e.g. server/src/routes/assistantRoutes.ts)
- CORS: YES (1 files, e.g. server/src/server.ts)
- zod validation: YES (20 files, e.g. server/src/controllers/adminRevenueController.ts)
- password hashing bcrypt/argon: YES (3 files, e.g. server/src/controllers/authController.ts)
- JWT: YES (5 files, e.g. server/src/config.ts)
- refresh tokens: NOT FOUND
- NoSQL sanitize: YES (3 files, e.g. server/src/middleware/sanitize.ts)
- Chapa webhook signature: YES (6 files, e.g. server/src/services/chapa.ts)
- Chapa server-side verify: YES (2 files, e.g. server/src/controllers/webhookController.ts)
- idempotency: YES (3 files, e.g. server/src/controllers/escrowController.ts)
- Mongo transactions: YES (1 files, e.g. server/src/services/atomic.ts)
- audit log: YES (22 files, e.g. server/src/controllers/adminRevenueController.ts)
- ledger entries: YES (10 files, e.g. server/src/controllers/ownerEarningsController.ts)
- 2FA: YES (10 files, e.g. server/src/config.ts)
- OTP: YES (12 files, e.g. server/src/config.ts)
- file upload: YES (7 files, e.g. server/src/controllers/listingController.ts)
- Redis/Upstash: NOT FOUND
- error tracking (Sentry): YES (1 files, e.g. server/src/services/monitor.ts)
- health endpoint: YES (1 files, e.g. server/src/server.ts)

## 8. Feature flags / kill switches

AUTO_PAYOUTS, AUTO_PAYOUT_MAX_ETB, AUTO_REFUNDS, AUTO_RELEASE, AUTO_RELEASE_MAX_ETB, EMAIL_PROVIDER, KYC_AUTO_APPROVE, LISTING_AUTO_APPROVE, NOTIFY_SMS

## 9. Required docs from the spec

- PROJECT_AUDIT.md: missing
- ARCHITECTURE.md: missing
- IMPLEMENTATION_PLAN.md: missing
- DATABASE_SCHEMA.md: missing
- API_DOCUMENTATION.md: missing
- SECURITY.md: present
- PAYMENT_FLOW.md: missing
- ESCROW_LEDGER.md: missing
- DEPLOYMENT.md: present
- ENVIRONMENT_VARIABLES.md: missing
- TESTING_REPORT.md: missing
- CHANGELOG.md: missing
- ROLLBACK_PLAN.md: missing
- LAUNCH_CHECKLIST.md: present

## 10. Spec pages: does a page/route mention it?

- how it works: NOT FOUND
- trust: mentioned
- faq: NOT FOUND
- contact: mentioned
- terms: mentioned
- privacy: mentioned
- refund: mentioned
- dispute: mentioned
- favorite: mentioned
- review: mentioned
- seller profile: NOT FOUND
- category: mentioned
- theme: mentioned
- dark: mentioned
- pagination: NOT FOUND
- skeleton: NOT FOUND
