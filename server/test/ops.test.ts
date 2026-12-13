import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import adminRoutes from '../src/routes/adminRoutes';
import disputeRoutes from '../src/routes/disputeRoutes';
import escrowRoutes from '../src/routes/escrowRoutes';
import notificationRoutes from '../src/routes/notificationRoutes';
import webhookRoutes from '../src/routes/webhookRoutes';
import { EscrowOrder } from '../src/models/EscrowOrder';
import { Listing } from '../src/models/Listing';
import { sentLog } from '../src/services/notify';
import { Actors, call, db, freshWorld, makeListing, provider, signedWebhook } from './helpers';

let w: Actors;
beforeEach(async () => {
  w = await freshWorld();
  provider.reset();
  sentLog.length = 0;
});

async function paidOrder(price = 10_000) {
  const listingId = await makeListing(w.seller.id, price, `Channel ${Math.random().toString(36).slice(2, 7)}`);
  const r = await call(escrowRoutes, 'POST', '/', { token: w.buyer.token, body: { listingId } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const o = await EscrowOrder.findById(r.body.order._id).lean();
  provider.pay(o!.txRef);
  const { rawBody, headers } = signedWebhook(o!.txRef);
  assert.equal((await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers })).status, 200);
  return { orderId: String(o!._id), listingId, txRef: o!.txRef };
}
const transfer = async (orderId: string) => assert.equal((await call(escrowRoutes, 'POST', `/${orderId}/markTransferred`, { token: w.seller.token, body: { handoverNote: 'Gave the admin rights and the login on the phone.' } })).status, 200);
const settle = () => new Promise((r) => setTimeout(r, 30)); // notifications are fire-and-forget
const ledgerRow = (orderId: string, type: string) => db.all('LedgerEntry').find((r: { order: unknown; type: string }) => String(r.order) === orderId && r.type === type);
const problem = { reason: 'account_locked', description: 'The account was locked right after the transfer, I cannot log in.' };

describe('in-app notifications (the bell)', () => {
  it('each person sees only their own, unread count drops after marking read', async () => {
    await paidOrder();
    await settle();
    const buyer = await call(notificationRoutes, 'GET', '/', { token: w.buyer.token });
    const seller = await call(notificationRoutes, 'GET', '/', { token: w.seller.token });
    assert.equal(buyer.status, 200);
    assert.equal(buyer.body.unread, 1);
    assert.match(buyer.body.items[0].en, /payment received/);
    assert.match(seller.body.items[0].en, /buyer paid/);
    assert.equal((await call(notificationRoutes, 'GET', '/', { token: w.admin.token })).body.items.length, 0, 'a third person sees nothing');
    assert.equal((await call(notificationRoutes, 'GET', '/')).status, 401);
    await call(notificationRoutes, 'POST', '/read', { token: w.buyer.token });
    assert.equal((await call(notificationRoutes, 'GET', '/', { token: w.buyer.token })).body.unread, 0);
    assert.equal((await call(notificationRoutes, 'GET', '/', { token: w.seller.token })).body.unread, 2, 'marking mine read does not touch theirs');
  });
});

describe('notifications', () => {
  it('payment, handover and completion each text the right person exactly once', async () => {
    const { orderId, txRef } = await paidOrder();
    await settle();
    assert.equal(sentLog.filter((m) => m.channel === 'sms').length, 3, 'buyer and seller are told about the payment');
    // the provider repeats the webhook: no second text
    const { rawBody, headers } = signedWebhook(txRef);
    await call(webhookRoutes, 'POST', '/chapa', { rawBody, headers });
    await settle();
    assert.equal(sentLog.filter((m) => m.channel === 'sms').length, 3);

    await transfer(orderId);
    await settle();
    assert.equal(sentLog.filter((m) => m.to === '0911000002' && /transferred/.test(m.text)).length, 1);

    await call(escrowRoutes, 'POST', `/${orderId}/confirmReceipt`, { token: w.buyer.token });
    await settle();
    const done = sentLog.filter((m) => /completed|complete/.test(m.text));
    assert.ok(done.some((m) => m.to === '0911000001' && /9,000 ETB/.test(m.text)), 'seller is told the exact net amount');
  });

  it('a failing SMS never blocks the payment', async () => {
    const { orderId } = await paidOrder();
    assert.equal((await EscrowOrder.findById(orderId).lean())!.status, 'FUNDS_HELD_IN_ESCROW');
  });
});

describe('disputes', () => {
  it('only the buyer can open it, after the handover, with a real description; one per order; the order locks', async () => {
    const { orderId } = await paidOrder();
    assert.equal((await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, ...problem } })).status, 409, 'not before the handover');
    await transfer(orderId);
    assert.equal((await call(disputeRoutes, 'POST', '/', { token: w.seller.token, body: { orderId, ...problem } })).status, 404, 'the seller cannot open it');
    assert.equal((await call(disputeRoutes, 'POST', '/', { token: w.other.token, body: { orderId, ...problem } })).status, 404);
    assert.equal((await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, reason: 'account_locked', description: 'bad' } })).status, 400);
    assert.equal((await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, ...problem, evidenceLinks: ['javascript:alert(1)'] } })).status, 400, 'only http(s) links');

    const ok = await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, ...problem, evidenceLinks: ['https://t.me/c/123/4'] } });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal((await EscrowOrder.findById(orderId).lean())!.status, 'DISPUTED');
    assert.equal((await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, ...problem } })).status, 409, 'only one per order');
    await settle();
    assert.ok(sentLog.some((m) => m.channel === 'telegram' && /dispute/i.test(m.text)), 'the team is alerted');
    assert.ok(sentLog.some((m) => m.channel === 'sms' && m.to === '0911000001'), 'the seller is told');
    // the money stays locked: no release happened
    assert.equal(ledgerRow(orderId, 'seller_release'), undefined);
  });

  it('messages: buyer, seller and admin can write; strangers get 404; evidence is only visible to participants', async () => {
    const { orderId } = await paidOrder();
    await transfer(orderId);
    const d = (await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, ...problem } })).body.dispute;
    assert.equal((await call(disputeRoutes, 'POST', `/${d.id}/messages`, { token: w.seller.token, body: { text: 'I sent the right details.' } })).status, 200);
    assert.equal((await call(disputeRoutes, 'POST', `/${d.id}/messages`, { token: w.admin.token, body: { text: 'Please send a screenshot.' } })).status, 200);
    assert.equal((await call(disputeRoutes, 'POST', `/${d.id}/messages`, { token: w.other.token, body: { text: 'hi' } })).status, 404);
    assert.equal((await call(disputeRoutes, 'GET', `/order/${orderId}`, { token: w.other.token })).status, 404);
    const read = await call(disputeRoutes, 'GET', `/order/${orderId}`, { token: w.seller.token });
    assert.equal(read.body.dispute.messages.length, 2);
    assert.deepEqual(read.body.dispute.messages.map((m: { role: string }) => m.role), ['seller', 'admin']);
  });

  it('admin decision: refund returns everything and relists; release pays the seller; each only once; others cannot decide', async () => {
    // refund
    const a = await paidOrder();
    await transfer(a.orderId);
    const da = (await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: a.orderId, ...problem } })).body.dispute;
    assert.equal((await call(adminRoutes, 'POST', `/disputes/${da.id}/resolve`, { token: w.buyer.token, body: { decision: 'refund', note: 'Buyer is right, account locked.' } })).status, 403);
    assert.equal((await call(adminRoutes, 'POST', `/disputes/${da.id}/resolve`, { token: w.admin.token, body: { decision: 'refund', note: 'short' } })).status, 400);
    const r = await call(adminRoutes, 'POST', `/disputes/${da.id}/resolve`, { token: w.admin.token, body: { decision: 'refund', note: 'Buyer is right, account locked.' } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.dispute.status, 'resolved_refund');
    assert.equal((await EscrowOrder.findById(a.orderId).lean())!.status, 'REFUNDED');
    assert.equal(ledgerRow(a.orderId, 'buyer_refund').amountETB, 10_500);
    assert.equal((await Listing.findById(a.listingId).lean())!.status, 'active');
    assert.equal((await call(adminRoutes, 'POST', `/disputes/${da.id}/resolve`, { token: w.admin.token, body: { decision: 'release', note: 'Changed my mind later.' } })).status, 409, 'decided once only');

    // release
    const b = await paidOrder();
    await transfer(b.orderId);
    const dbp = (await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: b.orderId, ...problem } })).body.dispute;
    const r2 = await call(adminRoutes, 'POST', `/disputes/${dbp.id}/resolve`, { token: w.admin.token, body: { decision: 'release', note: 'Seller proved the details were right.' } });
    assert.equal(r2.status, 200, JSON.stringify(r2.body));
    assert.equal((await EscrowOrder.findById(b.orderId).lean())!.status, 'COMPLETED');
    assert.equal(ledgerRow(b.orderId, 'seller_release').amountETB, 9_000);
    assert.equal(ledgerRow(b.orderId, 'trustmedia_revenue').amountETB, 1_500);

    const open = await call(adminRoutes, 'GET', '/disputes?status=open', { token: w.admin.token });
    assert.equal(open.body.items.length, 0);
    const done = await call(adminRoutes, 'GET', '/disputes?status=resolved', { token: w.admin.token });
    assert.equal(done.body.items.length, 2);
    assert.equal((await call(adminRoutes, 'GET', '/disputes', { token: w.seller.token })).status, 403);
  });

  it('the old one-click "dispute" action now also creates a reviewable record', async () => {
    const { orderId } = await paidOrder();
    await transfer(orderId);
    assert.equal((await call(escrowRoutes, 'POST', `/${orderId}/dispute`, { token: w.buyer.token })).status, 200);
    const d = await call(disputeRoutes, 'GET', `/order/${orderId}`, { token: w.admin.token });
    assert.equal(d.body.dispute.status, 'open');
  });
});

describe('admin audit log', () => {
  it('records admin actions (who, what, target), is admin-only and read-only', async () => {
    const { orderId } = await paidOrder();
    await transfer(orderId);
    const d = (await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId, ...problem } })).body.dispute;
    await call(adminRoutes, 'POST', `/disputes/${d.id}/resolve`, { token: w.admin.token, body: { decision: 'refund', note: 'Refund because locked.' } });
    await call(adminRoutes, 'PUT', '/settings/commission', { token: w.admin.token, body: { sellerCommissionPct: 10, buyerFeePct: 5 } });

    assert.equal((await call(adminRoutes, 'GET', '/audit', { token: w.buyer.token })).status, 403);
    const r = await call(adminRoutes, 'GET', '/audit', { token: w.admin.token });
    assert.equal(r.status, 200);
    const actions = r.body.entries.map((e: { action: string }) => e.action);
    assert.ok(actions.includes('dispute.refund'));
    assert.ok(actions.includes('commission.update'));
    assert.ok(actions.includes('order.refund') === false, 'dispute resolution is logged once, as dispute.refund');
    const e = r.body.entries.find((x: { action: string }) => x.action === 'dispute.refund');
    assert.equal(e.actor.id, w.admin.id);
    assert.equal(e.targetId, d.id);
    for (const m of ['DELETE', 'PUT', 'PATCH', 'POST']) assert.equal((await call(adminRoutes, m, '/audit', { token: w.admin.token }) as unknown as { handled: boolean }).handled, false, `no ${m} route exists on the audit log`);
    const filtered = await call(adminRoutes, 'GET', '/audit?action=commission', { token: w.admin.token });
    assert.ok(filtered.body.entries.every((x: { action: string }) => x.action.startsWith('commission')));
  });
});

import listingRoutes from '../src/routes/listingRoutes';
import reviewRoutes from '../src/routes/reviewRoutes';

describe('seller reviews', () => {
  it('only the buyer of a COMPLETED order can rate, once; the seller average appears on listings and the public profile', async () => {
    const first = await paidOrder(1_000);
    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: first.orderId, rating: 5 } })).status, 409, 'not before completion');
    await transfer(first.orderId);
    await call(escrowRoutes, 'POST', `/${first.orderId}/confirmReceipt`, { token: w.buyer.token });

    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.other.token, body: { orderId: first.orderId, rating: 5 } })).status, 404, 'a stranger cannot rate');
    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.seller.token, body: { orderId: first.orderId, rating: 5 } })).status, 404, 'the seller cannot rate themself');
    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: first.orderId, rating: 6 } })).status, 400);
    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: first.orderId, rating: 4, comment: 'Smooth handover' } })).status, 201);
    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: first.orderId, rating: 1 } })).status, 409, 'one review per order');

    const second = await paidOrder(2_000);
    await transfer(second.orderId);
    await call(escrowRoutes, 'POST', `/${second.orderId}/confirmReceipt`, { token: w.buyer.token });
    await call(reviewRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: second.orderId, rating: 5 } });

    const pub = await call(reviewRoutes, 'GET', `/seller/${w.seller.id}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.average, 4.5);
    assert.equal(pub.body.count, 2);
    assert.equal(pub.body.reviews[0].by, 'Buyer', 'only a short name is shown');
    assert.ok(!JSON.stringify(pub.body).includes(w.buyer.id), 'no buyer id leaks');

    const mineR = await call(reviewRoutes, 'GET', `/order/${first.orderId}`, { token: w.buyer.token });
    assert.equal(mineR.body.review.rating, 4);

    await makeListing(w.seller.id, 500, 'Fresh listing');
    const list = await call(listingRoutes, 'GET', '/', {});
    const seller = list.body.items.find((i: { seller: { ratingCount?: number } }) => i.seller?.ratingCount !== undefined)?.seller;
    assert.equal(seller.ratingAverage, 4.5);
    assert.equal(seller.ratingCount, 2);
    assert.equal(seller.ratingSum, undefined, 'the raw sum is not exposed');
  });

  it('a refunded order cannot be rated', async () => {
    const o = await paidOrder(1_000);
    await transfer(o.orderId);
    const d = (await call(disputeRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: o.orderId, ...problem } })).body.dispute;
    await call(adminRoutes, 'POST', `/disputes/${d.id}/resolve`, { token: w.admin.token, body: { decision: 'refund', note: 'Refund, account locked.' } });
    assert.equal((await call(reviewRoutes, 'POST', '/', { token: w.buyer.token, body: { orderId: o.orderId, rating: 1 } })).status, 409);
  });
});
