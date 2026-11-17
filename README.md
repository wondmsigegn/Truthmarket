# Truth Market

Marketplace for verified Telegram, TikTok, YouTube, Instagram and Facebook channels in Ethiopia (ETB pricing) with
fully automatic Chapa payments and escrow.

    server/   Node + Express + MongoDB (Mongoose), TypeScript
    client/   React 19 + Vite + Tailwind CSS 4, TypeScript

## Run it

    # 1. API
    cd server
    cp .env.example .env     # MONGODB_URI, JWT_SECRET, CHAPA_SECRET_KEY, CHAPA_WEBHOOK_SECRET, PUBLIC_API_URL
    npm install
    npm run seed             # admin + demo seller + sample listings
    npm run dev              # http://localhost:5000

    # 2. Website (second terminal)
    cd client
    cp .env.example .env
    npm install
    npm run dev              # http://localhost:5173

Seed logins: admin `admin@truthmarket.local` / `ChangeMe12345` (change it), seller `seller@truthmarket.local` / `Seller12345`.

## Chapa setup (do this first, with TEST keys)

1. Chapa dashboard > Settings > API: copy the secret key (`CHASECK_TEST-...`) into `CHAPA_SECRET_KEY`.
2. Make the API reachable from the internet while developing (`ngrok http 5000`) and put that address in `PUBLIC_API_URL`.
3. Chapa dashboard > Settings > Webhooks: set the URL to `<PUBLIC_API_URL>/api/webhook/chapa`, pick a webhook secret
   and put the same value in `CHAPA_WEBHOOK_SECRET`. Enable the payment (charge) events.
4. Buy a listing, pay with a Chapa test account, and watch the order become `FUNDS_HELD_IN_ESCROW` without any admin action.
5. Only after a full test, switch to the live keys.

## The automatic flow

    Buy button -> POST /api/escrow
        reserves the listing, creates the order (PENDING_PAYMENT), calls Chapa transaction/initialize with the exact
        ETB amount, buyer name/email/phone and a unique tx_ref, returns checkout_url -> browser redirects to Chapa
    Chapa -> POST /api/webhook/chapa   (charge.success)
        1. HMAC-SHA256 signature checked on the raw body (401 if wrong)
        2. Chapa's verify API is asked whether tx_ref was really paid, in ETB, for the exact price
        3. one atomic update: PENDING_PAYMENT -> FUNDS_HELD_IN_ESCROW  (runs once, however many times Chapa retries)
        4. ledger (internal listed price 10,000 ETB, rates 10% / 5% in this example; the shipped defaults are 9% / 9%): buyer paid 10,500 = seller commission 1,000 + buyer fee 500 (both held, not yet earned)
           + seller net 9,000 (locked). The buyer and the seller never see these parts, only their own single amount. Rates come from the database and are copied onto the order.
    Seller hands over the account  -> TRANSFERRED, the 78 hour inspection window starts
    Buyer confirms, or the window ends with no dispute (background job)  -> COMPLETED: seller's 9,000 released, Truth Market revenue 1,500 recognised
    Buyer reports a problem -> DISPUTED, funds stay locked until an admin releases or refunds

Safety nets: the buyer's return page and Chapa's callback_url run the same verified settlement, so a late webhook never
leaves an order stuck. Unpaid orders expire after `PENDING_PAYMENT_MINUTES` and the listing goes back on sale. A payment that
arrives after expiry is re-matched to its order, or flagged `REFUND_REQUIRED` if the account is gone.

## Tests

    cd server && npm install && npm test

50 automated tests (commission arithmetic, the exact 10,000 ETB example, admin-only access, webhook idempotency, failed payments,
refunds, rate snapshots, seller visibility, CSV safety, transaction rollback). They run against in-memory test doubles for MongoDB and Express
(`server/test/support`), so they check Truth Market's logic, **not** a real MongoDB or a real Chapa account.

## What is NOT automated yet

* Paying the seller out. The ledger marks the seller's share `released` / `seller_payable`; sending the money to the seller's
  Telebirr or bank account is still done by you (Chapa dashboard transfer). It needs sellers' payout details and Chapa's Transfers API.
* Refunds to buyers are recorded here (`REFUNDED`) but the money is returned from the Chapa dashboard.
* Chapa deducts its own processing fee from your settlement. The ledger tracks gross amounts and does not subtract it.

## API

    POST   /api/auth/register | /api/auth/login      GET /api/auth/me      GET /api/config
    GET    /api/listings?platform=&category=&minPrice=&maxPrice=&search=&sort=&page=
    POST   /api/listings                               (login)  creates a listing (live at once when LISTING_AUTO_APPROVE=true, else pending; max LISTING_DAILY_LIMIT per day)
    PATCH  /api/listings/:id/status                    (admin)  pending | active | escrow | sold | rejected
    POST   /api/admin/sellers/:id/suspend             (admin)  blocks the seller and takes their live listings off sale
    DELETE /api/listings/:id   GET /api/listings/stats (admin)
    POST   /api/escrow {listingId}                     -> { order, checkoutUrl }
    GET    /api/escrow   GET /api/escrow/:id   GET /api/escrow/verify/:txRef
    POST   /api/escrow/:id/{markTransferred|confirmReceipt|dispute|cancel|refund}
    POST   /api/webhook/chapa                          (Chapa only, signature protected)
    GET    /api/webhook/chapa/callback                 (Chapa callback_url)


## Websites & web apps

Besides social accounts, listings can be a website or web app (`platform: "website"`).

- Listing model: `website` sub-document (url, siteType, techStack, monthlyVisits, monthlyPageviews, monthlyRevenue + currency, monthlyRevenueETB, domainAgeMonths, domainRegistrar, hostingProvider, hostingNotes). Social metrics stay 0 for websites.
- Handover methods for websites: domain transfer, hosting and server access, source code, database and content export.
- Revenue entered in USD is converted with `USD_TO_ETB` (server `.env`, default 140). Set it to the current rate. It is stored with the listing, so old listings keep the rate they were created with.
- API: `GET /api/listings?platform=website&siteType=&tech=&minTraffic=&sort=traffic|revenue`.
- The text index changed (it now includes the tech stack). Run `npm run seed` once, or `mongoose.syncIndexes()`, to rebuild it. The seed also adds three sample websites.

## Identity verification (National ID + phone + SMS code)

Sellers must be verified before they can create a listing or report a handover. Buyers are not asked for an ID.

Flow: `none` -> submit ID (name, ID number, phone linked to the ID, photo) -> `otp_pending` -> SMS code -> `pending_review` -> admin approves -> `verified` (automatic only if you deliberately set `KYC_AUTO_APPROVE=true`; default is manual) (`isVerified: true`).

Automatic blocking (`isVerified: false`, status `flagged`, listing and handover refused with 403):
- the phone linked to the ID differs from the account phone (checked at submit, at every code step, at approval, and on every seller action, so changing the account phone later also flags it);
- the same ID number is already used by another account;
- 5 wrong SMS codes.
Only an admin can clear a flagged account (Admin > Identity checks > "Clear and let them retry").

Where things are:
- `server/src/middleware/kycMiddleware.ts` `requireKyc` (used on `POST /api/listings`; the escrow `markTransferred` action calls the same check).
- `server/src/services/kycService.ts` the state machine, `kycCrypto.ts` encryption, `sms.ts` SMS sending, `routes/kycRoutes.ts` the API.
- `client/src/components/KycPage.tsx` (`/verify`), `KycReviewPanel.tsx` (admin), `PrivacyPolicy.tsx` (`/privacy`, Amharic + English, section "Identity Verification & National ID Security").

Setup:
1. Generate `KYC_ENCRYPTION_KEY` and `KYC_HASH_KEY` (commands are in `server/.env.example`). Back the encryption key up: without it stored IDs cannot be opened.
2. `SMS_PROVIDER=console` prints the code in the server log (development only; the server refuses it in production). For real SMS set `SMS_PROVIDER=afromessage` and the three `AFROMESSAGE_*` values, then send yourself a test code and confirm the request fields against Afro Message's current documentation.
3. Encrypted ID photos are written to `KYC_STORAGE_DIR` (default `server/storage/kyc`, git-ignored). Put it on a private disk with backups, never in a public folder.
4. Existing sellers have `isVerified` unset, so they are blocked and their listings cannot be bought until they verify. For people you already trust, set `isVerified: true`, `verifiedSeller: true` and `kyc.status: "verified"` with `kyc.idPhone` equal to their phone.

What this does and does not prove: the SMS code proves the person controls the phone number; a human reviewer compares the ID photo with the typed name and number. The server cannot tell by itself that a photo of an ID is genuine, and in this version the "phone linked to the ID" is what the seller declares. For stronger proof, add a lookup against Ethiopia's national ID (Fayda) service when you have access to it, and compare the phone and name it returns.

## Logo

The logo files are in `client/public`: `logo.svg` (mark + name, for light backgrounds), `logo-dark.svg`, `logo-mark.svg` and `favicon.svg`; PNG app icons are in `client/public/icons` (32, 180, 192, 512 and a maskable 512), and `manifest.webmanifest` lists them. The header uses `client/src/components/Logo.tsx`. To use a different logo, replace those files with the same names and update the paths in `Logo.tsx` if you switch to an image.

## Language, price badges, mobile navigation, wallet

- **Language (EN | አማ)** is in the header. `client/src/i18n/I18nContext.tsx` holds the choice (saved on the device, sets `<html lang>`), and
  `client/src/i18n/am.ts` holds the Amharic text. Components call `t('English text')`; a string that has no Amharic entry stays English.
  Translated so far: header, bottom bar, marketplace and its filters, listing card, price badges, wallet, footer, Privacy Policy.
  Not yet translated: login/register, the sell form, the identity-check page, checkout modal, orders and admin screens. Add their strings to `am.ts`
  and wrap them in `t()`. Have a native speaker review the wording.
- **Price badges** (`PriceBadge.tsx`, `lib/priceBadge.ts`) compare the asking price with the same estimate range the sell form uses
  (low / mid / high): at or under low = Very Good Price, under mid = Good Price, under high = Fair, above = no badge.
  It is a guide built on assumptions in `priceEstimator.ts`; tune those numbers with real sales.
- **Mobile bottom bar** (`BottomNav.tsx`) shows below 768px: Market, Sell, Orders, Wallet, Account.
- **Wallet** (`/wallet`, `WalletPage.tsx`): balances, withdrawal form with the SMS code, history. The server refuses withdrawals
  and listings unless the National ID check is complete and the account phone still equals the ID-linked phone.

## Deployment checklist (short; the full guide is DEPLOYMENT.md, Render blueprint: render.yaml)

1. `TRUST_PROXY=1` when the API sits behind Render / Railway / nginx (otherwise every visitor shares one rate limit).
2. Set `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `PUBLIC_API_URL`; register `https://<api>/api/webhook/chapa` as the webhook in the Chapa dashboard.
3. Set `KYC_ENCRYPTION_KEY`, `KYC_HASH_KEY` (back them up: losing the key makes stored IDs unreadable) and a real `SMS_PROVIDER` (not `console`).
4. Put `KYC_STORAGE_DIR` on a persistent, private volume (not the web root, not an ephemeral disk).
5. `npm run build` in both folders and fix anything the compiler reports; this project has not been compiled by its author.
