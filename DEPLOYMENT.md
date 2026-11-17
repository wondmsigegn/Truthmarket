# Truth Market: deployment guide

This project is **not deployed anywhere yet**. This file describes how to deploy it safely. Nothing here has been run against a real host.

**Start with `LAUNCH_CHECKLIST.md`** (ordered steps).

## 1. What the project is made of (from the code)

| Part | Technology | Folder |
|---|---|---|
| Web app | React 19, Vite 6, Tailwind 4, React Router 7 (static files after build) | `client/` |
| API | Node 20+, Express 4, TypeScript (compiled with `tsc` to `dist/`) | `server/` |
| Database | **MongoDB** through Mongoose 8 (no SQL database is used) | `server/src/models/` |
| Payments | Chapa (hosted checkout, verify API, signed webhook) | `server/src/services/chapa.ts` |
| SMS | Afro Message (verification codes) | `server/src/services/sms.ts` |
| AI Assistant | Anthropic API, called **from the server only** | `server/src/controllers/assistantController.ts` |
| File storage | Encrypted National ID photos on a **disk** (`KYC_STORAGE_DIR`) | `server/src/services/kycCrypto.ts` |

## 2. Recommended hosting

- **API + web app: Render** (`render.yaml` in this folder is a ready Blueprint): one Node web service for `server/` and one static site for `client/`.
  The API needs a **paid** instance because the encrypted ID photos need a persistent disk, which the free plan does not have.
- **Database: MongoDB Atlas** (managed MongoDB). Start with a dedicated cluster with backups, not the free shared tier, because it will hold identity data.
- Any host that runs a long-lived Node process, offers a persistent disk and serves static files works too (Railway, Fly.io, a VPS with nginx).
  Serverless/ephemeral hosts are **not** suitable for the API: the background escrow sweeper and the ID-photo disk need a long-lived server.

## 3. Database setup (MongoDB)

1. Create an Atlas cluster, a database user for the app (read/write on the `truthmarket` database only) and add the API host's outgoing IPs (or use Atlas private networking). Avoid `0.0.0.0/0` for a production database.
2. Put the connection string in `MONGODB_URI`, with the database name at the end: `mongodb+srv://USER:PASSWORD@cluster.xxxx.mongodb.net/truthmarket?retryWrites=true&w=majority`.
3. There are **no migrations**. On every start the API creates any missing indexes (`createIndexes`: add-only, it never drops or changes data). The unique indexes matter for money safety (one ledger row per order and type, one order per `tx_ref`, one account per National ID fingerprint).
4. Create the first admin once, from your own computer or the host shell, with `NODE_ENV=production`, `SEED_ADMIN_EMAIL`, a `SEED_ADMIN_PASSWORD` of 12+ characters, then `npm run seed` in `server/`. In production the seed creates **only the admin**; it creates no demo sellers or listings. Without `NODE_ENV=production` it also inserts demo data, so never run it that way against the real database.
5. Turn on Atlas backups and test one restore before launch.

## 4. Environment variables

Real values go only in the host's dashboard, never in git, never in the client. Full documented list: `server/.env.example` and `client/.env.example`.

**Server (required)**: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (48+ random bytes), `CLIENT_ORIGIN`, `CLIENT_URL`, `PUBLIC_API_URL` (all three `https://`), `TRUST_PROXY=1`,
`CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `KYC_ENCRYPTION_KEY`, `KYC_HASH_KEY`, `KYC_STORAGE_DIR` (on the persistent disk), `SMS_PROVIDER=afromessage` with `AFROMESSAGE_TOKEN`, `AFROMESSAGE_IDENTIFIER_ID`, `AFROMESSAGE_SENDER_NAME`.
**Server (optional)**: `COMMISSION_RATE` / `BUYER_FEE_RATE` (defaults `0.09` / `0.09`; they only **seed** the first value in the database. After that the rates live in the database and only an administrator changes them on the Commission & Revenue page), `INSPECTION_HOURS` (default 78: how long the seller's money stays locked after the handover, so the buyer can inspect and dispute), `MIN_WITHDRAWAL_ETB`, `USD_TO_ETB`, `ANTHROPIC_API_KEY` + `ASSISTANT_MODEL` (empty key = assistant off), `ENABLE_LIVE_PAYMENTS`.
**Client (build time)**: `VITE_API_URL=https://<api-host>/api`. This is the only variable the browser sees; it contains no secret.

The API refuses to start in production if: an address is not `https://`, `MONGODB_URI` points to localhost, `SMS_PROVIDER=console`, the KYC keys are missing or weak, or a **live** Chapa key is used without `ENABLE_LIVE_PAYMENTS=true`.

## 5. Deploy steps (Render + Atlas)

1. Push this folder to a private Git repository. Run `npm install` once in `server/` and in `client/` on your computer, fix anything `npm run build` reports, and commit the two `package-lock.json` files.
2. Atlas: create the cluster and user (section 3).
3. Render: **New > Blueprint**, pick the repository. Fill in the secrets Render asks for. Generate the keys with the commands in `server/.env.example`; **back up `KYC_ENCRYPTION_KEY`** somewhere safe (losing it makes every stored ID unreadable).
4. After the first deploy, set `CLIENT_ORIGIN`/`CLIENT_URL` to the web app's `https` address, `PUBLIC_API_URL` to the API's address, `VITE_API_URL` to `<API address>/api`, and redeploy the web app (Vite reads it at build time).
5. Check `https://<api>/api/health` returns `{"ok":true,"db":true}`, and `https://<api>/api/config` shows `"paymentsMode":"test"`.
6. Run the admin seed (section 3, step 4).
7. Chapa dashboard (**test mode**): set the webhook URL to `https://<api>/api/webhook/chapa` and the same secret as `CHAPA_WEBHOOK_SECRET`.
8. Custom domain: add it in Render for both services, then update the three address variables and `VITE_API_URL`.

## 6. Payments: test first, then live

- While the key starts with `CHASECK_TEST-`, no real money moves, the site shows a **TEST MODE** banner, and the API reports `paymentsMode: test`.
- An order becomes `FUNDS_HELD_IN_ESCROW` **only** inside the server, after Chapa's verify API confirms the transaction and the exact ETB amount (webhook, Chapa callback, buyer return page and a background sweeper all use the same function). No frontend request and no admin button can mark an order as paid.
- **Commission system.** Seller commission 9% (taken from the seller's proceeds) and buyer fee 9% (added on top of the price) are stored in the database (`PlatformSettings`), changed only through `PUT /api/admin/settings/commission` (admin only, every change kept in a history), and **copied onto each order when it is created**, so changing them never alters an existing sale. Example, internal listed price 10,000 ETB at 9% / 9%: buyer pays 10,900 (Chapa is asked for exactly that and the order is only accepted if Chapa confirms exactly that amount), seller receives 9,100, Truth Market revenue 1,800 (900 + 900). All arithmetic is in `server/src/services/money.ts` (whole birr).
- **Small-sale buyer fee.** Listings priced under 1,000 ETB carry a flat 100 ETB buyer fee instead of the percentage (150 ETB listing: buyer pays 250; the seller side uses the normal seller rate). From 1,000 ETB up the buyer percentage applies. The rule lives in `server/src/services/money.ts`; each order stores `buyerFeeFlat` so reports label it correctly.
- **Ledger.** Separate append-only rows per order, unique per (order, type) so a repeated webhook cannot double-count: `listing_price`, `payment_received`, `platform_commission` (seller commission), `buyer_fee`, `seller_escrow`, `seller_release`, `trustmedia_revenue`, `buyer_refund`, `commission_reversal`, `fee_reversal`; withdrawals and payouts are in `PayoutEntry`. Commission and fee are *held* (`pending`) while the money is in escrow and become *earned* (and `trustmedia_revenue` is written) only when the sale completes. Each state change plus its ledger rows is one database transaction (MongoDB Atlas / replica set; on a lone local `mongod`, which cannot run transactions, the same code runs without one and relies on the atomic status change, the unique index and the sweeper repair). A refund returns price + fee to the buyer and reverses both commission rows; a completed sale cannot be refunded through the escrow flow.
- **Private admin API** (`requireAuth` + `requireAdmin` on every route, role re-read from the database on each request): `GET /api/admin/revenue/summary | reports?period=daily|weekly|monthly | transactions?q=&status=&from=&to=&page= | export.csv | payables`, `GET/PUT /api/admin/settings/commission`. Page: `/admin/revenue`. Sellers see only their own sales at `GET /api/wallet/earnings`.
- **Demo mode.** With no `CHAPA_SECRET_KEY` the API reports `paymentsMode: demo` (red banner), refuses to start a payment (HTTP 503) and nothing is ever simulated as paid. In production the API will not start without the key.
- Payouts to sellers are **not automated**: sellers request a withdrawal and a person pays it from the bank/Telebirr and records the reference. Refunds are sent from the Chapa dashboard and then recorded by an admin.

**Before setting `ENABLE_LIVE_PAYMENTS=true`**, complete these in test mode and keep the evidence: buy with a test account and see the order reach escrow through the webhook; replay the same webhook (no double ledger); send a webhook with a wrong signature (must get 401); pay a different amount (must become `REFUND_REQUIRED`); let an unpaid order expire; open a dispute and refund; confirm Chapa's real signature header name and signing method against your Chapa account (the code accepts the documented `x-chapa-signature` / `Chapa-Signature` headers, HMAC-SHA256); then switch to the live key and run one small real purchase yourself.

## 7. National ID (Fayda) verification: what exists and what does not

- **Exists:** sellers upload an ID photo and enter name, ID number (16-digit format check) and the phone linked to the ID; the account phone must equal that phone; an SMS code proves they control it; an **admin looks at the photo and approves or rejects**. Data is encrypted at rest (AES-256-GCM), the ID number is fingerprinted to block one ID on two accounts, every admin view is logged.
- **Does NOT exist:** there is **no connection to the official Fayda / National ID Program (NIDP) system**. The software cannot tell whether an ID is genuine or whether the phone is really linked to it; both are what the seller declares plus a human check. Do not describe it to users as "verified by Fayda".
- **To add the official check** you need to apply to the National ID Program for API access and credentials (the e-KYC / authentication service), and sign their data-protection terms. Until you hold those credentials, keep the manual review and describe it honestly. When you have them, add the call inside `submitKyc` in `server/src/services/kycService.ts`, and keep the admin review as a fallback.
- Also needed: a lawyer's review of the privacy policy and of how long ID data is kept under Ethiopian data-protection law.

## 8. Security notes

- Permissions are enforced on the server: listing creation and the wallet need the completed ID check; admin routes check the role in the database on every request; an order can only be read by its buyer, its seller or an admin; the buyer, the seller and the admin each have a separate list of allowed steps.
- Rate limits: login/registration, ID/SMS codes, withdrawals, the webhook and the assistant. Set `TRUST_PROXY=1` behind Render/nginx or they count the proxy instead of visitors.
- The AI key exists only in the API's environment. The assistant cannot read accounts or orders and is told never to ask for passwords or codes.
- Run `npm audit` in both folders and update dependencies before launch.

## Security hardening (added)
- **Two-step login (TOTP, authenticator app).** Any user can turn it on at `/security`. Administrators must (`ADMIN_2FA_REQUIRED`, default on in production): log in once with the seed admin, open **Security**, scan/enter the key, confirm, and save the 8 recovery codes; only then does `/admin` work. Secrets are stored AES-256-GCM encrypted, recovery codes hashed, each code usable once, and a used time-step cannot be replayed. Set `TWOFA_ENC_KEY` once and never change it.
- **Account pause:** 5 wrong passwords/codes in a row pause logins for 15 minutes (per account, across all servers).
- **NoSQL-operator stripping** on every request body/query, common-password blocklist, `no-store`/`Permissions-Policy` API headers.
- Not included: SMS 2FA, QR code image (the key can be typed or opened via the `otpauth://` link), audit-log UI.

## Screens added for disputes, reviews, audit and 2FA setup
- Buyer: **Report a problem** now opens a form (reason, description, evidence links) and creates a real dispute; buyer and seller share a message thread on the order. Buyers can rate the seller once after a completed sale; the average shows on listing cards.
- Admin menu: **Disputes** (refund buyer / pay seller with a written reason, both sides notified) and **Audit log** (read-only, filterable).
- Security page shows a QR code for the authenticator app (own generator in `client/src/lib/qr.ts`, no dependency; checked with an independent decoder).
- Already on the server: SMS/Telegram order notifications, Sentry/Telegram error alerts (`SENTRY_DSN`, Telegram vars), `server/scripts/backup.sh` (run daily from cron; set `BACKUP_GPG_RECIPIENT` to encrypt).
- Not included: in-app notification bell (notifications are SMS/Telegram), file upload for dispute evidence (links only).

## Putting it on GitHub and deploying (do in this order)
1. Unzip, `cd truth-market`, run `node check-structure.mjs` (must say "Structure looks complete").
2. `git init && git add . && git commit -m "Truth Market" && git branch -M main && git remote add origin <your repo URL> && git push -u origin main` (or GitHub Desktop: add the folder, commit, push). Do not drag folders into the GitHub web page: it can skip subfolders.
3. **Vercel (client):** either set Root Directory = `client`, or leave it empty (the root `vercel.json` builds `client`). Add `VITE_API_URL` = `https://<your-api>/api`. The backend does not run on Vercel.
4. **Render (server):** New > Blueprint, pick the repo (`render.yaml`). Fill `MONGODB_URI`, Chapa keys, `CLIENT_ORIGIN` (your Vercel URL), `PUBLIC_API_URL`. Then log in as the seed admin and turn on two-step login before using /admin.

## Reliability extras
- **CI (`.github/workflows/ci.yml`)**: on every push GitHub runs a real TypeScript build of the server and the client and the server tests. Open the repo's **Actions** tab after your first push: a red X shows the exact error (this is the check that could not be run when the project was written). Also commit the `package-lock.json` files that `npm install` creates.
- **Security headers** (CSP, HSTS, frame blocking, nosniff, referrer and permissions policy) are set for the Vercel site in `vercel.json`. If you move the API to a different host and something is blocked, check the browser console for a "Content Security Policy" message.
- A crash in one screen shows a friendly reload page instead of a blank screen.

## Automatic seller payouts and buyer refunds (Chapa) — read before switching on
Both are **off** (`AUTO_PAYOUTS=false`, `AUTO_REFUNDS=false`). The decisions stay human or rule-based (a dispute ruling or an admin refund decides a refund; the seller's own withdrawal request, OTP and identity checks decide a payout). Automation only moves the money afterwards.

**Payouts** (`POST /transfers`): after a verified seller confirms a withdrawal with the SMS code, the server sends one transfer with the fixed reference `tm-wd-<id>`. The status becomes `processing` first, and `paid` only when Chapa's verify endpoint says success. Every minute the sweeper checks `processing` payouts. A clear refusal (e.g. not enough Chapa balance), a provider-reported failure, or "no record after 15 minutes" returns the request to **Admin > Seller payouts** with a note and a Telegram alert, and the seller's money stays reserved. Above `AUTO_PAYOUT_MAX_ETB`, for an unverified seller, or for a bank whose Chapa code cannot be matched exactly, it stays manual.
- **Transfer approval is required by Chapa** (OTP otherwise). Register `https://<api>/api/webhook/chapa-transfer-approval` in Chapa Dashboard > Settings > Account Settings > Transfer Approval and put the secret in `CHAPA_TRANSFER_APPROVAL_SECRET`. The server approves only a transfer it started itself, with the exact amount and account number; anything else is rejected, so a leaked API key cannot create payouts.
- Keep enough **available Chapa balance**; repeated rejections for low balance can get transfer access blocked.

**Refunds** (`POST /refund/<tx_ref>`): after a refund decision the server requests the full amount the buyer paid, once (reference `tm-rf-<orderId>`), then follows it to `refunded`. A refusal, an unclear answer or a reversal marks it **manual** (red note in Admin > Orders and a Telegram alert); it is never retried automatically, to avoid paying twice. Chapa's own charges are not refunded by Chapa.

**What was NOT verified:** Chapa's published docs do not show every response field (transfer/bank-list/approval payload names). The code treats anything unclear as "not paid / needs a person", but you must run a full **test-mode** payout and refund once and watch the Admin pages and server log before using a live key. Automatic payouts and refunds are not yet written to the audit log (statuses and Telegram alerts are the record).

## Password reset, change password, Terms

- **Forgot password** (`/forgot-password`): a 6-digit code is sent by SMS to the account's phone (valid 10 min, one per minute, 5 tries, single use). It needs a working SMS provider (`SMS_PROVIDER=afromessage` + token); with `console` the code only prints in the server log. Accounts with two-step login also need an authenticator or recovery code.
- **Change password** (Security page): needs the current password. Both flows end every older login; the device that changed it stays signed in.
- **Terms of Service** (`/terms`) is a **draft template**: have a lawyer licensed in Ethiopia review it before launch.
- Automatic payouts/refunds now write audit rows (`withdrawal.auto.*`, `refund.auto.*`, actor "system") visible on the Audit page.

## Trust & safety features (added)

- **Report a listing** (any logged-in user): 3 different reporters take an active listing off sale (back to the approval queue) unless it has an open order. Admins decide under *Reports*. Setting: `REPORT_AUTO_HIDE`.
- **Seller trust**: cards show "ID verified", completed sales and member-since. The sales counter only counts orders completed from now on (older orders are not back-filled).
- **Ownership code**: each new listing gets a `TM-XXXXXX` code only the seller and admins can read. The seller puts it in the bio/site and presses "I put the code there"; the admin checks it by looking at the account, then uses "Approve & verify". Nothing is checked automatically.
- **Sign-in activity + sign out everywhere** (Security page). Device is a short label from the User-Agent; IP comes from `TRUST_PROXY` (keep it at 1 behind Render).
- **New payout account hold**: the first withdrawal to a never-used account is held `NEW_ACCOUNT_HOLD_HOURS` (24). Admin cannot mark it paid before then; automatic payout tries once after the hold.
- **Saved listings** (heart) and a *Saved only* / *Min followers* filter.
- **Email**: set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` (a domain verified at resend.com). Emails never contain codes or payment details.
- **Installable app (PWA)**: `client/public/sw.js` + manifest. Works only on HTTPS (Vercel is). It never caches API calls.

## Pages added: listing detail, seller profile, 404, revenue chart

- `/listing/:id` (full details, seller record, share/save/report/buy), `/seller/:id` (trust numbers, listings on sale, reviews), a real 404 page, and a revenue bar chart on the admin Commission & Revenue page.
- Server: `GET /api/listings?seller=<id>` (active listings only for visitors); `GET /api/reviews/seller/:id` now also returns name, verified flag, completed sales and member-since (never the email).

## Payment receipt screenshots

A buyer whose order is still unpaid (or cancelled / refund required) can send a screenshot of the bank or Telebirr receipt from the Orders page. It is **evidence only**: it never marks an order paid. Only Chapa's verified confirmation does that.

- Images are re-checked on the server (real file type, 2 KB to 4 MB, max 3 per order, 10 uploads per hour per user) and stored **encrypted** (AES-256-GCM) in the same folder as KYC documents (`KYC_STORAGE_DIR`).
- On Render, attach a **persistent disk** and point `KYC_STORAGE_DIR` to it, otherwise receipts and KYC files disappear on every deploy.
- Admins see them under **Receipts** in the menu (`/admin/receipts`). Each view is written to the audit log (`receipt.view`). Before refunding by hand, search the order reference in the Chapa dashboard.
- A Telegram alert is sent to the admin chat when a receipt arrives (if Telegram is configured).

## Order messages

After the payment is confirmed, the buyer and the seller of an order can write to each other from the Orders page (`/api/escrow/:orderId/chat`). Support can read every conversation and may write only inside a dispute. Messages are limited to 1,000 characters, 300 per order, 20 per minute per user. When the deal ends, the conversation closes but stays readable as evidence. The screen reminds users never to pay outside the platform. Messages are polled every 15 seconds (no WebSocket needed on Render's free tier). There is no SMS or email for new messages yet.

Order messages also block phone numbers, account numbers (9+ digits), links, e-mail addresses and @handles (HTTP 422, nothing stored), because moving a deal off the platform is the most common scam. The check is in `server/src/utils/offPlatform.ts`; it is intentionally simple and can be loosened there if honest users are blocked too often.

## Fees are never shown to buyers or sellers

- **The seller types the amount they want to RECEIVE.** The server derives the internal listed price from it with the current seller rate (`grossForNet` in `money.ts`) and stores both (`priceETB` internal, `sellerNetETB`).
- **Everybody gets one figure.** Visitors and buyers see the single all-in price they pay, the seller sees the amount they receive (in the same `priceETB` field), only administrators see the internal price, `buyerPriceETB` and `sellerNetETB` (`services/pricing.ts`, `services/orderView.ts`, `services/earningsService.ts`). Price filters work on the visible price.
- `/api/config` no longer sends rates; the assistant is told not to state percentages and never to claim there are no fees. Admin pages (Commission & Revenue, Disputes, order detail) still show everything.
- The Terms of Service (section 3) keep one neutral, truthful sentence: the price shown to a buyer includes Truth Market's service charge and a seller receives the amount shown. It gives no rate. Do not remove it: telling people nothing at all about a charge they pay or a deduction from what they are owed would mislead them.
- Changing the rates later affects only new listings and new orders; a seller's already-listed price keeps the gross computed when it was listed, so their payout can differ by the rate change on those older listings.
- Existing databases keep their stored rates (the 9% / 9% defaults only seed a new database): set them once on the Commission & Revenue page.

## Auto-approval

National ID upload and the SMS code are always required before someone can list. **Identity is manual by default** (`KYC_AUTO_APPROVE=false`): after the SMS code the seller waits as `pending_review`, an admin opens the ID panel, compares the photo with the details, and approves or rejects; admins get a Telegram alert. The SMS code proves only that the seller controls the phone, and the app does not claim the National ID is verified by any official service. Set `KYC_AUTO_APPROVE=true` only if a real verification service backs it. New listings from verified sellers go live at once (`LISTING_AUTO_APPROVE=true`, set `false` to approve each by hand).

Safety nets for listing auto-approval: each seller can add `LISTING_DAILY_LIMIT` (default 5) listings per 24 hours, and the admin ID panel has **Suspend seller and hide listings** (verified tab) which takes all their live listings off sale and blocks them. Daily routine while auto-approve is on: open the Telegram alerts, skim new listings, suspend anything suspicious.

## Navy and gold app design
The client uses a dark navy and gold look with a phone tab bar (Dashboard, Market, a raised Sell button, Orders, Account), a Dashboard page (balance, income, withdrawal and earning analytics for the last 30 days), an Account page, and an Inbox-style Orders page (Processing / Success / Cancelled). Optional Vercel variable `VITE_TELEGRAM_URL` (for example `https://t.me/yourname`) shows the Telegram buttons and the "Chat with Admin" card; leave it unset to hide them.

## Escrow release policy
The buyer's inspection window (`INSPECTION_HOURS`, default 78) never releases money by time alone. The seller must confirm the handover with a note (10-500 characters). When the window ends with no dispute, the sweeper releases automatically only if `AUTO_RELEASE=safe` and: the note exists, (optional) the order is within `AUTO_RELEASE_MAX_ETB` (0 = no amount limit, the default), the seller already has a completed sale, and the listing has no open report. Otherwise the money stays held, the order is marked "needs admin decision" with the reason, and admins get a Telegram alert; an admin releases or refunds it. `AUTO_RELEASE=off` makes every release manual. A dispute always freezes the money.

## CI (GitHub Actions)
`.github/workflows/ci.yml` runs on every push and pull request, with no Chapa, SMS or Telegram credentials:
1. **secret-scan**: fails if a live Chapa key, bot token, MongoDB URL with a password, private key or `.env` file is committed.
2. **server**: `npm ci`, `npm run typecheck`, `npm run build`, `npm test` (134 tests with a mock database), npm audit (report only).
3. **server-mongo**: a real `mongo:7` service; `npm run test:integration` builds every index, checks that the database refuses a duplicate ledger row or payment reference, and that exactly one of 25 parallel releases of an order wins. Transactions need a replica set and are not covered there.
4. **client**: `npm ci`, `npm run typecheck`, `npm run build`, npm audit (report only).

Setup: push to a Private repo, open the **Actions** tab. No secrets are needed. There are no `package-lock.json` files yet (they could not be generated offline), so the first run uses `npm install` and uploads the generated lockfiles as artifacts (`server-package-lock`, `client-package-lock`): download them, commit them to `server/` and `client/`, and CI switches to `npm ci` automatically. Never mark a failing job as allowed to fail to get a green tick.
