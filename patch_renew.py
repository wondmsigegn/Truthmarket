from pathlib import Path
import re, sys
R = Path("/workspaces/Truthmarket")
model = R / "server/src/models/Listing.ts"
ctl = R / "server/src/controllers/listingController.ts"
routes = R / "server/src/routes/listingRoutes.ts"
sweep = R / "server/src/services/escrowService.ts"
page = R / "client/src/components/MyListingsPage.tsx"
am = R / "client/src/i18n/am.ts"
txt = {p: p.read_text(encoding="utf-8") for p in (model, ctl, routes, sweep, page)}
if any("tm-renew" in v for v in txt.values()):
    print("Already applied"); sys.exit(0)

def once(s, old, new, name):
    if s.count(old) != 1:
        print("ANCHOR PROBLEM (%d) in %s: %s" % (s.count(old), name, old[:70])); sys.exit(1)
    return s.replace(old, new)

# --- model: two optional dates
m = once(txt[model], "soldAt: Date,", "soldAt: Date,\n    /** tm-renew: when the seller last confirmed the listing is still for sale, and when the one reminder was sent. */\n    renewedAt: Date,\n    staleNoticeAt: Date,", "Listing.ts")

# --- controller: the renew endpoint (appended)
c = txt[ctl].rstrip("\n") + '''

/** POST /api/listings/:id/renew - tm-renew: the seller confirms the listing is still for sale (restarts the 60-day reminder clock). Changes nothing else. */
export const renewListing = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) throw new ApiError(400, 'Invalid listing id');
  const r = await Listing.updateOne({ _id: id, seller: req.user!.id, status: 'active' }, { $set: { renewedAt: new Date() }, $unset: { staleNoticeAt: 1 } });
  if ((r.matchedCount ?? 0) !== 1) throw new ApiError(404, 'Listing not found'); // a stranger learns nothing
  res.json({ ok: true });
});
'''

# --- routes
rt = txt[routes]
imp = re.compile(r"(import\s*\{)([^}]*?)(\}\s*from\s*'\.\./controllers/listingController';)")
if len(imp.findall(rt)) != 1:
    print("ANCHOR PROBLEM routes import"); sys.exit(1)
rt = imp.sub(lambda mo: mo.group(1) + mo.group(2).rstrip().rstrip(",") + ", renewListing " + mo.group(3), rt, count=1)
rt = once(rt, "router.get('/mine/stats', requireAuth, getMyStats);", "router.get('/mine/stats', requireAuth, getMyStats);\nrouter.post('/:id/renew', requireAuth, renewListing); // tm-renew", "listingRoutes.ts")

# --- sweep: one reminder for a listing nobody confirmed for 60 days (nothing is hidden)
sw = once(txt[sweep], "// 3. Repair / upgrade ledgers", '''// 2b. tm-renew: an active listing nobody confirmed for 60 days gets ONE reminder (bell). Nothing is hidden or changed: the seller taps "Still for sale".
  try {
    const cutoff = new Date(now.getTime() - 60 * 24 * 3_600_000);
    const old = await Listing.find({
      status: 'active',
      staleNoticeAt: { $exists: false },
      createdAt: { $lte: cutoff },
      $and: [
        { $or: [{ approvedAt: { $exists: false } }, { approvedAt: { $lte: cutoff } }] },
        { $or: [{ renewedAt: { $exists: false } }, { renewedAt: { $lte: cutoff } }] },
      ],
    }).select('seller handle').limit(50).lean();
    for (const l of old) {
      const claim = await Listing.updateOne({ _id: l._id, staleNoticeAt: { $exists: false } }, { $set: { staleNoticeAt: now } });
      if ((claim.modifiedCount ?? 0) !== 1) continue;
      const { Notification } = await import('../models/Notification');
      const h = String(l.handle ?? '').slice(0, 60) || 'your listing';
      await Notification.create({
        user: l.seller,
        am: `${h} አሁንም ይሸጣል? ከ60 ቀን በላይ ሆኖታል። በ My channels ውስጥ "አሁንም ይሸጣል" ይንኩ።`,
        en: `Still selling ${h}? It has been listed for over 60 days. Open My channels and tap "Still for sale".`,
        link: '/my-listings',
      });
    }
  } catch (e) {
    console.error('Sweep: listing reminder failed', (e as Error).message);
  }

  // 3. Repair / upgrade ledgers''', "escrowService.ts")

# --- client: a "Still for sale" button on active listings that are about 50 days old or more
pg = txt[page]
for need, label in (("useState", "useState"), ("useI18n", "useI18n"), ("api", "api")):
    if not re.search(r"^import .*\b%s\b.*$" % need, pg, re.M):
        print("UNEXPECTED MyListingsPage.tsx: %s is not imported" % label); sys.exit(1)
pg = once(pg, "{l.status === 'rejected' && l.rejectionReason && (", "{l.status === 'active' && <RenewButton listing={l} />}\n              {l.status === 'rejected' && l.rejectionReason && (", "MyListingsPage.tsx")
pg = pg.rstrip("\n") + '''

// tm-renew: shown on an active listing about 50 days after it was created or last confirmed.
function RenewButton({ listing }: { listing: Listing }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const x = listing as unknown as { _id?: string; id?: string; renewedAt?: string; approvedAt?: string; createdAt?: string };
  const since = new Date(x.renewedAt ?? x.approvedAt ?? x.createdAt ?? Date.now()).getTime();
  if (done) return <p className="mt-2 text-sm font-semibold text-emerald-800" role="status">{t('Confirmed')}</p>;
  if (Date.now() - since < 50 * 24 * 3_600_000) return null;
  const id = x._id ?? x.id;
  if (!id) return null;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try { await api(`/listings/${id}/renew`, { method: 'POST' }); setDone(true); } catch { /* the button stays, the seller can try again */ } finally { setBusy(false); }
      }}
      className="mt-2 inline-flex min-h-10 items-center rounded-full border border-slate-300 px-4 py-1.5 text-sm font-bold hover:bg-slate-100 disabled:opacity-50"
    >
      {t('Still for sale')}
    </button>
  );
}
'''

# --- write everything (only after every anchor was found)
model.write_text(m, encoding="utf-8"); ctl.write_text(c, encoding="utf-8"); routes.write_text(rt, encoding="utf-8")
sweep.write_text(sw, encoding="utf-8"); page.write_text(pg, encoding="utf-8")
a = am.read_text(encoding="utf-8")
anchor = "  'Avg post views': 'አማካይ የፖስት እይታ',\\n".replace("\\n", "\n")
add = "".join("  '%s': '%s',\n" % (k, v) for k, v in {"Still for sale": "አሁንም ይሸጣል", "Confirmed": "ተረጋግጧል"}.items() if ("'" + k + "':") not in a)
if a.count(anchor) == 1 and add:
    am.write_text(a.replace(anchor, anchor + add), encoding="utf-8")
print("OK: 60-day reminder + 'Still for sale' button added (nothing is hidden)")
