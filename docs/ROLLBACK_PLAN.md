# ROLLBACK_PLAN

_Generated from the source code on 2026-12-02. Contains no secret values._

## Before any risky change
1. Take a MongoDB Atlas backup/snapshot (or export) first. No migration without a backup.
2. Note the current Render deploy and Vercel deployment.

## Code rollback
- GitHub: `git revert <commit>` then push (Render and Vercel redeploy automatically).
- Render: Dashboard > truthmarket-api > Events/Deploys > pick the last good deploy > Rollback.
- Vercel: Deployments > last good deployment > Promote to Production.

## Instant switches (Render > Environment, then Save)
- AUTO_RELEASE=off, AUTO_PAYOUTS=false, AUTO_REFUNDS=false, KYC_AUTO_APPROVE=false, LISTING_AUTO_APPROVE=false, NOTIFY_SMS=false

## Data rollback
- Restore the Atlas snapshot into a NEW cluster first, compare, then switch MONGODB_URI. Never overwrite production with test data.
- Ledger history is never edited; corrections are new entries or voided records with a reason (audit log).

## After rollback
- Check /api/health, log in as admin, open one order, confirm Telegram bot webhook is registered.
