# IMPLEMENTATION_PLAN

_Generated from the source code on 2026-12-02. Contains no secret values._

Approach: small, reversible patches. No rebuild. Money-related code gets extra care and tests.

| Phase | Work | Risk |
|---|---|---|
| 0 | Audit (done), safety check of flags (AUTO_RELEASE default now off) | none |
| 1 | Docs from code (this folder) | none |
| 2 | Public pages: How It Works, FAQ, Trust and Safety, Refund and Dispute policy, Contact, About (Amharic + English) | low |
| 3 | UX: skeleton loaders, marketplace pagination, category pages | low |
| 4 | Auth: email verification, refresh tokens, Google sign-in (if wanted) | high |
| 5 | Seller analytics (views, favourites, conversion) | medium |
| 6 | Tests: ledger balance, duplicate webhook, IDOR, privilege escalation | low |
| 7 | Launch blockers: Chapa live, hosting plan (Vercel Hobby is non-commercial), AfroMessage, domain, email provider, backups, legal review | needs money / decisions |

Rules: Chapa stays in TEST mode until the owner approves live. Commission data admin-only. KYC never auto-approved. No fake statistics or testimonials.
