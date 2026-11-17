# Truth Market: production readiness report

Honest status. "Tested" means a test actually ran; see section 3 for what that does and does not prove.

## 1. Environment variables (names as used by the code)
Your checklist names map to these. Nothing was renamed, so nothing breaks.

| Your name | Name in this project | Needed? |
|---|---|---|
| NODE_ENV | `NODE_ENV=production` | **Required** |
| MONGODB_URI | `MONGODB_URI` (Atlas; localhost is refused in production) | **Required** |
| JWT_SECRET | `JWT_SECRET` (weak values refused in production) | **Required** |
| KYC_ENCRYPTION_KEY, KYC_HASH_KEY | same names | **Required** (never lose or change the encryption key) |
| TWOFA_ENC_KEY | same | **Required** (admin 2FA is on by default in production) |
| CHAPA_SECRET_KEY | same | **Required** (test key first: `CHASECK_TEST-...`) |
| CHAPA_WEBHOOK_SECRET | same (must equal the secret in the Chapa dashboard) | **Required** |
| CHAPA_PUBLIC_KEY | not used. Checkout is started by the server, so no public key is needed | not needed |
| FRONTEND_URL | `CLIENT_ORIGIN` (CORS, https only) and `CLIENT_URL` (where Chapa sends buyers back) | **Required** |
| BACKEND_URL | `PUBLIC_API_URL` (Chapa callbacks) and, on Vercel, `VITE_API_URL` = that + `/api` | **Required** |
| SMS | `SMS_PROVIDER=afromessage` + `AFROMESSAGE_*` (`console` is refused in production) | Required for real verification codes |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | used once by `npm run seed` | Required once |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID` | admin alerts | Optional (recommended) |
| `ANTHROPIC_API_KEY` | AI assistant | Optional |
| `EMAIL_PROVIDER`, `RESEND_API_KEY` | email | Optional |
| `SENTRY_DSN` | error tracking | Optional |
| `KYC_AUTO_APPROVE`, `LISTING_AUTO_APPROVE`, `LISTING_DAILY_LIMIT`, `INSPECTION_HOURS`, `COMMISSION_RATE`, `BUYER_FEE_RATE` | business rules | Optional (defaults in `.env.example`) |

Generate the secrets with `node server/scripts/make-secrets.js`.
The server refuses to start in production if the required ones are missing or weak.

## 2. What was inspected and is in place
Registration/login, lockout, password reset, TOTP 2FA, server-side admin check on every request, KYC (AES-256-GCM ID storage, duplicate-ID fingerprint, SMS code), listings, escrow orders with an idempotent ledger, Chapa checkout, webhook signature check and replay protection, payouts/refunds with admin approval, disputes, reports, receipts, order chat with off-platform guard, audit log, rate limits, NoSQL-injection stripping, CORS allow-list, health and readiness endpoints, English and Amharic, PWA.

This project is a marketplace for social accounts and websites. The task-completion features in your prompt (task creation, task submission) belong to a different project (Earn Ethiopia), and Telebirr is not integrated here separately. Chapa is the payment provider. Neither was added, to avoid unrelated features.

## 3. Tests
- 134 automated tests pass (the same suite runs in CI) (`cd server && npm test`). They are **unit and mock-integration tests**: the database, Chapa, HTTP framework and JWT library are replaced by test doubles.
- They are **not** MongoDB, Chapa-sandbox, SMS or browser tests. None of those has run.
- Client: the bundle compiles (esbuild) and screens were checked in a real Chromium during development. `tsc` and `vite build` could not run here (package registry blocked); GitHub Actions (`.github/workflows/ci.yml`) runs them on your first push.

## 4. Identity and release policy (changed after your final prompt)
- **KYC is manual by default.** `KYC_AUTO_APPROVE=false`: after the SMS code the seller is `pending_review` and an admin approves the ID by hand (Telegram alert sent). The app never claims the National ID or phone is verified by an official service; no such integration exists. Auto mode is opt-in only.
- **Escrow is never released by time alone.** The seller must add a handover note (10-500 chars). After the inspection window the sweeper auto-releases only if `AUTO_RELEASE=safe` and the note exists, (optional) the order is within `AUTO_RELEASE_MAX_ETB` (default 0 = no amount limit), the seller has a completed sale, and the listing has no open report. Otherwise the order is parked as "needs admin decision" (reason shown, Telegram alert) and only an admin can release or refund. Disputes freeze the money. `AUTO_RELEASE=off` = always manual.
- Listings of verified sellers still go live at once (`LISTING_AUTO_APPROVE=true`) with a 5/day cap, report auto-hide and an admin Suspend button.

## 5. Remaining manual actions (need your accounts)
1. Push to a **private** GitHub repo; wait for the CI run to turn green; fix anything it shows.
2. MongoDB Atlas cluster + backups. 3. Render (Starter + disk). 4. Vercel (root `client`).
5. Chapa test keys and webhook. 6. SMS provider credentials. 7. `npm run seed` for the first admin, turn on 2FA.
8. Run `LAUNCH_CHECKLIST.md` section E in test mode. Only after it passes, use live Chapa keys and `ENABLE_LIVE_PAYMENTS`.

## 6. Known limitations
- Never run against real Atlas/Chapa/SMS (see section 3). Expect some first-run issues; send me the exact error text.
- Order chat refreshes every 15 seconds, not live.
- ID photos are stored on the Render disk (encrypted). Back up the disk (`server/scripts/backup.sh`) and the encryption key separately.
- Legal review of Terms and Privacy by an Ethiopian lawyer is still needed.

## 7. Security audit notes (second pass)
Checked and found in place: no `innerHTML`/`eval` in the client; CSP, HSTS, frame and nosniff headers in `vercel.json` (the inline-script hash was verified to match `index.html`); `helmet` and an https-only CORS allow-list on the API; money moves only through server-side ledger code; production config guard refuses weak or missing settings.
Known trade-off: the login token is kept in `localStorage` (sent as a Bearer header). This avoids CSRF but means any XSS would expose it; the CSP and the absence of raw HTML injection are the mitigation. Moving to HttpOnly cookies is possible later but needs CSRF protection and was not done.
Not checkable here: real `tsc`, lint, `vite build`, dependency audit (`npm audit`) — CI runs them on your first push.
