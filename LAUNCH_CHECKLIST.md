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
