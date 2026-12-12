import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import listingRoutes from '../src/routes/listingRoutes';
import { config } from '../src/config';
import { Listing } from '../src/models/Listing';
import { Actors, call, freshWorld } from './helpers';

let w: Actors;
beforeEach(async () => { w = await freshWorld(); });

const body = { platform: 'telegram', title: 'Sheger Daily', handle: 'shegerdaily', category: 'news', subscribers: 1000, avgViews: 300, engagementRate: 5, priceETB: 5000, transferMethods: ['admin_rights'] };

describe('auto-approval', () => {
  it('an ID-verified seller\'s listing goes live at once (status active, approvedAt set, not badge-verified)', async () => {
    const r = await call(listingRoutes, 'POST', '/', { token: w.seller.token, body });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const l = (await Listing.findById(r.body.listing._id).lean())!;
    assert.equal(l.status, 'active');
    assert.ok(l.approvedAt);
    assert.equal(l.verified, false, 'the Verified badge still needs the ownership proof');
    assert.equal((await call(listingRoutes, 'GET', '/')).body.items.length, 1, 'visible in the marketplace');
  });
  it('a seller without a passed ID check can list; the ID check is required at withdrawal instead', async () => {
    const r = await call(listingRoutes, 'POST', '/', { token: w.buyer.token, body });
    assert.equal(r.status, 201, JSON.stringify(r.body));
  });
  it('identity auto-approval is OFF unless explicitly enabled; listing auto-approval can be turned off', () => {
    const cfg = readFileSync(join(__dirname, '../src/config.ts'), 'utf8');
    assert.ok(cfg.includes("KYC_AUTO_APPROVE === 'true'") && cfg.includes("LISTING_AUTO_APPROVE !== 'false'"));
    assert.equal(config.kyc.autoApprove, false);
  });
});

import adminRoutes from '../src/routes/adminRoutes';
import { User } from '../src/models/User';

describe('safety nets while listings go live without review', () => {
  it('a seller may add only 5 listings per 24 hours', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await call(listingRoutes, 'POST', '/', { token: w.seller.token, body: { ...body, handle: `chan${i}${i}${i}` } });
      assert.equal(r.status, 201, JSON.stringify(r.body));
    }
    assert.equal((await call(listingRoutes, 'POST', '/', { token: w.seller.token, body: { ...body, handle: 'onetoomany' } })).status, 429);
  });
  it('admin suspend hides all live listings and blocks the seller from listing again', async () => {
    await call(listingRoutes, 'POST', '/', { token: w.seller.token, body });
    assert.equal((await call(adminRoutes, 'POST', `/sellers/${w.seller.id}/suspend`, { token: w.buyer.token })).status, 403);
    const r = await call(adminRoutes, 'POST', `/sellers/${w.seller.id}/suspend`, { token: w.admin.token, body: { reason: 'fake ID' } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.hidden, 1);
    assert.equal((await call(listingRoutes, 'GET', '/')).body.items.length, 0);
    assert.equal((await User.findById(w.seller.id).lean())!.kyc.status, 'flagged');
    assert.equal((await call(listingRoutes, 'POST', '/', { token: w.seller.token, body: { ...body, handle: 'again12' } })).status, 403);
    assert.equal((await call(adminRoutes, 'POST', `/sellers/${w.admin.id}/suspend`, { token: w.admin.token })).status, 400);
  });
});

import { randomBytes } from 'node:crypto';
import { verifyOtp } from '../src/services/kycService';
import { hashOtp } from '../src/services/kycCrypto';

describe('KYC after the SMS code', () => {
  async function pendingUser(): Promise<string> {
    const salt = randomBytes(8).toString('hex');
    await User.updateOne({ _id: w.buyer.id }, { $set: { 'kyc.status': 'otp_pending', 'kyc.idPhone': '0911000002', 'kyc.otp': { hash: hashOtp(w.buyer.id, salt, '123456'), salt, expiresAt: new Date(Date.now() + 60_000), attempts: 0 } } });
    return w.buyer.id;
  }
  it('right code -> waits for an admin by default (no automatic identity approval)', async () => {
    const id = await pendingUser();
    assert.equal((await verifyOtp(id, '123456')).status, 'pending_review');
    const u = (await User.findById(id).lean())!;
    assert.notEqual(u.verifiedSeller, true);
  });
  it('with KYC_AUTO_APPROVE switched on: verified at once and the audit says auto_approved', async () => {
    config.kyc.autoApprove = true;
    try {
    const id = await pendingUser();
    assert.equal((await verifyOtp(id, '123456')).status, 'verified');
    const u = (await User.findById(id).lean())!;
    assert.equal(u.verifiedSeller, true);
    assert.ok(u.kyc.audit.some((a: { action: string }) => a.action === 'auto_approved'));
    } finally { config.kyc.autoApprove = false; }
  });
  it('wrong code never verifies', async () => {
    const id = await pendingUser();
    await assert.rejects(() => verifyOtp(id, '000000'));
    assert.equal((await User.findById(id).lean())!.kyc.status, 'otp_pending');
  });
});
