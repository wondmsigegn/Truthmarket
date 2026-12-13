import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import adminRoutes from '../src/routes/adminRoutes';
import authRoutes from '../src/routes/authRoutes';
import escrowRoutes from '../src/routes/escrowRoutes';
import favoriteRoutes from '../src/routes/favoriteRoutes';
import listingRoutes from '../src/routes/listingRoutes';
import reportRoutes from '../src/routes/reportRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { Listing } from '../src/models/Listing';
import { User } from '../src/models/User';
import { Withdrawal } from '../src/models/Withdrawal';
import { emailLog } from '../src/services/email';
import { hashOtp } from '../src/services/kycCrypto';
import { sentLog } from '../src/services/notify';
import { releasePayoutHolds, requestWithdrawal } from '../src/services/payoutService';
import { Actors, call, db, freshWorld, makeListing, provider, signedWebhook } from './helpers';

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  provider.reset();
  sentLog.length = 0;
  emailLog.length = 0;
});
const settle = () => new Promise((r) => setTimeout(r, 30));

describe('reporting a listing', () => {
  const report = (token: string | undefined, listingId: string, reason = 'scam') => call(reportRoutes, 'POST', '/', { token, body: { listingId, reason, note: 'Looks fake' } });

  it('needs a login, refuses the seller, one report per person, and 3 different people take it off sale', async () => {
    const id = await makeListing(w.seller.id, 5_000);
    assert.equal((await report(undefined, id)).status, 401);
    assert.equal((await report(w.seller.token, id)).status, 400, 'not your own listing');
    assert.equal((await report(w.buyer.token, id)).status, 201);
    assert.equal((await report(w.buyer.token, id)).status, 409, 'once per person');
    assert.equal((await Listing.findById(id).lean())!.status, 'active', 'one report does not hide it');
    assert.equal((await report(w.other.token, id)).status, 201);
    assert.equal((await Listing.findById(id).lean())!.status, 'active');
    assert.equal((await report(w.admin.token, id, 'fake_metrics')).status, 201);
    assert.equal((await Listing.findById(id).lean())!.status, 'pending', 'three people: off sale until an admin decides');
  });

  it('never hides a listing that has an open order', async () => {
    const id = await makeListing(w.seller.id, 5_000);
    await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId: id } });
    for (const t of [w.buyer.token, w.other.token, w.admin.token]) await report(t, id);
    assert.notEqual((await Listing.findById(id).lean())!.status, 'pending');
  });

  it('only admins see reports; dismiss keeps the listing, remove rejects it and closes every open report', async () => {
    const id = await makeListing(w.seller.id, 5_000);
    await report(w.buyer.token, id);
    await report(w.other.token, id);
    assert.equal((await call(adminRoutes, 'GET', '/reports', { token: w.buyer.token })).status, 403);
    const list = await call(adminRoutes, 'GET', '/reports', { token: w.admin.token });
    assert.equal(list.body.items.length, 2);
    const first = list.body.items[0].id;
    assert.equal((await call(adminRoutes, 'POST', `/reports/${first}/resolve`, { token: w.admin.token, body: { action: 'dismiss' } })).status, 200);
    assert.equal((await call(adminRoutes, 'POST', `/reports/${first}/resolve`, { token: w.admin.token, body: { action: 'dismiss' } })).status, 409, 'decided once');
    const second = list.body.items[1].id;
    assert.equal((await call(adminRoutes, 'POST', `/reports/${second}/resolve`, { token: w.admin.token, body: { action: 'remove' } })).status, 200);
    assert.equal((await Listing.findById(id).lean())!.status, 'rejected');
    assert.ok(db.all('AuditLog').some((a: { action: string }) => a.action === 'report.remove'));
  });
});

describe('ownership proof code', () => {
  const body = { platform: 'telegram', title: 'Sheger Daily', handle: 'shegerdaily', category: 'news', subscribers: 1000, avgViews: 300, engagementRate: 5, priceETB: 5000, transferMethods: ['admin_rights'] };

  it('is given to the seller only; the public and other users never see it; admins do', async () => {
    const created = await call(listingRoutes, 'POST', '/', { token: w.seller.token, body });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.match(created.body.proofCode, /^TM-[A-Z2-9]{6}$/);
    assert.ok(!('proofCode' in created.body.listing));
    const id = created.body.listing._id;

    assert.equal((await call(listingRoutes, 'GET', `/${id}/proof`, { token: w.other.token })).status, 404);
    assert.equal((await call(listingRoutes, 'GET', `/${id}/proof`, { token: w.seller.token })).body.code, created.body.proofCode);
    assert.equal((await call(listingRoutes, 'GET', `/${id}/proof`, { token: w.admin.token })).body.code, created.body.proofCode);

    await Listing.updateOne({ _id: id }, { $set: { status: 'active' } });
    const pub = await call(listingRoutes, 'GET', '/');
    assert.ok(!JSON.stringify(pub.body).includes(created.body.proofCode), 'public list has no code');
    assert.ok(!JSON.stringify((await call(listingRoutes, 'GET', `/${id}`)).body).includes(created.body.proofCode));

    assert.equal((await call(listingRoutes, 'POST', `/${id}/proof-claimed`, { token: w.other.token })).status, 404, 'only the seller can say it is in place');
    assert.equal((await call(listingRoutes, 'POST', `/${id}/proof-claimed`, { token: w.seller.token })).status, 200);
    assert.ok((await Listing.findById(id).lean())!.proofClaimedAt);
  });
});

describe('seller trust numbers', () => {
  it('completed sales count goes up once per finished order and is public on the listing', async () => {
    const listingId = await makeListing(w.seller.id, 1_000);
    const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
    const o = await EscrowOrder.findById(r.body.order._id).lean();
    provider.pay(o!.txRef);
    const { rawBody, headers } = signedWebhook(o!.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    await call(escrowRoutes, 'POST', `/${o!._id}/markTransferred`, { token: w.seller.token, body: { handoverNote: 'Gave the admin rights and the login on the phone.' } });
    await call(escrowRoutes, 'POST', `/${o!._id}/confirmReceipt`, { token: w.buyer.token });
    await call(escrowRoutes, 'POST', `/${o!._id}/confirmReceipt`, { token: w.buyer.token }); // repeated click
    assert.equal((await User.findById(w.seller.id).lean())!.completedSales, 1);
    await Listing.updateOne({ _id: listingId }, { $set: { status: 'active' } });
    const one = (await call(listingRoutes, 'GET', `/${listingId}`)).body.listing;
    assert.equal(one.seller.completedSales, 1);
    assert.ok(one.seller.createdAt, 'member since is shown');
  });
});

describe('saved listings', () => {
  it('save and remove are idempotent, private to the user, and the Saved view shows only them', async () => {
    const a = await makeListing(w.seller.id, 2_000, 'Alpha');
    const b = await makeListing(w.seller.id, 3_000, 'Beta');
    assert.equal((await call(favoriteRoutes, 'GET', '/')).status, 401);
    assert.equal((await call(favoriteRoutes, 'PUT', `/${a}`, { token: w.buyer.token })).status, 200);
    assert.equal((await call(favoriteRoutes, 'PUT', `/${a}`, { token: w.buyer.token })).status, 200);
    assert.deepEqual((await call(favoriteRoutes, 'GET', '/', { token: w.buyer.token })).body.ids, [a]);
    assert.deepEqual((await call(favoriteRoutes, 'GET', '/', { token: w.other.token })).body.ids, [], 'not shared');
    assert.equal((await call(favoriteRoutes, 'PUT', '/not-an-id', { token: w.buyer.token })).status, 400);
    const saved = await call(listingRoutes, 'GET', '/?saved=true', { token: w.buyer.token });
    assert.deepEqual(saved.body.items.map((i: { _id: string }) => String(i._id)), [a]);
    assert.equal((await call(listingRoutes, 'GET', '/?saved=true')).status, 401);
    await call(favoriteRoutes, 'DELETE', `/${a}`, { token: w.buyer.token });
    assert.deepEqual((await call(favoriteRoutes, 'GET', '/', { token: w.buyer.token })).body.ids, []);
    void b;
  });
});

describe('sign-in activity and sign out everywhere', () => {
  it('records logins with a short device label; sign out everywhere kills older tokens but not the new one', async () => {
    const r = await call(authRoutes, 'POST', '/register', { body: { name: 'Hana Girma', email: 'hana@example.com', phone: '0911000111', password: 'Gebeta2026x' } });
    const phoneToken = r.body.token as string;
    await call(authRoutes, 'POST', '/login', { body: { email: 'hana@example.com', password: 'wrong-pass1' }, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537' } });
    await call(authRoutes, 'POST', '/login', { body: { email: 'hana@example.com', password: 'Gebeta2026x' }, headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537' } });
    const act = await call(authRoutes, 'GET', '/activity', { token: phoneToken });
    assert.equal(act.status, 200);
    const kinds = act.body.items.map((i: { kind: string }) => i.kind);
    assert.ok(kinds.includes('failed') && kinds.includes('login'));
    assert.ok(act.body.items.some((i: { device: string }) => i.device === 'Chrome on Android'));
    assert.ok(!JSON.stringify(act.body).includes('Mozilla'), 'raw User-Agent is not stored');
    assert.equal((await call(authRoutes, 'GET', '/activity')).status, 401);

    await new Promise((res) => setTimeout(res, 1100)); // token times have one-second precision
    const out = await call(authRoutes, 'POST', '/signout-all', { token: phoneToken });
    assert.equal(out.status, 200);
    assert.equal((await call(authRoutes, 'GET', '/activity', { token: phoneToken })).status, 401, 'old login is dead');
    assert.equal((await call(authRoutes, 'GET', '/activity', { token: out.body.token })).status, 200, 'this device stays signed in');
  });
});

describe('new payout account hold', () => {
  async function withMoney() {
    const listingId = await makeListing(w.seller.id, 10_000);
    const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
    const o = await EscrowOrder.findById(r.body.order._id).lean();
    provider.pay(o!.txRef);
    const { rawBody, headers } = signedWebhook(o!.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    await call(escrowRoutes, 'POST', `/${o!._id}/markTransferred`, { token: w.seller.token, body: { handoverNote: 'Gave the admin rights and the login on the phone.' } });
    await call(escrowRoutes, 'POST', `/${o!._id}/confirmReceipt`, { token: w.buyer.token });
  }
  const withCode = async () => {
    const salt = 'abcd';
    await User.updateOne({ _id: w.seller.id }, { $set: { payoutOtp: { hash: hashOtp(w.seller.id, salt, 'withdraw:123456'), salt, expiresAt: new Date(Date.now() + 60_000), attempts: 0, lastSentAt: new Date() } } });
  };
  const ask = async (account: string, amount = 500) => { await withCode(); return requestWithdrawal(w.seller.id, { amountETB: amount, method: 'telebirr', accountName: 'Seller Name', accountNumber: account, code: '123456' }); };

  it('a never-used account is held 24h; the same account is not held again; admin cannot pay during the hold', async () => {
    await withMoney();
    const first = await ask('0911223344');
    assert.ok(first.holdUntil, 'first use of an account is held');
    const hold = new Date(first.holdUntil!).getTime() - Date.now();
    assert.ok(hold > 23.9 * 3_600_000 && hold <= 24 * 3_600_000);
    const pay = await call(adminRoutes, 'GET', '/audit', { token: w.admin.token }); // admin router alive
    assert.equal(pay.status, 200);
    const { default: walletRoutes } = await import('../src/routes/walletRoutes');
    const denied = await call(walletRoutes, 'POST', `/admin/withdrawals/${first.id}/decision`, { token: w.admin.token, body: { decision: 'paid', text: 'TX12345' } });
    assert.equal(denied.status, 409, JSON.stringify(denied.body));
    assert.equal((await Withdrawal.findById(first.id).lean())!.status, 'requested');

    const second = await ask('0911223344');
    assert.equal(second.holdUntil, null, 'a known account is not held again');
    const other = await ask('0922334455');
    assert.ok(other.holdUntil, 'a different account is held');

    await Withdrawal.updateOne({ _id: first.id }, { $set: { holdUntil: new Date(Date.now() - 1000) } });
    await releasePayoutHolds();
    assert.equal((await Withdrawal.findById(first.id).lean())!.holdChecked, true, 'picked up once after the hold ended');
    const ok = await call(walletRoutes, 'POST', `/admin/withdrawals/${first.id}/decision`, { token: w.admin.token, body: { decision: 'paid', text: 'TX12345' } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
  });
});

describe('email notifications', () => {
  it('order events also email the right person (when an email provider is on; tests record instead of sending)', async () => {
    const listingId = await makeListing(w.seller.id, 1_000);
    const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
    const o = await EscrowOrder.findById(r.body.order._id).lean();
    provider.pay(o!.txRef);
    const { rawBody, headers } = signedWebhook(o!.txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    await settle();
    assert.deepEqual(emailLog.map((e) => e.to).sort(), ['buyer@t.local', 'seller@t.local', 'seller@t.local']);
    assert.ok(emailLog.every((e) => !/password|code \d{6}/i.test(e.text)));
  });
});

describe('public seller page', () => {
  it('lists only that seller\'s active listings and shows their trust numbers with the reviews', async () => {
    const mine = await makeListing(w.seller.id, 2_000, 'Mine');
    await makeListing(w.other.id, 2_000, 'Theirs');
    await Listing.create({ platform: 'telegram', title: 'Hidden', handle: 'hidden_one', category: 'news', subscribers: 1, priceETB: 500, seller: w.seller.id, status: 'pending' });
    const r = await call(listingRoutes, 'GET', `/?seller=${w.seller.id}`);
    assert.deepEqual(r.body.items.map((i: { _id: string }) => String(i._id)), [mine]);
    assert.equal((await call(listingRoutes, 'GET', '/?seller=nope')).status, 400);
    const { default: reviewRoutes } = await import('../src/routes/reviewRoutes');
    const p = await call(reviewRoutes, 'GET', `/seller/${w.seller.id}`);
    assert.equal(p.body.seller.name, 'Seller');
    assert.equal(p.body.seller.verified, true);
    assert.ok(!JSON.stringify(p.body).includes('seller@t.local'), 'no email leaks');
  });
});
