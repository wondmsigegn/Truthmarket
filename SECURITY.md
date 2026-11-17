# Truth Market — security notes

No website can be made "unhackable". This list says what the code already does, and what only **you** can do (the second list matters just as much — most real break-ins come from stolen passwords, not from code).

## Already in the code
- Passwords hashed (bcrypt), strong-password rules, account pause after 5 wrong tries, password reset by SMS code, 2FA (authenticator app) — **required for admins in production**.
- Login tokens last 7 days, are pinned to HS256, and die when the password changes or "sign out everywhere" is used.
- Every money step is recorded once (idempotent), escrow ledger, audit log of sensitive actions, withdrawal needs an SMS code, new payout accounts are held 24 h.
- Input checked on the server (zod), database operators stripped from requests (NoSQL injection), body size limited, request time limited, global + per-route rate limits.
- Private data encrypted: ID photos and payout account numbers (AES-256-GCM). Webhooks are signature-checked.
- Browser protection: strict Content-Security-Policy, HSTS, no framing, no sniffing, API answers are never cached.
- Weak or placeholder `JWT_SECRET` is refused in production.
- GitHub: CI runs tests and a vulnerability check (`npm audit`), Dependabot opens pull requests for library security fixes.

## Only you can do (please do all of these)
1. Turn on **2FA** for: GitHub, Vercel, Render, MongoDB Atlas, Chapa, your email, your phone SIM PIN. Use a different long password for each (a password manager).
2. Make your own **admin account** strong, and turn on 2FA in the site's Security page before anything else.
3. **Never put secrets in GitHub.** `.env` files stay on your computer; secrets go only into Render/Vercel settings. If a secret was ever pasted in a chat, a screenshot or a repo, replace it (new Chapa key, new `JWT_SECRET`, new database password).
4. MongoDB Atlas: a database user with only the rights this app needs, network access limited to Render's addresses (not 0.0.0.0/0 if you can), automatic **backups** on.
5. Put the site behind **Cloudflare** (free): hides your server address, blocks floods and bad bots.
6. Keep `AUTO_PAYOUTS` / `AUTO_REFUNDS` off until a Chapa **test-mode** run worked end to end; keep `AUTO_PAYOUT_MAX_ETB` low at first.
7. Merge Dependabot pull requests when CI is green. Look at the Audit log and the Telegram alerts regularly.
8. Replace the contact address in `client/public/.well-known/security.txt`.
9. Before real money: have a person who does security work test it (a penetration test) and have a lawyer read the Terms.

## Not verified yet
The code was tested with a simulated database and payment provider. It has not been run against real MongoDB, Chapa, an SMS gateway or a browser security scanner. Do a test-mode run and ask a reviewer before launch.
