# ENVIRONMENT_VARIABLES

_Generated from the source code on 2026-12-02. Contains no secret values._

Names only. Secrets live ONLY in the Render dashboard (or your own terminal), never in git, chat or the frontend.

| Name | Secret? | In .env.example | Used in | Note |
|---|---|---|---|---|
| `ADMIN_2FA_REQUIRED` | no | yes | server/src/config.ts | Two-step login (authenticator app). Administrators must have it on before the admin area works. Default: true in production, false elsewhere |
| `AFROMESSAGE_IDENTIFIER_ID` | no | yes | server/src/config.ts |  |
| `AFROMESSAGE_SENDER_NAME` | no | yes | server/src/config.ts |  |
| `AFROMESSAGE_TOKEN` | yes | yes | server/src/config.ts | For real SMS: SMS_PROVIDER=afromessage and fill these from your Afro Message account |
| `ANTHROPIC_API_KEY` | yes | yes | server/src/config.ts | --- Truth Market AI Assistant ------------------------------------------------------- Server side only. Never put this key in the client or  |
| `ASSISTANT_MODEL` | no | yes | server/src/config.ts |  |
| `AUTO_PAYOUTS` | no | yes | server/src/config.ts | ---- Automatic payouts and refunds (Chapa Transfers / Refunds). BOTH OFF by default. Test with a Chapa TEST key first. With a LIVE key they  |
| `AUTO_REFUNDS` | no | yes | server/src/config.ts | Optional: force Chapa bank codes (JSON), otherwise they are found by name from Chapa's bank list. A method that cannot be matched stays manu |
| `AUTO_RELEASE` | no | yes | server/src/config.ts | Escrow release after the inspection window: safe = release automatically ONLY if the order passes the safety checks (handover note, no open  |
| `AUTO_RELEASE_MAX_ETB` | no | yes | server/src/config.ts |  |
| `CHAPA_API_BASE` | no | no | server/src/config.ts |  |
| `CHAPA_BANK_CODES` | no | no | server/src/config.ts |  |
| `CHAPA_SECRET_KEY` | yes | yes | server/src/config.ts | --- Chapa --------------------------------------------------------------- Use the TEST keys (CHASECK_TEST-...) first. Chapa dashboard > Sett |
| `CHAPA_TRANSFER_APPROVAL_SECRET` | yes | yes | server/src/config.ts | Chapa dashboard > Settings > Account Settings > Transfer Approval: set the URL to https://<your-api>/api/webhook/chapa-transfer-approval and |
| `CHAPA_WEBHOOK_SECRET` | yes | yes | server/src/config.ts | Chapa dashboard > Settings > Webhooks: set the URL to  <PUBLIC_API_URL>/api/webhook/chapa and choose a webhook secret. Put the same secret h |
| `CLIENT_ORIGIN` | no | yes | server/src/config.ts | Browser origins allowed to call the API (comma separated) and the public address of the React app |
| `CLIENT_URL` | no | yes | server/src/config.ts |  |
| `EMAIL_FROM` | no | yes | server/src/config.ts |  |
| `EMAIL_PROVIDER` | no | yes | server/src/config.ts | --- Email notifications (optional). Orders, payments and disputes are also emailed when this is on. Create a free account at resend.com, ver |
| `ENABLE_LIVE_PAYMENTS` | no | yes | server/src/config.ts | --- Real money switch ------------------------------------------------------------ Keep this false (or unset) until Chapa TEST-mode payments |
| `GEMINI_API_KEY` | yes | no | server/src/config.ts |  |
| `GEMINI_MODEL` | no | no | server/src/config.ts |  |
| `INSPECTION_HOURS` | no | yes | server/src/config.ts | Buyer inspection window after the seller reports the handover; funds are never released by time alone: when it ends, `AUTO_RELEASE` decides (off by default = the admin decides; `safe` = only orders that pass the safety checks are released automatically) |
| `KYC_AUTO_APPROVE` | no | yes | server/src/config.ts | Identity. false (default, REQUIRED unless a real ID-verification service backs it) = every National ID is reviewed by an admin after the SMS |
| `KYC_ENCRYPTION_KEY` | yes | yes | server/src/config.ts | --- Identity verification (National ID + phone + SMS code) ------------------ 32 random bytes, base64. Encrypts ID photos and numbers. LOSIN |
| `KYC_HASH_KEY` | yes | yes | server/src/config.ts | At least 32 characters. Used for ID fingerprints and OTP hashes. node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" |
| `KYC_ID_PATTERN` | no | yes | server/src/config.ts | Accepted National ID number format (default: Fayda FIN, 16 digits) |
| `KYC_STORAGE_DIR` | no | yes | server/src/config.ts | Folder for encrypted ID photos. Keep it OUTSIDE any public folder and out of git. |
| `LISTING_AUTO_APPROVE` | no | yes | server/src/config.ts | Listings of verified sellers go live at once (true) or wait for an admin (false). |
| `MONGODB_URI` | yes | yes | server/test/integration/mongo.int.test.ts |  |
| `NODE_ENV` | no | yes | server/src/config.ts, server/src/controllers/passwordController.ts, server/src/m |  |
| `NOTIFY_SMS` | no | no | server/src/config.ts |  |
| `PENDING_PAYMENT_MINUTES` | no | yes | server/src/config.ts | Unpaid orders release the reserved listing after this many minutes |
| `PORT` | no | yes | server/src/config.ts |  |
| `PUBLIC_API_URL` | no | yes | server/src/config.ts, server/src/services/telegramBot.ts | Public address of this API. Chapa must be able to reach it (use ngrok/cloudflared while developing). |
| `PUBLIC_APP_URL` | no | no | server/src/services/telegramBot.ts |  |
| `RENDER_EXTERNAL_URL` | no | no | server/src/services/telegramBot.ts |  |
| `RESEND_API_KEY` | yes | yes | server/src/config.ts |  |
| `SEED_ADMIN_EMAIL` | no | yes | server/src/seed.ts | Used only by `npm run seed` |
| `SEED_ADMIN_PASSWORD` | yes | yes | server/src/seed.ts |  |
| `SENTRY_DSN` | yes | no | server/src/services/monitor.ts |  |
| `SMS_PROVIDER` | no | yes | server/src/config.ts | SMS for the verification code. 'console' prints the code in the server log (development only, refused in production). |
| `TELEGRAM_ADMIN_CHAT_ID` | no | no | server/src/config.ts |  |
| `TELEGRAM_BOT_TOKEN` | yes | no | server/src/config.ts |  |
| `TELEGRAM_BOT_USERNAME` | no | no | server/src/services/telegramBot.ts |  |
| `TELEGRAM_PUBLIC_BOT_TOKEN` | yes | no | server/src/services/telegramBot.ts |  |
| `TELEGRAM_WEBHOOK_SECRET` | yes | no | server/src/services/telegramBot.ts |  |
| `TRUST_PROXY` | no | yes | server/src/config.ts | Number of reverse proxies in front of the API (1 on Render/Railway/nginx). Needed so rate limits count real visitor IPs. |
| `TWOFA_ENC_KEY` | yes | no | server/src/services/totp.ts |  |
| `YOUTUBE_API_KEY` | yes | no | server/src/services/platformLookup.ts |  |

Client (Vite) variables are public by design - never put secrets there.
