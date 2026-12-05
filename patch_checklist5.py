from pathlib import Path
import sys
p = Path("/workspaces/Truthmarket/LAUNCH_CHECKLIST.md")
t = p.read_text(encoding="utf-8")
if "tm-status-2026-12-05" in t:
    print("Already applied"); sys.exit(0)
if "tm-status-2026-12-03" not in t:
    print("UNEXPECTED LAUNCH_CHECKLIST.md"); sys.exit(1)
add = '''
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
'''
p.write_text(t.rstrip("\n") + "\n" + add, encoding="utf-8")
print("OK: LAUNCH_CHECKLIST.md updated with the 5 Dec status")
