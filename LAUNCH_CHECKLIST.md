# Truth Market: launch checklist

Do the steps in order. Do not skip the test-mode steps: they are the first time the code runs against a real database, Chapa and a real browser.

## A. Before the first deploy (on your computer)
- [ ] Unzip the project. The files inside `truth-market` must be at the **root** of the GitHub repo (`client/`, `server/`, `.github/`, `render.yaml`).
- [ ] Run `npm install` once in `server/` and once in `client/`. Commit the two `package-lock.json` files it creates (reproducible installs, and `npm audit` works).
- [ ] Run `node check-structure.mjs` (it must say "Structure looks complete").
- [ ] Never commit `.env` files or keys. Private repo only.
- [ ] Read `PRODUCTION_REPORT.md` (variable names, test status, risks).

## B. Create the secrets (each is a long random string you make yourself)
| Name | How |
|---|---|
| All five at once | run `node server/scripts/make-secrets.js` and copy the lines |
| `JWT_SECRET` | Render creates it for you, or `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `KYC_ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. **Never change or lose it.** |
| `KYC_HASH_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `TWOFA_ENC_KEY` | any long random string. Set once, never change. |
Keep a copy of all of them in a password manager.

## C. Services
- [ ] MongoDB Atlas: dedicated cluster, backups ON, a database user, network access for Render. Put the connection string in `MONGODB_URI`.
- [ ] Render (API): Blueprint from `render.yaml`, **Starter plan with the persistent disk** (ID photos and receipts live there). Fill every `sync: false` value.
- [ ] Vercel (website): Root Directory `client`; env `VITE_API_URL=https://<your-api>.onrender.com/api`.
- [ ] Set `CLIENT_ORIGIN` and `CLIENT_URL` to the website address and `PUBLIC_API_URL` to the API address (all `https://`).
- [ ] Chapa: **test keys** first (`CHASECK_TEST-...`). Webhook URL: `https://<your-api>/api/webhook/chapa`, with the same secret as `CHAPA_WEBHOOK_SECRET`.
- [ ] SMS (Afro Message) credentials, so verification and password-reset codes really arrive.
- [ ] Telegram bot (optional but recommended): `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ADMIN_CHAT_ID`.
- [ ] Uptime monitor on `https://<your-api>/api/ready`.

## D. First admin
- [ ] From your computer, in `server/`, with `NODE_ENV=production`, your production `MONGODB_URI`, `SEED_ADMIN_EMAIL`, a 12+ character `SEED_ADMIN_PASSWORD` and the KYC keys set: `npm run seed`. It creates only the admin.
- [ ] Log in, open **Security**, turn on two-step login, save the recovery codes. Only then does `/admin` open.

## E0. Admin duties (because KYC and release are manual)
- [ ] `KYC_AUTO_APPROVE=false` on Render. Every new seller waits in the admin ID panel: open it daily, compare photo and details, approve or reject.
- [ ] Watch Telegram for "needs admin decision" orders (first sale, open report, no handover note) and release or refund them by hand.

## E. Test mode run-through (no real money)
- [ ] Register a seller and a buyer. Seller passes the ID check (SMS code; verified automatically, and the listing goes live at once).
- [ ] Seller lists an account. Buyer orders, pays on Chapa **test**, return page shows "paid".
- [ ] Order messages work; a phone number in a message is refused.
- [ ] Seller reports the transfer; buyer confirms. Seller balance rises; admin sees revenue.
- [ ] A second order ends in a dispute; admin refunds or pays out with a reason.
- [ ] Send a receipt screenshot from an unpaid order; admin sees it under **Receipts**.
- [ ] A Telegram alert arrives for the dispute and the receipt.
- [ ] Restore one Atlas backup into a scratch cluster to prove it works.

## F. Going live
- [ ] Have the Terms of Service and Privacy Policy reviewed by a lawyer (they are drafts, not legal advice).
- [ ] Swap to Chapa **live** keys, set `ENABLE_LIVE_PAYMENTS=true`. Keep `AUTO_PAYOUTS` and `AUTO_REFUNDS` **false** at first.
- [ ] First live sales: small price, people you trust, watch the Render log and Telegram.

<!-- tm-status-2026-12-02 -->
## Status on 2 Dec 2026 (added after the test round)

### Done and tested in test mode
- [x] Escrow purchase: pay (Chapa test) -> held in escrow -> seller hand-over -> inspection -> release -> Completed
- [x] Dispute -> admin decision -> refund -> "Money to return" -> marked returned with a note (Admin > Refunds)
- [x] Seller withdrawal request -> admin "Mark paid"
- [x] Owner profit: Admin > Commission & Revenue > "My earnings (profit)" (earned, taken out, available; records a transfer, never moves money; Undo keeps history + audit)
- [x] KYC with SMS code and manual admin approval (no auto-approval)
- [x] Admin 2FA, admin audit log, suspend/activate users
- [x] Listing photo gallery, link read required before an account can be listed
- [x] Telegram Mini App (site opens inside Telegram) and chat bot (@Truthmarketapp_bot): /market, /orders, account connect, bell alerts, support chat both ways, admin reply from Telegram

### Must be done before real money
- [ ] Chapa LIVE keys (business verification) - set only in Render, then confirm a real webhook delivery
- [ ] Hosting of the website: Vercel Hobby is for personal / non-commercial use only (Vercel Terms of Service, section 4, "Hobby Plan"). Before real money: move to Vercel Pro (~20 USD/month, needs a card in USD) or another host whose terms allow commercial use <!-- tm-vercel-hobby -->
- [ ] Render Starter plan + Disk (ID photos are lost on a Free redeploy; Free also sleeps)
- [ ] AfroMessage: out of beta, credit added (Starter bundle), phone verified, own sender name; then NOTIFY_SMS=true
- [ ] MongoDB Atlas backups (Free tier has none): paid tier or scheduled export
- [ ] Render `LISTING_AUTO_APPROVE=false` so new listings wait in Pending for an admin
- [ ] Clear test data: old test refunds, test orders/listings, test owner records (use Undo)
- [ ] Lawyer review of Terms of Service and Privacy Policy (ID data storage, disputes, refunds)

### Should be done soon after launch
- [ ] Own domain (Vercel + PUBLIC_APP_URL + Chapa return URLs)
- [ ] Email provider (EMAIL_PROVIDER is still console: no email is sent)
- [ ] Telegram bot token only in Render (TELEGRAM_PUBLIC_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET); rotate if it was ever shown
- [ ] Run one full test with two real phones before opening to the public

### Rules that must never change
- No auto-approval of KYC; escrow is never released by time alone; no auto payouts/refunds without admin; commission data is admin-only; a payment is never marked successful without server verification; the seller always receives exactly the price he typed.

<!-- tm-status-2026-12-03 -->
## Status on 3 Dec 2026

### Done
- [x] Escrow never auto-releases by default: `AUTO_RELEASE` now defaults to `off` in `server/src/config.ts`. (Also check in Render > Environment that `AUTO_RELEASE=off` is set. `safe` mode only if you turn it on on purpose.)
- [x] Live Chapa keys are refused unless `ENABLE_LIVE_PAYMENTS=true` (guard in `config.ts`).
- [x] Public information pages: /how-it-works, /faq, /trust, /refund-policy, /dispute-policy, /contact (Amharic + English, footer links). Legal review is still open.
- [x] Project documentation in `docs/` (architecture, database schema, API, environment variables, payment flow, escrow ledger, rollback plan, changelog, testing report, implementation plan). Generated from the code: regenerate after big changes.
- [x] Old test refunds (3 x 649 ETB) closed with a note that no real money was charged.
- [x] Atlas backup: cluster is Free (M0) with automatic backups OFF, so backups are made by script. `node server/scripts/backup-db.mjs` saves every collection to `backups/` (never committed). `--verify` restores the newest backup into temporary collections and compares counts. First run on 3 Dec 2026: 18 collections, 314 documents, restore check OK. A copy was downloaded off the Codespace.

### Backup routine (Free plan)
- Make a backup before every big change and at least once a week.
- Keep copies somewhere private (they contain personal data: emails, phones, password hashes, encrypted ID data). Never commit or share them.
- Before real money: move to Atlas M10 or higher (continuous backups, point-in-time restore; needs a USD card), or keep scripted backups on a fixed schedule.

### Still open before real money
- [ ] Chapa LIVE keys (only with the owner's explicit approval) and the Chapa webhook delivery check.
- [ ] Hosting: Render Starter + persistent disk (ID photos are lost on a Free redeploy) and a commercial frontend plan (Vercel Hobby is non-commercial; Vercel Pro or another host).
- [ ] AfroMessage credit, phone verification and own sender name; then `NOTIFY_SMS=true`.
- [ ] Real email provider (`EMAIL_PROVIDER` is `console`); email verification only after that.
- [ ] Own domain.
- [ ] `LISTING_AUTO_APPROVE=false` (currently kept On by the owner's choice for testing).
- [ ] Legal review of terms, privacy, refund and dispute pages, and confirmation of the Ethiopian rules for holding customer money (the escrow here is bookkeeping, not a licensed escrow account).
- [ ] Client-side and end-to-end tests; ledger balance and IDOR tests.

<!-- tm-status-2026-12-05 -->
## Status on 5 Dec 2026

### Done (4-5 Dec)
- [x] Seller analytics: views counter (owner, admin and bots not counted), saves as a count only, "My channels" tiles (Views, Saved by buyers, Sold, You received). Server tests: 153 pass, GitHub Actions green.
- [x] Instagram listing: profile picture and followers are read from the public page; "Average likes per post" is typed by the seller and shown to buyers as "stated by seller"; "Avg post reach" is optional (Instagram does not publish it, so it is never estimated or invented).
- [x] Telegram numbers are read only for public channels; other links ask for manual numbers.
- [x] Look and feel: navy/green palette is the default (`?palette=classic` brings back the gold look), blue in dark mode, softer light mode (no pure white), Account page in the Ethiopian colours, admin charts redesigned ("Month in progress" is shown instead of comparing an unfinished month).
- [x] Cloudflare test site and Vercel share the same API (Render `CLIENT_ORIGIN` lists both addresses).
- [x] Other-AI code is not added without review (an estimated "reach" snippet was rejected because it invented numbers).

### Still open before real money (unchanged)
- [ ] Chapa LIVE keys, only with the owner's explicit approval; webhook delivery still to be confirmed.
- [ ] Render Starter plan + Disk (ID photos are lost on redeploy on the Free plan).
- [ ] Front-end hosting that allows commercial use (Vercel Hobby is personal / non-commercial only).
- [ ] AfroMessage credit and sender name, phone check, then `NOTIFY_SMS=true`.
- [ ] Real e-mail provider (e-mail verification), own domain.
- [ ] Atlas M10 or scheduled scripted backups (`node server/scripts/backup-db.mjs`).
- [ ] Legal review of Terms, Privacy and the refund and dispute policies.
- [ ] `LISTING_AUTO_APPROVE=false` when the owner decides (kept On for now).
- [ ] Remove test listings and test orders; ledger-balance test not written yet.

<!-- tm-status-2026-12-06 -->
## Status on 6 Dec 2026

Done since 5 Dec (all in test mode, no real money):
- [x] Buyer release checklist: four ticks before the buyer can press "I received it - release funds".
- [x] Checkout wording corrected: funds are NOT released by time alone; an unusual order goes to the team first.
- [x] Price-drop bell alerts for buyers who saved a listing (no amount in the message, 6-hour cooldown).
- [x] 60-day listing reminder (alert only, nothing is hidden) and "Still for sale" button on My channels.
- [x] Saved-search alerts: a buyer keeps up to 5; the seller never sees who. Live test with a second account still to do.
- [x] Admin CSV export exists (Commission & Revenue).
- [ ] "Similar sold prices": postponed until there are at least 5 real completed sales (no invented numbers).

Still open before real money (unchanged): Chapa live keys (owner approval only), Render Starter + Disk, commercial frontend hosting (Vercel Hobby is non-commercial), AfroMessage credit and sender name then NOTIFY_SMS=true, email provider, own domain, Atlas M10 + backups, legal review, remove test listings and orders, ledger-balance test.

<!-- tm-status-2026-12-09 -->
## Status on 9 Dec 2026: manual bank-transfer payments

Chapa live payments need business registration papers that are not ready yet, so the site can run in **manual payment mode**. Chapa code is untouched and is used again when `PAYMENT_MODE` is not `manual`.

**How it works**
- The buyer places an order. No payment link is created. The Orders page shows the amount, a payment code and the bank / Telebirr instructions.
- The buyer pays by transfer, then sends the receipt screenshot with the transaction number, the payer's name, phone and Telegram username.
- An administrator checks the money in the real bank app, then opens Admin > Payment receipts, types the amount received and confirms. Only then does the order go into escrow (exact amount required, one transaction number can confirm one order only, every confirmation is in the audit log). "Payment not found" cancels the order and puts the listing back on sale.
- Nothing else can mark a manual order paid: not the buyer, not a webhook, not the sweeper. Seller payouts stay manual (Admin > Seller payouts). Escrow is never released by time alone.
- The buyer dashboard shows only confirmed payments.

**Render settings (set only in Render, never in chat or in the code)**
- `PAYMENT_MODE` = `manual`
- `MANUAL_PAY_INSTRUCTIONS` = bank name, account number, account name (write `\n` for a new line). Check it twice: buyers send real money to this account.

**Before real users**
- Delete or cancel every test order and test listing, so the buyer dashboard and totals show no fake paid orders.
- Test once end to end with a small real transfer: order, receipt, confirm, complete.
- Legal: holding other people's money in a personal or business account may need a licence in Ethiopia. Ask a lawyer or a bank officer before launch. This is not legal advice.
- Fraud: a screenshot proves nothing. Confirm only what you see in your own bank app, and match the payer's name and the amount.
- Keep the Chapa registration open: when the papers are ready, set `PAYMENT_MODE` back (remove it) and use a Chapa key.

<!-- tm-audit-2026-12-11 -->
## Status on 11 Dec 2026: Google sign-in and `npm audit`

- **Continue with Google** is live (server checks the Google ID token itself; an existing email is never auto-merged; Google app is "In production"). Do not share the OAuth client secret anywhere; the app does not use it.
- **npm audit (server): 3 findings, decision = do not fix with `--force` now.**
  - `mongodb` driver (critical, 3 advisories: SRV validation, timeout reply leak, OIDC): fix needs mongoose 8 -> 9 (major). Exposure is low: `MONGODB_URI` is only set in Render, OIDC is not used. Our tests use a fake mongoose, so they cannot prove mongoose 9 works with a real database.
  - `zod` < 4.6.6 (high, memory use on oversized input): fix needs zod 3 -> 4 (major). Limited by `express.json({ limit: '100kb' })` and the API rate limit (600 requests/minute).
  - TODO after launch: try mongoose 9 (and zod 4) on a branch against a separate Atlas test database, run the full tests and a manual order flow, then merge.
- Still open before real money: verify `MANUAL_PAY_INSTRUCTIONS` in Render, one small real bank/Telebirr transfer test end to end, backup then full test-data reset, Render Starter + Disk, commercial frontend hosting, AfroMessage credit, legal advice, Chapa answer.
